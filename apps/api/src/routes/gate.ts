// PA#4: the human gate (brief §3). A TA decides verdicts, and Publish is refused by the API while
// any queued verdict has no decision. Contract pa4-human-gate.md §2 and §3.
import { and, eq, sql } from 'drizzle-orm';
import type { FastifyPluginCallback } from 'fastify';
import { createAccess } from '../access.js';
import { labConstraints, labs, users, verdictDecisions, verdicts } from '../db/schema.js';
import { decisionSchema, publishBlocker, verdictsOf, verdictView, type Executor } from '../gate.js';
import { ProblemError, type ProblemFieldError } from '../problem.js';
import { responses } from '../schemas.js';
import type { RouteDeps } from './deps.js';

interface DecisionRoute {
  Params: { submissionId: string; constraintCode: string };
  Body: unknown;
}

const verdictSchema = {
  type: 'object',
  properties: {
    constraint: {
      type: 'object',
      properties: {
        code: { type: 'string' },
        text: { type: 'string' },
        deduction: { type: 'integer' },
      },
    },
    verdict: { type: 'string' },
    evidence: {
      type: 'array',
      items: {
        type: 'object',
        properties: { line: { type: 'integer' }, text: { type: 'string' } },
      },
    },
    source: { type: 'string' },
    unsureReason: { type: 'string', nullable: true },
    decision: decisionSchema,
  },
} as const;

const publishSchema = {
  type: 'object',
  properties: {
    labId: { type: 'integer' },
    publishedAt: { type: 'string' },
    publishedBy: {
      type: 'object',
      properties: { id: { type: 'integer' }, email: { type: 'string' } },
    },
  },
} as const;

/** The lines of the code as a TA counts them: a final newline does not start another line. */
export function codeLines(code: string): string[] {
  const lines = code.split(/\r?\n/);
  if (lines.length > 1 && lines.at(-1) === '') lines.pop();
  return lines;
}

/** Check 5 of pa3-api.md §1 for §2.1: every broken rule is listed. */
function readDecision(body: unknown, lineCount: number) {
  const errors: ProblemFieldError[] = [];
  const fields = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const { verdict, lines } = fields;
  const validVerdict = verdict === 'pass' || verdict === 'violation';
  if (!validVerdict) errors.push({ pointer: '/verdict', detail: 'must be "pass" or "violation"' });

  let chosen: number[] = [];
  if (lines !== undefined && !Array.isArray(lines)) {
    errors.push({ pointer: '/lines', detail: 'must be an array of line numbers' });
  } else if (Array.isArray(lines)) {
    lines.forEach((line, i) => {
      if (typeof line !== 'number' || !Number.isInteger(line) || line < 1 || line > lineCount) {
        errors.push({
          pointer: `/lines/${i}`,
          detail: `must be a line of the code, 1 to ${lineCount}`,
        });
      }
    });
    chosen = lines as number[];
    if (new Set(chosen).size !== chosen.length) {
      errors.push({ pointer: '/lines', detail: 'must not repeat a line' });
    }
  }
  if (
    verdict === 'violation' &&
    chosen.length === 0 &&
    !errors.some((e) => 'pointer' in e && e.pointer.startsWith('/lines'))
  ) {
    errors.push({ pointer: '/lines', detail: 'a violation needs at least one line of evidence' });
  }
  if (verdict === 'pass' && chosen.length > 0) {
    errors.push({ pointer: '/lines', detail: 'a pass takes no lines' });
  }
  if (errors.length > 0) {
    const n = errors.length;
    throw new ProblemError(
      'validation',
      `${n} ${n === 1 ? 'field is' : 'fields are'} invalid`,
      errors,
    );
  }
  return { verdict: verdict as 'pass' | 'violation', lines: chosen };
}

/**
 * Locks the lab's row until the transaction ends. Publish takes `for update`; a decision and a new
 * submission take `for share`, so they wait for a Publish in progress (and it for them) but not
 * for each other, and they read `published_at` as Publish committed it.
 */
async function lockLab(tx: Executor, labId: number, mode: 'update' | 'share') {
  const { rows } = await tx.execute<{
    published_at: Date | string | null;
    published_by: number | null;
  }>(sql`select published_at, published_by from ${labs} where id = ${labId} for ${sql.raw(mode)}`);
  return rows[0]!;
}

