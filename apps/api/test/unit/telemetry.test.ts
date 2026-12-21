// What may leave the process in a trace. Libraries write to spans too: pg-boss copies the message of a
// failed job, which for a failed query holds its parameters, and the Anthropic SDK can be switched by an
// environment variable to write prompts.
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { context, SpanStatusCode, trace } from '@opentelemetry/api';
import { AggregationTemporality, InMemoryMetricExporter } from '@opentelemetry/sdk-metrics';
import { InMemorySpanExporter } from '@opentelemetry/sdk-trace';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { measureQueue } from '../../src/metrics.js';
import { createAnthropicClient } from '../../src/review/anthropic.js';
import type { ModelClient } from '../../src/review/review.js';
import { startTelemetry, type Telemetry } from '../../src/telemetry.js';
import { inSpan } from '../../src/trace.js';
import { tracedModel } from '../../src/worker/traced-model.js';

const SECRET = '23120999@student.test';

let telemetry: Telemetry | undefined;
afterEach(async () => {
  await telemetry?.stop();
  telemetry = undefined;
  vi.unstubAllEnvs();
});

function start() {
  const exporter = new InMemorySpanExporter();
  telemetry = startTelemetry('api', exporter);
  return async () => {
    await telemetry!.flush();
    return exporter.getFinishedSpans();
  };
}

describe('what a span may hold', () => {
  it('drops attributes that are not listed, events, and the message of an error', async () => {
    const spans = start();
    trace.getTracer('a library').startActiveSpan('process judge', (span) => {
      span.setAttributes({ 'messaging.message.id': 'job-1', 'gen_ai.input.messages': SECRET });
      span.recordException(new Error(SECRET));
      span.setStatus({ code: SpanStatusCode.ERROR, message: SECRET });
      span.end();
    });
    const [span] = await spans();
    expect(span).toMatchObject({
      name: 'process judge',
      attributes: { 'messaging.message.id': 'job-1' },
      events: [],
      status: { code: SpanStatusCode.ERROR },
    });
    const { attributes, events, status } = span!;
    expect(JSON.stringify({ attributes, events, status })).not.toContain(SECRET);
    expect(span!.resource.attributes['service.name']).toBe('api');
    expect(span!.spanContext().traceId).toMatch(/^[0-9a-f]{32}$/);
  });

  it('inSpan() marks a failure by its type and throws it on', async () => {
    const spans = start();
    await expect(
      inSpan('compile', {}, () => Promise.reject(new TypeError(SECRET))),
    ).rejects.toThrow(SECRET);
    expect((await spans())[0]).toMatchObject({
      name: 'compile',
      attributes: { 'error.type': 'TypeError' },
      status: { code: SpanStatusCode.ERROR },
    });
  });
});

describe('a model call', () => {
  const request = { system: 's', prompt: SECRET, schema: {}, signal: new AbortController().signal };

  it('has the model, the tokens, the cost and the request id', async () => {
    const spans = start();
    const model: ModelClient = {
      name: 'fake/model',
      complete: () =>
        Promise.resolve({
          providerRequestId: 'req-1',
          text: SECRET,
          promptTokens: 10,
          completionTokens: 2,
          costUsd: 0.000123,
        }),
    };
    await tracedModel(model).complete(request);
    const [span] = await spans();
    expect(span).toMatchObject({
      name: 'model call',
      attributes: {
        'gen_ai.request.model': 'fake/model',
        'gen_ai.usage.input_tokens': 10,
        'gen_ai.usage.output_tokens': 2,
        'gen_ai.response.id': 'req-1',
        'leetkob.model.cost_usd': 0.000123,
        'leetkob.model.outcome': 'answered',
      },
    });
    expect(JSON.stringify(span!.attributes)).not.toContain(SECRET);
  });

  it.each([
    ['error', new AbortController().signal],
    ['timeout', AbortSignal.abort()],
  ])('that fails ends as %s', async (outcome, signal) => {
    const spans = start();
    const model: ModelClient = { name: 'm', complete: () => Promise.reject(new Error(SECRET)) };
    await expect(tracedModel(model).complete({ ...request, signal })).rejects.toThrow();
    expect((await spans())[0]!.attributes).toMatchObject({ 'leetkob.model.outcome': outcome });
  });

  const anthropic = (sent: Headers[]) =>
    createAnthropicClient({
      apiKey: 'test-key',
      model: 'claude-haiku-5-5',
      retryDelayMs: 0,
      fetch: (_url, init) => {
        sent.push(new Headers(init?.headers));
        return Promise.resolve(
          Response.json(
            {
              type: 'message',
              role: 'assistant',
              content: [{ type: 'text', text: SECRET }],
              stop_reason: 'end_turn',
              usage: { input_tokens: 10, output_tokens: 2 },
            },
            { headers: { 'request-id': 'req-1' } },
          ),
        );
      },
    });

  it('is one span, and tells the provider nothing about our trace', async () => {
    vi.stubEnv('ANTHROPIC_OPEN_TELEMETRY_TRACES_CONTENT_MODE', 'content');
    const spans = start();
    const sent: Headers[] = [];
    await inSpan('review', {}, () => tracedModel(anthropic(sent)).complete(request));
    expect(sent).toHaveLength(1);
    expect(sent[0]!.has('traceparent')).toBe(false);
    expect((await spans()).map((span) => span.name)).toEqual(['model call', 'review']);
  });

  it('tells the provider nothing either when the client is used without tracedModel()', async () => {
    const spans = start();
    const sent: Headers[] = [];
    await inSpan('review', {}, () => anthropic(sent).complete(request));
    expect(sent).toHaveLength(1);
    expect(sent[0]!.has('traceparent')).toBe(false);
    expect((await spans()).map((span) => span.name)).toEqual(['review']);
  });
});

describe('a collector that takes the connection and never answers', () => {
  it('holds up the end of the process for a few seconds only', async () => {
    const server = createServer(() => undefined);
    await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));
    try {
      const { port } = server.address() as AddressInfo;
      vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', `http://127.0.0.1:${port}`);
      const hanging = startTelemetry('api');
      await inSpan('compile', {}, () => Promise.resolve());
      const asked = performance.now();
      await hanging.stop();
      // Docker ends a container 10 seconds after asking it to stop.
      expect(performance.now() - asked).toBeLessThan(5_000);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  }, 15_000);
});

describe('a database that never answers', () => {
  it('holds up the end of the process for a few seconds only', async () => {
    const stuck = startTelemetry(
      'api',
      undefined,
      new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE),
    );
    measureQueue({ unfinished: () => new Promise(() => undefined) });
    const asked = performance.now();
    await stuck.stop();
    expect(performance.now() - asked).toBeLessThan(7_000);
  }, 20_000);
});

describe('without an address to send to', () => {
  it('nothing is traced', async () => {
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', '');
    telemetry = startTelemetry('api');
    await inSpan('compile', {}, (span) => {
      expect(span.isRecording()).toBe(false);
      expect(trace.getSpan(context.active())?.spanContext().traceId ?? '').toMatch(/^0*$/);
      return Promise.resolve();
    });
  });
});
