// One submission can be followed through the logs by its id, and no line holds what the student
// wrote, what the model was sent or answered, or who the student is.
import { Writable } from 'node:stream';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { createLogger } from '../../src/log.js';
import { review, type ModelClient } from '../../src/review/review.js';
import type { Judge } from '../../src/sandbox/judge.js';
import { startWorker } from '../../src/worker/worker.js';
import { makeLab, startEnv, statusOf, submitted, verdictsOf, type TestEnv } from './helpers.js';

const WAIT = { timeout: 20_000, interval: 100 };
const REASON = 'The loop adds the numbers itself.';

let env: TestEnv;
beforeAll(async () => {
  env = await startEnv();
});
afterAll(() => env.close());

function capture() {
  let text = '';
  const stream = new Writable({
    write(chunk, _encoding, done) {
      text += String(chunk);
      done();
    },
  });
  const lines = () =>
    text
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Record<string, unknown>);
  return { stream, text: () => text, lines };
}

const accepted: Judge = (_code, tests) =>
  Promise.resolve({
    status: 'accepted',
    tests: tests.map((t) => ({ testId: t.id, status: 'accepted', timeMs: 5, memoryKb: null })),
  });

const model: ModelClient = {
  name: 'fake/model',
  complete: () =>
    Promise.resolve({
      providerRequestId: 'gen-1',
      text: JSON.stringify({ reason: REASON, constraint: 'C2', verdict: 'pass', evidence: [] }),
      promptTokens: 10,
      completionTokens: 2,
      costUsd: 0.000123,
    }),
};

const SECRETS = ['int main', '@test.local', 'Print the sum', 'Add the numbers', REASON];

describe('the logs of one submission', () => {
  it('has a line for every step, from the request to the verdicts', async () => {
    const { stream, text, lines } = capture();
    const app = buildApp(
      { db: env.db, jwtSecret: 'queue-test-secret-queue-test-secret', queue: env.queue },
      { logger: { level: 'info', stream } },
    );
    const id = await submitted({ ...env, app }, await makeLab(env));
    const worker = await startWorker({
      db: env.db,
      queue: env.queue,
      judge: accepted,
      review,
      model,
      modelOff: false,
      jobs: ['judge', 'review'],
      pollingSeconds: 0.5,
      log: createLogger('worker', 'info', stream),
    });
    await expect
      .poll(() => lines().some((line) => line.msg === 'verdicts stored'), WAIT)
      .toBe(true);
    await worker.stop();

    const steps = lines().filter((line) => line.submissionId === id);
    expect(steps.map((line) => line.msg)).toEqual([
      'submission received',
      'judging started',
      'judged',
      'review started',
      'model call',
      'verdicts stored',
    ]);
    expect(steps[2]).toMatchObject({ job: 'judge', status: 'accepted' });
    expect(steps[4]).toMatchObject({
      job: 'review',
      model: 'fake/model',
      providerRequestId: 'gen-1',
      promptTokens: 10,
      completionTokens: 2,
      costUsd: 0.000123,
      outcome: 'answered',
    });
    expect(steps[5]).toMatchObject({
      verdicts: [
        { constraint: 'C1', verdict: 'pass', source: 'hard_rule', unsureReason: null },
        { constraint: 'C2', verdict: 'pass', source: 'model', unsureReason: null },
      ],
    });
    for (const secret of SECRETS) expect(text()).not.toContain(secret);
    await app.close();
  });

  it('a job that fails is an error line, and the retry is followed under the same id', async () => {
    const { stream, text, lines } = capture();
    const id = await submitted(env, await makeLab(env));
    let runs = 0;
    const worker = await startWorker({
      db: env.db,
      queue: env.queue,
      judge: (...args) =>
        ++runs === 1 ? Promise.reject(new Error('The sandbox did not start')) : accepted(...args),
      review,
      model: {
        ...model,
        complete: () => Promise.reject(new Error(`refused: ${SECRETS[2]}`)),
      },
      modelOff: false,
      jobs: ['judge', 'review'],
      pollingSeconds: 0.5,
      log: createLogger('worker', 'info', stream),
    });
    await expect.poll(async () => (await verdictsOf(env, id)).length, WAIT).toBe(2);
    await worker.stop();

    expect(await statusOf(env, id)).toBe('accepted');
    const steps = lines().filter((line) => line.submissionId === id);
    expect(steps.find((line) => line.level === 'error')).toMatchObject({
      job: 'judge',
      msg: 'job failed, will be retried',
      err: { message: 'The sandbox did not start' },
    });
    expect(steps.filter((line) => line.msg === 'judging started')).toHaveLength(2);
    expect(steps.find((line) => line.msg === 'model call')).toMatchObject({ outcome: 'error' });
    for (const secret of SECRETS) expect(text()).not.toContain(secret);
  });
});
