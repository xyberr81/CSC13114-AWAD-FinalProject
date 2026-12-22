// PA#5: appeals (brief §4, item 4; FAQ-13, FAQ-14). After Publish a student appeals a deduction, and
// a TA of the class accepts it, which removes the deduction, or rejects it. Contract appeals.md.
import { and, eq, sql } from 'drizzle-orm';
import type { FastifyPluginCallback } from 'fastify';
import { createAccess } from '../access.js';
import { appealItems, appealItemSchema, appealSchema } from '../appeals.js';
import { appeals, labs, submissions } from '../db/schema.js';
import { appealsUntil, marksOf, scoreOf } from '../marks.js';
import { ProblemError, type ProblemFieldError } from '../problem.js';
import { responses, text, trimmedText } from '../schemas.js';
import type { RouteDeps } from './deps.js';
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE,
  MAX_PAGE_SIZE,
  pagingErrors,
  readPage,
} from './review-queue.js';

const STATUSES = ['pending', 'accepted', 'rejected'] as const;
type Status = (typeof STATUSES)[number];

interface CreateRoute {
  Params: { submissionId: string };
  Body: { constraintCode: string; reason: string };
}
interface ListRoute {
  Querystring: { status?: string; page?: string; pageSize?: string };
}
interface DecideRoute {
  Params: { appealId: string };
  Body: { status: 'accepted' | 'rejected'; response: string };
}

const createBody = {
  type: 'object',
  required: ['constraintCode', 'reason'],
  properties: { constraintCode: text(1, 20, { blank: true }), reason: trimmedText(10, 2000) },
} as const;

const decideBody = {
  type: 'object',
  required: ['status', 'response'],
  properties: {
    status: { type: 'string', enum: ['accepted', 'rejected'] },
    response: trimmedText(1, 2000),
  },
} as const;

const listSchema = {
  type: 'object',
  properties: {
    items: { type: 'array', items: appealItemSchema },
    page: { type: 'integer' },
    pageSize: { type: 'integer' },
    total: { type: 'integer' },
    pending: { type: 'integer' },
  },
} as const;

/** Check 5 of pa3-api.md §1 for the query of §3.1: every bad value is listed. */
function readQuery(query: ListRoute['Querystring']) {
  const { page, pageSize } = readPage(query);
  const status = STATUSES.find((s) => s === query.status);
  const errors: ProblemFieldError[] = pagingErrors({ page, pageSize });
  if (query.status !== undefined && status === undefined) {
    errors.push({ parameter: 'status', detail: 'must be pending, accepted or rejected' });
  }
  if (page === null || pageSize === null || errors.length > 0) {
    const n = errors.length;
    throw new ProblemError(
      'validation',
      `${n} ${n === 1 ? 'parameter is' : 'parameters are'} invalid`,
      errors,
    );
  }
  return { status, page, pageSize };
}

