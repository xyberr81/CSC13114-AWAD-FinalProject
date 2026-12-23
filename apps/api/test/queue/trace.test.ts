// One submission is one trace: the request, the wait in the queue, the judge, the review, the model
// calls and the verdicts, although three processes do the work.
import { Writable } from 'node:stream';
import { SpanStatusCode } from '@opentelemetry/api';
import { InMemorySpanExporter, type ReadableSpan } from '@opentelemetry/sdk-trace';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { createLogger } from '../../src/log.js';
import { review, type ModelClient } from '../../src/review/review.js';
import type { Judge } from '../../src/sandbox/judge.js';
import { startTelemetry, type Telemetry } from '../../src/telemetry.js';
import { startWorker } from '../../src/worker/worker.js';
import { makeLab, startEnv, submitted, verdictsOf, type TestEnv } from './helpers.js';

const WAIT = { timeout: 20_000, interval: 100 };
const exporter = new InMemorySpanExporter();

let env: TestEnv;
let telemetry: Telemetry;
beforeAll(async () => {
  telemetry = startTelemetry('api', exporter);
  env = await startEnv();
});
afterAll(async () => {
  await env.close();
  await telemetry.stop();
});
beforeEach(async () => {
  await telemetry.flush();
  exporter.reset();
});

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
      text: JSON.stringify({ reason: 'ok', constraint: 'C2', verdict: 'pass', evidence: [] }),
      promptTokens: 10,
      completionTokens: 2,
      costUsd: 0.000123,
    }),
};

/** Submits once and works until both verdicts are stored. */
async function run(judge: Judge) {
  let log = '';
  const stream = new Writable({
    write(chunk, _encoding, done) {
      log += String(chunk);
      done();
    },
  });
  const app = buildApp(
    { db: env.db, jwtSecret: 'queue-test-secret-queue-test-secret', queue: env.queue },
    { logger: { level: 'info', stream } },
  );
  const id = await submitted({ ...env, app }, await makeLab(env));
  const worker = await startWorker({
    db: env.db,
    queue: env.queue,
    judge,
    review,
    model,
    modelOff: false,
    jobs: ['judge', 'review'],
    pollingSeconds: 0.5,
    log: createLogger('worker', 'info', stream),
  });
  await expect.poll(async () => (await verdictsOf(env, id)).length, WAIT).toBe(2);
  await worker.stop();
  await app.close();
  await telemetry.flush();
  const request = exporter.getFinishedSpans().find((s) => s.name.startsWith('POST'))!;
  const { traceId } = request.spanContext();
  const spans = exporter.getFinishedSpans().filter((s) => s.spanContext().traceId === traceId);
  const lines = log
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Record<string, unknown>)
    .filter((line) => line.submissionId === id);
  return { id, traceId, spans, lines };
}

const parentOf = (spans: ReadableSpan[], name: string) => {
  const span = spans.find((s) => s.name === name);
  return spans.find((s) => s.spanContext().spanId === span?.parentSpanContext?.spanId)?.name;
};

describe('the trace of one submission', () => {
  it('goes from the request through both queues to the verdicts', async () => {
    const { id, spans } = await run(accepted);
    const parents = {
      'send judge': 'POST /v1/labs/:labId/submissions',
      'process judge': 'send judge',
      judge: 'process judge',
      'store result': 'process judge',
      'send review': 'store result',
      'process review': 'send review',
      review: 'process review',
      'hard rules': 'review',
      'model call': 'review',
      'store verdicts': 'process review',
    };
    expect(Object.fromEntries(Object.keys(parents).map((n) => [n, parentOf(spans, n)]))).toEqual(
      parents,
    );
    for (const name of ['POST /v1/labs/:labId/submissions', 'process judge', 'process review']) {
      expect(spans.find((s) => s.name === name)!.attributes).toMatchObject({
        'leetkob.submission_id': id,
      });
    }
    expect(spans.filter((s) => s.name === 'wait in queue')).toHaveLength(2);
    expect(spans.every((s) => s.status.code !== SpanStatusCode.ERROR)).toBe(true);
  });

  it('is named in every log line of the submission', async () => {
    const { traceId, lines } = await run(accepted);
    expect(lines.length).toBeGreaterThanOrEqual(6);
    expect(new Set(lines.map((line) => line.traceId))).toEqual(new Set([traceId]));
  });

  it('keeps a failed attempt and its retry in the same trace', async () => {
    let runs = 0;
    const { spans } = await run((...args) =>
      ++runs === 1 ? Promise.reject(new Error('The sandbox did not start')) : accepted(...args),
    );
    const attempts = spans.filter((s) => s.name === 'process judge');
    expect(attempts.map((s) => [s.attributes['pgboss.job.retry_count'], s.status.code])).toEqual([
      [0, SpanStatusCode.ERROR],
      [1, SpanStatusCode.UNSET],
    ]);
    expect(JSON.stringify(attempts.map((s) => [s.status, s.events]))).not.toContain('sandbox');
  });
});
