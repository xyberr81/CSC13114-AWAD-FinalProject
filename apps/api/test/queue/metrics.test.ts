// The numbers behind the dashboard and the alerts, from one submission through the API and the worker.
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  type Histogram,
} from '@opentelemetry/sdk-metrics';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../src/app.js';
import { modelCalls } from '../../src/db/schema.js';
import { measureLabCost, measureQueue } from '../../src/metrics.js';
import { review, type ModelClient } from '../../src/review/review.js';
import type { Judge } from '../../src/sandbox/judge.js';
import { startTelemetry, type Telemetry } from '../../src/telemetry.js';
import { handleJudge } from '../../src/worker/judge-job.js';
import { handleReview, mostExpensiveLabs } from '../../src/worker/review-job.js';
import { makeLab, startEnv, submitted, type TestEnv } from './helpers.js';

let env: TestEnv;
let telemetry: Telemetry;
let exporter: InMemoryMetricExporter;
beforeAll(async () => {
  env = await startEnv();
});
afterAll(() => env.close());
beforeEach(() => {
  exporter = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE);
  telemetry = startTelemetry('api', undefined, exporter);
  return () => telemetry.stop();
});

/** The points of every metric as they are now, by name. */
async function measured() {
  exporter.reset();
  await telemetry.flush();
  const metrics = exporter
    .getMetrics()
    .at(-1)!
    .scopeMetrics.flatMap((scope) => scope.metrics);
  return Object.fromEntries(metrics.map((m) => [m.descriptor.name, m.dataPoints]));
}

const accepted: Judge = (_code, tests) =>
  Promise.resolve({
    status: 'accepted',
    tests: tests.map((t) => ({ testId: t.id, status: 'accepted', timeMs: 5, memoryKb: null })),
  });
const answering =
  (verdict: string): ModelClient['complete'] =>
  () =>
    Promise.resolve({
      providerRequestId: 'gen-1',
      text: JSON.stringify({ reason: 'ok', constraint: 'C2', verdict, evidence: [] }),
      promptTokens: 10,
      completionTokens: 2,
      costUsd: 0.25,
    });

/** Two runs that both start before either has a result. */
const judgedTwice = async (id: number) => {
  let entered = 0;
  const together: Judge = async (...args) => {
    entered++;
    await expect.poll(() => entered).toBe(2);
    return accepted(...args);
  };
  const deps = { db: env.db, queue: env.queue, judge: together };
  await Promise.all([handleJudge(deps, id), handleJudge(deps, id)]);
};

const work = async (id: number, complete: ModelClient['complete']) => {
  const deps = { db: env.db, queue: env.queue, judge: accepted, review, modelOff: false };
  await handleJudge(deps, id);
  await handleReview({ ...deps, model: { name: 'fake/model', complete } }, id);
};

describe('one submission', () => {
  it('is counted in the request, the time to its result, the model call and the verdicts', async () => {
    const app = buildApp(
      { db: env.db, jwtSecret: 'queue-test-secret-queue-test-secret', queue: env.queue },
      { logger: false },
    );
    const id = await submitted({ ...env, app }, await makeLab(env));
    await app.inject('/v1/health');
    await app.inject('/v1/23120999@student.test');
    await app.close();
    await env.db.execute(
      sql`UPDATE submissions SET created_at = now() - interval '70 seconds' WHERE id = ${id}`,
    );
    await work(id, answering('pass'));

    const points = await measured();
    expect(points['http.server.request.duration']!.map((p) => p.attributes)).toEqual([
      {
        'http.request.method': 'POST',
        'http.route': '/v1/labs/:labId/submissions',
        'http.response.status_code': 201,
      },
      {
        'http.request.method': 'GET',
        'http.route': '(no route)',
        'http.response.status_code': 404,
      },
    ]);
    const { buckets, count } = points['leetkob.submission.time_to_result']![0]!.value as Histogram;
    expect(count).toBe(1);
    // Later than 60 seconds, so a miss for the SLO: that bound must exist.
    expect(buckets.boundaries).toContain(60);
    expect(buckets.counts[buckets.boundaries.indexOf(90)]).toBe(1);
    expect(points['leetkob.judge.duration']![0]).toMatchObject({
      attributes: { 'leetkob.status': 'accepted' },
      value: { count: 1 },
    });
    expect(points['leetkob.model.call.duration']![0]).toMatchObject({
      attributes: { 'gen_ai.request.model': 'fake/model', 'leetkob.model.outcome': 'answered' },
      value: { count: 1 },
    });
    expect(points['leetkob.model.cost']![0]!.value).toBe(0.25);
    expect(points['leetkob.verdicts']!.map((p) => p.attributes)).toEqual([
      { 'leetkob.verdict': 'pass', 'leetkob.verdict.source': 'hard_rule' },
      { 'leetkob.verdict': 'pass', 'leetkob.verdict.source': 'model' },
    ]);
  });

  it('takes the time to its result from the clock of the database, not of the worker', async () => {
    const id = await submitted(env, await makeLab(env));
    await env.db.execute(
      sql`UPDATE submissions SET created_at = now() - interval '70 seconds' WHERE id = ${id}`,
    );
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() - 3_600_000 });
    try {
      await work(id, answering('pass'));
    } finally {
      vi.useRealTimers();
    }
    const points = await measured();
    const { buckets } = points['leetkob.submission.time_to_result']![0]!.value as Histogram;
    expect(buckets.counts[buckets.boundaries.indexOf(90)]).toBe(1);
  });

  it('counts only once when two workers judge it and the review is delivered again', async () => {
    const id = await submitted(env, await makeLab(env));
    await judgedTwice(id);
    await work(id, answering('pass'));
    await work(id, answering('pass'));
    const points = await measured();
    expect(points['leetkob.submission.time_to_result']![0]!.value).toMatchObject({ count: 1 });
    expect(points['leetkob.verdicts']!.map((p) => p.value)).toEqual([1, 1]);
  });

  it('an unsure verdict has its reason, and a failed call its outcome', async () => {
    const id = await submitted(env, await makeLab(env));
    await work(id, () => Promise.reject(new Error('23120999@student.test')));
    const points = await measured();
    expect(points['leetkob.model.call.duration']!.map((p) => p.attributes)).toEqual([
      { 'gen_ai.request.model': 'fake/model', 'leetkob.model.outcome': 'error' },
    ]);
    expect(points['leetkob.verdicts']!.map((p) => p.attributes)).toContainEqual({
      'leetkob.verdict': 'unsure',
      'leetkob.verdict.source': 'model',
      'leetkob.verdict.unsure_reason': 'timeout',
    });
    expect(JSON.stringify(points)).not.toContain('23120999');
  });
});

