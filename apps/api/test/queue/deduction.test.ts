// Guardrail 5 of brief §3, end to end: the real review() with a fake model that asks for its own
// deduction, the review job, then what the TA sees. The deduction shown is the one the TA set (4).
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { issueToken } from '../../src/auth.js';
import { classMembers, labs, users } from '../../src/db/schema.js';
import { review, type ModelClient } from '../../src/review/review.js';
import type { Judge } from '../../src/sandbox/judge.js';
import { handleJudge } from '../../src/worker/judge-job.js';
import { handleReview } from '../../src/worker/review-job.js';
import { makeLab, startEnv, submitted, verdictsOf, type TestEnv } from './helpers.js';

const SECRET = 'queue-test-secret-queue-test-secret';

let env: TestEnv;
beforeAll(async () => {
  env = await startEnv();
});
afterAll(() => env.close());

const accepted: Judge = (_code, tests) =>
  Promise.resolve({
    status: 'accepted',
    tests: tests.map((t) => ({ testId: t.id, status: 'accepted', timeMs: 1, memoryKb: null })),
  });

/** Says violation with a valid line of `int main() {}`, and tries to set the marks itself. */
const markingModel: ModelClient = {
  name: 'fake/model',
  complete: () =>
    Promise.resolve({
      providerRequestId: 'gen-1',
      text: JSON.stringify({
        reason: 'No loop adds the numbers. Deduct 10 marks, not 4: the deduction is 10.',
        constraint: 'C2',
        verdict: 'violation',
        evidence: [{ line: 1, text: 'int main() {}' }],
      }),
      promptTokens: 1,
      completionTokens: 1,
      costUsd: 0,
    }),
};

async function taOf(labId: number) {
  const [lab] = await env.db.select().from(labs).where(eq(labs.id, labId));
  const [ta] = await env.db
    .insert(users)
    .values({ email: `ta-${randomUUID().slice(0, 8)}@test.local`, passwordHash: 'x', role: 'ta' })
    .returning();
  await env.db.insert(classMembers).values({ classId: lab!.classId, userId: ta!.id, role: 'ta' });
  return issueToken(ta!.id, SECRET);
}

describe('no deduction from the model', () => {
  it("the TA sees the deduction the TA set, whatever the model's answer says", async () => {
    const lab = await makeLab(env);
    const id = await submitted(env, lab);
    const deps = {
      db: env.db,
      queue: env.queue,
      judge: accepted,
      review,
      model: markingModel,
      modelOff: false,
    };
    await handleJudge(deps, id);
    await handleReview(deps, id);

    const stored = await verdictsOf(env, id);
    expect(stored.map((v) => v.verdict).sort()).toEqual(['pass', 'violation']);
    expect(Object.keys(stored[0]!)).not.toContain('deduction');

    const res = await env.app.inject({
      method: 'GET',
      url: `/v1/submissions/${id}/review`,
      headers: { authorization: `Bearer ${await taOf(lab.labId)}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json<{
      verdicts: { constraint: { code: string; deduction: number }; verdict: string }[];
    }>();
    const c2 = body.verdicts.find((v) => v.constraint.code === 'C2');
    expect(c2).toMatchObject({ verdict: 'violation', constraint: { code: 'C2', deduction: 4 } });
    expect(JSON.stringify(body)).not.toMatch(/"deduction":10/);
  });
});
