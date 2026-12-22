import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { labConstraints, labs, modelCalls, submissions, verdicts } from '../db/schema.js';
import type { Logger } from '../log.js';
import { measureModelCall, measureVerdict } from '../metrics.js';
import {
  LAB_COST_CAP_USD,
  type ModelCall,
  type review,
  type ReviewOptions,
} from '../review/review.js';
import { inSpan } from '../trace.js';
import { tracedModel } from './traced-model.js';

export interface ReviewDeps {
  db: Db;
  review: typeof review;
  model: ReviewOptions['model'];
  modelOff: boolean;
  /** The cost cap of one lab (brief §3); LAB_COST_CAP_USD when left out. */
  labCostCapUsd?: number;
  log?: Logger;
}

/**
 * Safe to run any number of times: only constraints without a verdict are reviewed, and one that
 * gets a verdict meanwhile keeps its first.
 */
export async function handleReview(
  { db, review, model, modelOff, labCostCapUsd = LAB_COST_CAP_USD, log: workerLog }: ReviewDeps,
  submissionId: number,
): Promise<void> {
  const log = workerLog?.child({ job: 'review', submissionId });
  const [submission] = await db
    .select({
      labId: submissions.labId,
      code: submissions.code,
      status: submissions.status,
      statement: labs.statement,
    })
    .from(submissions)
    .innerJoin(labs, eq(labs.id, submissions.labId))
    .where(eq(submissions.id, submissionId));
  if (submission?.status !== 'accepted') return;

  const constraints = await db
    .select({ id: labConstraints.id, code: labConstraints.code, text: labConstraints.text })
    .from(labConstraints)
    .leftJoin(
      verdicts,
      and(eq(verdicts.constraintId, labConstraints.id), eq(verdicts.submissionId, submissionId)),
    )
    .where(and(eq(labConstraints.labId, submission.labId), isNull(verdicts.id)))
    .orderBy(asc(labConstraints.code));
  if (constraints.length === 0) {
    log?.info('already reviewed, nothing to do');
    return;
  }

  log?.info({ labId: submission.labId, constraints: constraints.length }, 'review started');
  const started = Date.now();
  const input = {
    statement: submission.statement,
    constraints: constraints.map(({ code, text }) => ({ code, text })),
    code: submission.code,
  };
  const reviewed = await inSpan('review', {}, () =>
    review(input, {
      model: tracedModel(model),
      modelOff,
      // Read before every call, so calls of this review and of reviews running beside it count.
      costCap: { capUsd: labCostCapUsd, spentUsd: () => labSpentUsd(db, submission.labId) },
      logCall: async ({ costUsd, ...call }) => {
        const outcome = outcomeOf(call);
        measureModelCall(call.model, outcome, call.durationMs, costUsd);
        log?.info(
          {
            model: call.model,
            providerRequestId: call.providerRequestId,
            promptTokens: call.promptTokens,
            completionTokens: call.completionTokens,
            durationMs: call.durationMs,
            costUsd,
            outcome,
          },
          'model call',
        );
        await db.insert(modelCalls).values({
          submissionId,
          ...call,
          costUsd: costUsd === null ? null : costUsd.toFixed(6),
        });
      },
    }),
  );

  const byCode = new Map(reviewed.map((verdict) => [verdict.constraint, verdict]));
  const missing: string[] = [];
  const stored: object[] = [];
  const store = async () => {
    for (const { id, code } of constraints) {
      const verdict = byCode.get(code);
      if (!verdict) {
        missing.push(code);
        continue;
      }
      const rows = await db
        .insert(verdicts)
        .values({
          submissionId,
          constraintId: id,
          verdict: verdict.verdict,
          evidence: verdict.evidence,
          source: verdict.source,
          unsureReason: verdict.unsureReason,
          explanation: verdict.explanation,
        })
        .onConflictDoNothing()
        .returning({ id: verdicts.id });
      if (rows.length > 0) {
        measureVerdict(verdict.verdict, verdict.source, verdict.unsureReason);
        stored.push({
          constraint: code,
          verdict: verdict.verdict,
          source: verdict.source,
          unsureReason: verdict.unsureReason,
        });
      }
    }
  };
  await inSpan('store verdicts', {}, store);
  log?.info({ verdicts: stored, durationMs: Date.now() - started }, 'verdicts stored');
  if (missing.length > 0) {
    throw new Error(`Submission ${submissionId} got no verdict for ${missing.join(', ')}`);
  }
}

/** limits.ts keeps a failure in `response`, as `error: ...`; the text itself may quote the prompt. */
function outcomeOf({ response, providerRequestId }: Omit<ModelCall, 'costUsd'>) {
  if (response === null) return 'timeout';
  return providerRequestId === null && response.startsWith('error: ') ? 'error' : 'answered';
}

/** What every model call for a submission of this lab has cost so far. */
async function labSpentUsd(db: Db, labId: number): Promise<number> {
  const [row] = await db
    .select({ usd: sql<string>`coalesce(sum(${modelCalls.costUsd}), 0)` })
    .from(modelCalls)
    .innerJoin(submissions, eq(submissions.id, modelCalls.submissionId))
    .where(eq(submissions.labId, labId));
  return Number(row?.usd ?? 0);
}

/** The labs whose model calls have cost the most so far. */
export async function mostExpensiveLabs(db: Db): Promise<{ labId: number; usd: number }[]> {
  const usd = sql<string>`sum(${modelCalls.costUsd})`;
  const rows = await db
    .select({ labId: submissions.labId, usd })
    .from(modelCalls)
    .innerJoin(submissions, eq(submissions.id, modelCalls.submissionId))
    .groupBy(submissions.labId)
    .having(sql`${usd} > 0`)
    .orderBy(desc(usd))
    .limit(5);
  return rows.map((row) => ({ labId: row.labId, usd: Number(row.usd) }));
}