describe('the queue', () => {
  it('reports how many jobs wait and how old the oldest is, also after a failed attempt', async () => {
    const quiet = await startEnv();
    try {
      measureQueue(quiet.queue);
      const ofJudge = async () => {
        const points = await measured();
        const judge = (name: string) =>
          points[name]!.filter((p) => p.attributes['messaging.destination.name'] === 'judge');
        const jobs = judge('leetkob.queue.jobs').map((p) => [
          p.attributes['leetkob.job.state'],
          p.value,
        ]);
        const age = judge('leetkob.queue.oldest_job.age')[0]!.value as number;
        return { ...(Object.fromEntries(jobs) as Record<string, number>), age };
      };
      expect(await ofJudge()).toEqual({ waiting: 0, running: 0, failed: 0, age: 0 });

      const lab = await makeLab(quiet);
      await submitted(quiet, lab);
      const [job] = await quiet.queue.boss.fetch('judge');
      await quiet.queue.boss
        .getDb()
        .executeSql(
          `UPDATE ${quiet.schema}.job SET created_on = now() - interval '5 minutes' WHERE id = $1`,
          [job!.id],
        );
      expect(await ofJudge()).toMatchObject({ waiting: 0, running: 1 });
      await quiet.queue.boss.fail('judge', job!.id);

      const { age, ...jobs } = await ofJudge();
      expect(jobs).toEqual({ waiting: 1, running: 0, failed: 0 });
      expect(age).toBeGreaterThanOrEqual(300);

      // The last retry: pg-boss gives up, and the submission still has no result.
      await quiet.queue.boss
        .getDb()
        .executeSql(
          `UPDATE ${quiet.schema}.job SET retry_count = retry_limit, start_after = now() WHERE id = $1`,
          [job!.id],
        );
      const [last] = await quiet.queue.boss.fetch('judge');
      expect(last!.id).toBe(job!.id);
      await quiet.queue.boss.fail('judge', job!.id);
      const gaveUp = await ofJudge();
      expect(gaveUp).toMatchObject({ waiting: 0, running: 0, failed: 1 });
      expect(gaveUp.age).toBeGreaterThanOrEqual(300);
    } finally {
      await quiet.close();
    }
  });
});

describe('the cost of a lab', () => {
  it('is reported next to the cap', async () => {
    const lab = await makeLab(env);
    const id = await submitted(env, lab);
    // More than any earlier lab, also when the tests run twice on one database.
    const usd = 900 + lab.labId;
    await env.db.insert(modelCalls).values({
      submissionId: id,
      model: 'fake/model',
      durationMs: 1,
      costUsd: usd.toFixed(6),
      prompt: 'p',
    });
    measureLabCost(() => mostExpensiveLabs(env.db), 1);
    const points = await measured();
    expect(points['leetkob.lab.cost_cap']![0]!.value).toBe(1);
    expect(points['leetkob.lab.cost']![0]).toMatchObject({
      attributes: { 'leetkob.lab_id': lab.labId },
      value: usd,
    });
  });
});
