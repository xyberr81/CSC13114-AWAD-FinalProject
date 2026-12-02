// Guardrail 4 of brief §3, end to end: the review job counts what the lab has already spent in
// model_calls. A lab at its cap gets cost_limit without a call, and the TA sees that reason; another
// lab, under its own cap, is reviewed as usual.
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { issueToken } from '../../src/auth.js';
import { classMembers, labs, modelCalls, users } from '../../src/db/schema.js';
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

let asked = 0;
const passingModel: ModelClient = {
  name: 'fake/model',
  complete: () => {
    asked++;
    return Promise.resolve({
      providerRequestId: `gen-${asked}`,
      text: JSON.stringify({ reason: 'ok', constraint: 'C2', verdict: 'pass', evidence: [] }),
      promptTokens: 1,
      completionTokens: 1,
      costUsd: 0.01,
    });
  },
};

async function reviewed(labCostCapUsd: number, lab: Awaited<ReturnType<typeof makeLab>>) {
  const id = await submitted(env, lab);
  const jobDeps = {
    db: env.db,
    queue: env.queue,
    judge: accepted,
    review,
    model: passingModel,
    modelOff: false,
    labCostCapUsd,
  };
  await handleJudge(jobDeps, id);
  await handleReview(jobDeps, id);
  return id;
}

/** A model call of an earlier submission of the lab, which cost `costUsd`. */
async function spend(lab: Awaited<ReturnType<typeof makeLab>>, costUsd: string) {
  const earlier = await submitted(env, lab);
  await env.db.insert(modelCalls).values({
    submissionId: earlier,
    model: 'fake/model',
    durationMs: 1,
    costUsd,
    prompt: 'p',
    response: '{}',
  });
}

async function taOf(labId: number) {
  const [lab] = await env.db.select().from(labs).where(eq(labs.id, labId));
  const [ta] = await env.db
    .insert(users)
    .values({ email: `ta-${randomUUID().slice(0, 8)}@test.local`, passwordHash: 'x', role: 'ta' })
    .returning();
  await env.db.insert(classMembers).values({ classId: lab!.classId, userId: ta!.id, role: 'ta' });
  return issueToken(ta!.id, SECRET);
}

describe('cost cap per lab', () => {
  it('a lab at its cap: no call, unsure with cost_limit, and the TA sees the reason', async () => {
    const lab = await makeLab(env);
    await spend(lab, '0.600000');
    await spend(lab, '0.400000');
    const before = asked;
    const id = await reviewed(1, lab);

    expect(asked).toBe(before);
    const stored = (await verdictsOf(env, id)).sort((a, b) => a.constraintId - b.constraintId);
    expect(stored.map((v) => [v.verdict, v.source, v.unsureReason])).toEqual([
      ['pass', 'hard_rule', null],
      ['unsure', 'model', 'cost_limit'],
    ]);

    const res = await env.app.inject({
      method: 'GET',
      url: `/v1/submissions/${id}/review`,
      headers: { authorization: `Bearer ${await taOf(lab.labId)}` },
    });
    expect(res.statusCode).toBe(200);
    const c2 = res
      .json<{
        verdicts: { constraint: { code: string }; verdict: string; unsureReason: string }[];
      }>()
      .verdicts.find((v) => v.constraint.code === 'C2');
    expect(c2).toMatchObject({ verdict: 'unsure', unsureReason: 'cost_limit' });
  });

  it("another lab's spending does not count: a lab under its own cap calls the model", async () => {
    const full = await makeLab(env);
    await spend(full, '5.000000');
    const before = asked;
    const id = await reviewed(1, await makeLab(env));

    expect(asked).toBe(before + 1);
    const stored = (await verdictsOf(env, id)).sort((a, b) => a.constraintId - b.constraintId);
    expect(stored.map((v) => [v.verdict, v.unsureReason])).toEqual([
      ['pass', null],
      ['pass', null],
    ]);
  });
});
