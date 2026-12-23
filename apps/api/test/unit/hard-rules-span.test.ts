// The trace shows the hard rules as a step of their own (PA#5 rubric, criterion 3): one span per
// constraint, which says whether the hard rules decided it. The code and the evidence stay out.
import { InMemorySpanExporter } from '@opentelemetry/sdk-trace';
import { afterEach, describe, expect, it } from 'vitest';
import { review, type ModelClient, type ReviewInput } from '../../src/review/review.js';
import { startTelemetry, type Telemetry } from '../../src/telemetry.js';
import { inSpan } from '../../src/trace.js';

const CODE = '#include <algorithm>\nint main() { int a[3] = {3, 1, 2}; std::sort(a, a + 3); }\n';

const input: ReviewInput = {
  statement: 'Sort three numbers.',
  constraints: [
    { code: 'C1', text: 'Do not call `std::sort`.' },
    { code: 'C2', text: 'Sort with a merge sort you wrote yourself.' },
  ],
  code: CODE,
};

const model: ModelClient = {
  name: 'fake/model',
  complete: () =>
    Promise.resolve({
      providerRequestId: 'gen-1',
      text: JSON.stringify({ reason: 'ok', constraint: 'C2', verdict: 'pass', evidence: [] }),
      promptTokens: 1,
      completionTokens: 1,
      costUsd: 0,
    }),
};

let telemetry: Telemetry | undefined;
afterEach(async () => {
  await telemetry?.stop();
  telemetry = undefined;
});

async function spansOfReview() {
  const exporter = new InMemorySpanExporter();
  telemetry = startTelemetry('review-worker', exporter);
  const verdicts = await inSpan('review', {}, () =>
    review(input, { modelOff: false, model, logCall: () => undefined }),
  );
  await telemetry.flush();
  return { verdicts, spans: exporter.getFinishedSpans() };
}

describe('the hard rules in the trace', () => {
  it('are one span per constraint, inside the review', async () => {
    const { verdicts, spans } = await spansOfReview();
    expect(verdicts.map((v) => [v.constraint, v.source, v.verdict])).toEqual([
      ['C1', 'hard_rule', 'violation'],
      ['C2', 'model', 'pass'],
    ]);
    const reviewSpan = spans.find((s) => s.name === 'review')!;
    const hardRules = spans.filter((s) => s.name === 'hard rules');
    expect(hardRules.map((s) => s.attributes)).toEqual([
      {
        'leetkob.constraint': 'C1',
        'leetkob.hard_rules.decided': true,
        'leetkob.verdict': 'violation',
      },
      { 'leetkob.constraint': 'C2', 'leetkob.hard_rules.decided': false },
    ]);
    for (const span of hardRules) {
      expect(span.parentSpanContext?.spanId).toBe(reviewSpan.spanContext().spanId);
    }
  });

  it('hold no code and no evidence', async () => {
    const { spans } = await spansOfReview();
    expect(spans.filter((s) => s.name === 'hard rules')).toHaveLength(2);
    const sent = JSON.stringify(spans.map((s) => [s.attributes, s.events]));
    expect(sent).not.toContain('std::sort(a');
    expect(sent).not.toContain('"line"');
  });
});