export const gateRoutes: FastifyPluginCallback<RouteDeps> = (app, deps, done) => {
  const { db } = deps;
  const access = createAccess(deps);

  // Check 3 covers the whole path: the submission, then a verdict for this constraint code.
  const decisionTa = access.guard(['ta'], async (caller, params) => {
    const submission = await access.submissionOf(caller, params.submissionId);
    const [verdict] = await db
      .select({ id: verdicts.id, verdict: verdicts.verdict })
      .from(verdicts)
      .innerJoin(labConstraints, eq(labConstraints.id, verdicts.constraintId))
      .where(
        and(
          eq(verdicts.submissionId, submission.id),
          eq(labConstraints.code, params.constraintCode ?? ''),
        ),
      );
    if (!verdict) throw new ProblemError('not-found', 'No such verdict.');
    return { submission, verdict };
  });

  app.put<DecisionRoute>(
    '/submissions/:submissionId/verdicts/:constraintCode/decision',
    {
      onRequest: decisionTa.onRequest,
      schema: {
        // Documentation only: the body is read by hand, so that every broken rule is listed.
        body: {
          description:
            '`verdict`: "pass" or "violation". `lines`: line numbers of the code; a violation needs at least one, a pass takes none.',
        },
        response: responses({ 200: verdictSchema }),
      },
    },
    async (request) => {
      const { caller, target } = decisionTa.of(request);
      const { submission, verdict } = target;
      const lines = codeLines(submission.code);
      const decision = readDecision(request.body, lines.length);

      return db.transaction(async (tx) => {
        const lab = await lockLab(tx, submission.labId, 'share');
        if (lab.published_at !== null) {
          throw new ProblemError(
            'lab-published',
            'The lab is published: its verdicts no longer change.',
          );
        }
        // Decisions on one verdict take turns, so `before` is the decision just in force and the
        // answer below shows this decision, not one another TA saved meanwhile.
        await tx.execute(sql`select 1 from ${verdicts} where id = ${verdict.id} for no key update`);
        const [previous] = await tx
          .select({ after: verdictDecisions.after })
          .from(verdictDecisions)
          .where(eq(verdictDecisions.verdictId, verdict.id))
          .orderBy(sql`${verdictDecisions.id} desc`)
          .limit(1);
        await tx.insert(verdictDecisions).values({
          verdictId: verdict.id,
          taId: caller.id,
          before: previous?.after ?? verdict.verdict,
          after: decision.verdict,
          evidence: decision.lines.map((line) => ({ line, text: lines[line - 1]! })),
        });
        const rows = await verdictsOf(tx, submission.id);
        return verdictView(rows.find((r) => r.code === request.params.constraintCode)!);
      });
    },
  );

  const labTa = access.guard(['ta'], (caller, params) => access.labOf(caller, params.labId));

  app.post(
    '/labs/:labId/publish',
    {
      onRequest: labTa.onRequest,
      schema: { response: responses({ 200: publishSchema }) },
    },
    async (request) => {
      const { caller, target: lab } = labTa.of(request);
      const published = await db.transaction(async (tx) => {
        const current = await lockLab(tx, lab.id, 'update');
        if (current.published_at === null) {
          if (Date.now() <= lab.deadline.getTime()) {
            throw new ProblemError('lab-open', 'The deadline has not passed yet.');
          }
          const blocker = await publishBlocker(tx, lab.id);
          if (blocker) throw new ProblemError('review-pending', blocker);
          await tx
            .update(labs)
            .set({ publishedAt: sql`now()`, publishedBy: caller.id })
            .where(eq(labs.id, lab.id));
        }
        const [row] = await tx
          .select({ at: labs.publishedAt, id: users.id, email: users.email })
          .from(labs)
          .innerJoin(users, eq(users.id, labs.publishedBy))
          .where(eq(labs.id, lab.id));
        return row!;
      });
      return {
        labId: lab.id,
        publishedAt: published.at!.toISOString(),
        publishedBy: { id: published.id, email: published.email },
      };
    },
  );

  done();
};
