// PA#3: a student views their submission: status and per-test results, no test data (FAQ-02), no constraint verdicts (FAQ-08).
// Contract pa3-api.md §5.1. The response schema lists the only fields a student may see.
// pa4-human-gate.md §4: `marks` stays null until the lab is published; Publish is the only action
// that makes a deduction visible to a student.
import { and, asc, desc, eq } from 'drizzle-orm';
import type { FastifyPluginCallback } from 'fastify';
import { createAccess } from '../access.js';
import { labs, labTests, submissions, submissionTestResults } from '../db/schema.js';
import { verdictsOf, type Executor } from '../gate.js';
import { responses } from '../schemas.js';
import type { RouteDeps } from './deps.js';

const submissionResultSchema = {
  type: 'object',
  properties: {
    id: { type: 'integer' },
    labId: { type: 'integer' },
    language: { type: 'string' },
    status: { type: 'string' },
    createdAt: { type: 'string' },
    tests: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          position: { type: 'integer' },
          status: { type: 'string' },
          timeMs: { type: 'integer', nullable: true },
          memoryKb: { type: 'integer', nullable: true },
        },
      },
    },
    marks: {
      type: 'object',
      nullable: true,
      properties: {
        score: { type: 'integer' },
        deductions: {
          type: 'array',
          items: {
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
              evidence: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { line: { type: 'integer' }, text: { type: 'string' } },
                },
              },
            },
          },
        },
      },
    },
  },
} as const;

const FULL_MARKS = 10;

/**
 * The marks of a submission once its lab is published, for the student's counted submission only
 * (FAQ-02); null otherwise. The final verdict is the TA's decision if there is one, else the
 * checker's (FAQ-11: 10 minus the deductions, at least 0; FAQ-04: 0 when not Accepted).
 */
async function marksOf(
  db: Executor & Pick<RouteDeps['db'], 'select'>,
  submission: { id: number; labId: number; studentId: number; status: string },
) {
  const [lab] = await db
    .select({ publishedAt: labs.publishedAt })
    .from(labs)
    .where(eq(labs.id, submission.labId));
  if (!lab?.publishedAt) return null;
  const [counted] = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(
      and(eq(submissions.labId, submission.labId), eq(submissions.studentId, submission.studentId)),
    )
    .orderBy(desc(submissions.createdAt), desc(submissions.id))
    .limit(1);
  if (counted?.id !== submission.id) return null;
  if (submission.status !== 'accepted') return { score: 0, deductions: [] };

  const deductions = (await verdictsOf(db, submission.id))
    .filter((r) => (r.decision_verdict ?? r.verdict) === 'violation')
    .map((r) => ({
      constraint: { code: r.code, text: r.text, deduction: r.deduction },
      evidence: r.decision_verdict === null ? r.evidence : (r.decision_evidence ?? []),
    }));
  const total = deductions.reduce((sum, d) => sum + d.constraint.deduction, 0);
  return { score: Math.max(0, FULL_MARKS - total), deductions };
}

export const submissionResultRoutes: FastifyPluginCallback<RouteDeps> = (app, deps, done) => {
  const { db } = deps;
  const access = createAccess(deps);

  const ownSubmission = access.guard(['student'], (caller, params) =>
    access.submissionOf(caller, params.submissionId),
  );

  app.get(
    '/submissions/:submissionId',
    {
      onRequest: ownSubmission.onRequest,
      schema: { response: responses({ 200: submissionResultSchema }) },
    },
    async (request) => {
      const { target: submission } = ownSubmission.of(request);
      const tests = await db
        .select({
          position: labTests.position,
          status: submissionTestResults.status,
          timeMs: submissionTestResults.timeMs,
          memoryKb: submissionTestResults.memoryKb,
        })
        .from(submissionTestResults)
        .innerJoin(labTests, eq(labTests.id, submissionTestResults.testId))
        .where(eq(submissionTestResults.submissionId, submission.id))
        .orderBy(asc(labTests.position));
      return {
        id: submission.id,
        labId: submission.labId,
        language: submission.language,
        status: submission.status,
        createdAt: submission.createdAt.toISOString(),
        tests,
        marks: await marksOf(db, submission),
      };
    },
  );

  done();
};