export const appealRoutes: FastifyPluginCallback<RouteDeps> = (app, deps, done) => {
  const { db } = deps;
  const access = createAccess(deps);

  const ownSubmission = access.guard(['student'], (caller, params) =>
    access.submissionOf(caller, params.submissionId),
  );
  const labTa = access.guard(['ta'], (caller, params) => access.labOf(caller, params.labId));
  const appealTa = access.guard(['ta'], (caller, params) =>
    access.appealOf(caller, params.appealId),
  );

  app.post<CreateRoute>(
    '/submissions/:submissionId/appeals',
    {
      onRequest: ownSubmission.onRequest,
      schema: { body: createBody, response: responses({ 201: appealSchema }) },
    },
    async (request, reply) => {
      const { target: submission } = ownSubmission.of(request);
      const { constraintCode } = request.body;
      const exists = () =>
        new ProblemError('appeal-exists', `You have already appealed ${constraintCode}.`);

      // The rules of §2.1, in order.
      const [lab] = await db
        .select({ publishedAt: labs.publishedAt })
        .from(labs)
        .where(eq(labs.id, submission.labId));
      if (!lab?.publishedAt) {
        throw new ProblemError('lab-not-published', 'The marks of this lab are not published yet.');
      }
      const until = appealsUntil(lab.publishedAt);
      if (Date.now() > until.getTime()) {
        throw new ProblemError(
          'appeal-window-closed',
          `Appeals on this lab closed at ${until.toISOString()}.`,
        );
      }
      const earlier = await appealItems(db, eq(appeals.submissionId, submission.id));
      if (earlier.some((a) => a.constraint.code === constraintCode)) throw exists();
      const marks = await marksOf(db, submission);
      const deducted = marks?.deductions.find((d) => d.constraint.code === constraintCode);
      if (!deducted) {
        throw new ProblemError(
          'not-deducted',
          `${constraintCode} is not a deduction of this submission's marks.`,
        );
      }

      // Appeals sent at the same time all pass rule 3 above; the unique constraint keeps one.
      const [created] = await db
        .insert(appeals)
        .values({
          submissionId: submission.id,
          constraintId: deducted.constraintId,
          reason: request.body.reason.trim(),
        })
        .onConflictDoNothing()
        .returning({ id: appeals.id });
      if (!created) throw exists();
      const [item] = await appealItems(db, eq(appeals.id, created.id));
      return reply.status(201).send(item);
    },
  );

  app.get<ListRoute>(
    '/labs/:labId/appeals',
    {
      onRequest: labTa.onRequest,
      schema: {
        // Only for the documentation and the type of the values: they are read by hand, so that
        // every bad value is reported together.
        querystring: {
          type: 'object',
          properties: {
            status: {
              type: 'string',
              description: 'pending, accepted or rejected. All three when left out.',
            },
            page: {
              type: 'string',
              description: `An integer from 1 to ${MAX_PAGE}, in digits. Default 1.`,
            },
            pageSize: {
              type: 'string',
              description: `An integer from 1 to ${MAX_PAGE_SIZE}, in digits. Default ${DEFAULT_PAGE_SIZE}.`,
            },
          },
        },
        response: responses({ 200: listSchema }),
      },
    },
    async (request) => {
      const { target: lab } = labTa.of(request);
      const { status, page, pageSize } = readQuery(request.query);
      // One snapshot, so the items and both counts agree.
      return db.transaction(
        async (tx) => {
          const [counts] = await tx
            .select({
              total: status
                ? sql<number>`(count(*) filter (where ${appeals.status} = ${status}))::int`
                : sql<number>`count(*)::int`,
              pending: sql<number>`(count(*) filter (where ${appeals.status} = 'pending'))::int`,
            })
            .from(appeals)
            .innerJoin(submissions, eq(submissions.id, appeals.submissionId))
            .where(eq(submissions.labId, lab.id));
          const items = await appealItems(
            tx,
            and(eq(submissions.labId, lab.id), status ? eq(appeals.status, status) : undefined),
            { limit: pageSize, offset: (page - 1) * pageSize },
          );
          return { items, page, pageSize, ...counts! };
        },
        { isolationLevel: 'repeatable read', accessMode: 'read only' },
      );
    },
  );

  app.put<DecideRoute>(
    '/appeals/:appealId/decision',
    {
      onRequest: appealTa.onRequest,
      schema: { body: decideBody, response: responses({ 200: appealItemSchema }) },
    },
    async (request) => {
      const { caller, target } = appealTa.of(request);
      const status: Status = request.body.status;
      const response = request.body.response.trim();

      return db.transaction(async (tx) => {
        // Decisions on one submission take turns: a second decision on this appeal sees the first,
        // and one on another appeal reads the score the first left behind.
        await tx.execute(
          sql`select 1 from ${submissions} where id = ${target.submission.id} for no key update`,
        );
        const item = async () => (await appealItems(tx, eq(appeals.id, target.id)))[0]!;
        const current = await item();
        if (current.status !== 'pending') {
          if (current.status === status && current.response === response) return current;
          throw new ProblemError('appeal-decided', `This appeal is already ${current.status}.`);
        }

        // An appeal exists only for a deduction of a counted submission, so there are marks, and
        // nothing but an accepted appeal changes them after Publish.
        const { score, deductions } = (await marksOf(tx, target.submission))!;
        const scores =
          status === 'accepted'
            ? {
                scoreBefore: score,
                scoreAfter: scoreOf(
                  deductions.filter((d) => d.constraintId !== target.constraintId),
                ),
              }
            : {};
        await tx
          .update(appeals)
          .set({ status, response, decidedBy: caller.id, decidedAt: sql`now()`, ...scores })
          .where(eq(appeals.id, target.id));
        return item();
      });
    },
  );

  done();
};
