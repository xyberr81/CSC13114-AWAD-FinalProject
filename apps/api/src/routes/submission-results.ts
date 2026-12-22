// PA#3: a student views their submission: status and per-test results, no test data (FAQ-02), no constraint verdicts (FAQ-08).
// Contract pa3-api.md §5.1. The response schema lists the only fields a student may see.
// pa4-human-gate.md §4: `marks` stays null until the lab is published; Publish is the only action
// that makes a deduction visible to a student. appeals.md §2.2: `appeals` and `appealsUntil`.
import { asc, eq } from 'drizzle-orm';
import type { FastifyPluginCallback } from 'fastify';
import { createAccess } from '../access.js';
import { appealItems, appealSchema } from '../appeals.js';
import { appeals, labTests, submissionTestResults } from '../db/schema.js';
import { marksOf } from '../marks.js';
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
        appealsUntil: { type: 'string' },
      },
    },
    appeals: { type: 'array', items: appealSchema },
  },
} as const;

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
      // Before the marks: an appeal read as accepted is then always gone from them. The other way
      // round, a page that stops asking once nothing is pending could keep the old score.
      const appealed = await appealItems(db, eq(appeals.submissionId, submission.id));
      return {
        id: submission.id,
        labId: submission.labId,
        language: submission.language,
        status: submission.status,
        createdAt: submission.createdAt.toISOString(),
        tests,
        marks: await marksOf(db, submission),
        appeals: appealed,
      };
    },
  );

  done();
};
