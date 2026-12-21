// The numbers of the API and the workers. Without telemetry.ts started, every call here does nothing.
import { createNoopMeter, type Attributes, type Meter } from '@opentelemetry/api';
import type { FastifyInstance } from 'fastify';
import type { Queue } from './queue/queue.js';
import { isTraced } from './trace.js';

const seconds = (description: string, bounds: number[]) => ({
  description,
  unit: 's',
  advice: { explicitBucketBoundaries: bounds },
});

const instrumentsOf = (meter: Meter) => ({
  request: meter.createHistogram(
    'http.server.request.duration',
    seconds('Time to answer a request', [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10]),
  ),
  // The SLO is read from this one, so 60 must stay a bound (deploy/grafana).
  submissionToResult: meter.createHistogram(
    'leetkob.submission.time_to_result',
    seconds(
      'From the submission to its judge result, the wait in the queue included',
      [1, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 300, 600, 900, 1800],
    ),
  ),
  judge: meter.createHistogram(
    'leetkob.judge.duration',
    seconds(
      'Compiling and running the tests of one submission',
      [1, 2, 3, 4, 6, 8, 12, 20, 30, 60],
    ),
  ),
  modelCall: meter.createHistogram(
    'leetkob.model.call.duration',
    seconds('One call of the model, also a failed one', [0.5, 1, 2, 3, 5, 8, 12, 20, 30, 60]),
  ),
  modelCost: meter.createCounter('leetkob.model.cost', {
    description: 'What the model calls have cost',
    unit: 'USD',
  }),
  verdict: meter.createCounter('leetkob.verdicts', { description: 'Verdicts stored' }),
});

let meter = createNoopMeter();
let instruments = instrumentsOf(meter);

/**
 * The meter is not registered globally: pg-boss would add metrics of its own to a global one, and
 * what leaves the process is only what is listed here.
 */
export function useMeter(next: Meter = createNoopMeter()) {
  meter = next;
  instruments = instrumentsOf(next);
}

export function measureRequests(app: FastifyInstance) {
  app.addHook('onResponse', (request, reply, done) => {
    if (isTraced(request)) {
      instruments.request.record(reply.elapsedTime / 1000, {
        'http.request.method': request.method,
        'http.route': request.routeOptions.url ?? '(no route)',
        'http.response.status_code': reply.statusCode,
      });
    }
    done();
  });
}

export function measureJudged(status: string, durationMs: number, submittedAt: Date) {
  instruments.judge.record(durationMs / 1000, { 'leetkob.status': status });
  // The database set the start by its own clock, and a histogram drops a negative value.
  const waited = Math.max(0, Date.now() - submittedAt.getTime());
  instruments.submissionToResult.record(waited / 1000);
}

export function measureModelCall(
  model: string,
  outcome: 'answered' | 'timeout' | 'error',
  durationMs: number,
  costUsd: number | null,
) {
  const attributes: Attributes = { 'gen_ai.request.model': model };
  instruments.modelCall.record(durationMs / 1000, {
    ...attributes,
    'leetkob.model.outcome': outcome,
  });
  if (costUsd !== null) instruments.modelCost.add(costUsd, attributes);
}

export function measureVerdict(verdict: string, source: string, unsureReason: string | null) {
  instruments.verdict.add(1, {
    'leetkob.verdict': verdict,
    'leetkob.verdict.source': source,
    ...(unsureReason === null ? {} : { 'leetkob.verdict.unsure_reason': unsureReason }),
  });
}

/** For a process that stays up when the workers are down: that is when these numbers matter. */
export function measureQueue({ unfinished }: Pick<Queue, 'unfinished'>) {
  const jobs = meter.createObservableGauge('leetkob.queue.jobs', {
    description: 'Jobs that are not finished, or that failed for good',
  });
  const oldest = meter.createObservableGauge('leetkob.queue.oldest_job.age', {
    description:
      'Age of the oldest job that is not finished or failed for good; 0 when there is none',
    unit: 's',
  });
  meter.addBatchObservableCallback(
    async (result) => {
      for (const { name, waiting, running, failed, oldestSeconds } of await unfinished()) {
        const queue = { 'messaging.destination.name': name };
        result.observe(jobs, waiting, { ...queue, 'leetkob.job.state': 'waiting' });
        result.observe(jobs, running, { ...queue, 'leetkob.job.state': 'running' });
        result.observe(jobs, failed, { ...queue, 'leetkob.job.state': 'failed' });
        result.observe(oldest, oldestSeconds, queue);
      }
    },
    [jobs, oldest],
  );
}

export function measureLabCost(
  mostSpent: () => Promise<{ labId: number; usd: number }[]>,
  capUsd: number,
) {
  const cost = meter.createObservableGauge('leetkob.lab.cost', {
    description: 'What the model calls of a lab have cost, for the labs that cost the most',
    unit: 'USD',
  });
  const cap = meter.createObservableGauge('leetkob.lab.cost_cap', {
    description: 'Past this, the model is not called for a lab',
    unit: 'USD',
  });
  cap.addCallback((result) => result.observe(capUsd));
  cost.addCallback(async (result) => {
    for (const { labId, usd } of await mostSpent()) {
      result.observe(usd, { 'leetkob.lab_id': labId });
    }
  });
}
