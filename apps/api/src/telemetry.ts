// Sends the spans of this process to an OpenTelemetry collector, when there is one to send to
// (OTEL_EXPORTER_OTLP_ENDPOINT). A collector that is down costs spans, never a request or a job.
import { context, propagation, trace, type Attributes } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { W3CTraceContextPropagator } from '@opentelemetry/core';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {
  BatchSpanProcessor,
  TracerProvider,
  type ReadableSpan,
  type SpanExporter,
} from '@opentelemetry/sdk-trace';
import type { Service } from './log.js';

/** Besides these, only what is ours: `leetkob.*`. */
const ALLOWED = new Set([
  'db.namespace',
  'error.type',
  'gen_ai.request.model',
  'gen_ai.response.id',
  'gen_ai.usage.input_tokens',
  'gen_ai.usage.output_tokens',
  'http.request.method',
  'http.response.status_code',
  'http.route',
  'messaging.batch.message_count',
  'messaging.destination.name',
  'messaging.message.id',
  'messaging.operation.name',
  'messaging.operation.type',
  'messaging.system',
  'pgboss.job.retry_count',
  'pgboss.schema',
]);

const allowed = (attributes: Attributes): Attributes =>
  Object.fromEntries(
    Object.entries(attributes).filter(([key]) => ALLOWED.has(key) || key.startsWith('leetkob.')),
  );

/**
 * Libraries write to spans too. pg-boss records the error of a failed job, and the message of a failed
 * query holds its parameters, so events and error messages stay here; the log has the error.
 */
const withoutData = (span: ReadableSpan): ReadableSpan => ({
  name: span.name,
  kind: span.kind,
  spanContext: () => span.spanContext(),
  parentSpanContext: span.parentSpanContext,
  startTime: span.startTime,
  endTime: span.endTime,
  status: { code: span.status.code },
  attributes: allowed(span.attributes),
  links: span.links.map((link) => ({ context: link.context })),
  events: [],
  duration: span.duration,
  ended: span.ended,
  resource: span.resource,
  instrumentationScope: span.instrumentationScope,
  droppedAttributesCount: span.droppedAttributesCount,
  droppedEventsCount: span.droppedEventsCount,
  droppedLinksCount: span.droppedLinksCount,
});

const filtered = (exporter: SpanExporter): SpanExporter => ({
  export: (spans, done) => exporter.export(spans.map(withoutData), done),
  shutdown: () => exporter.shutdown(),
  forceFlush: () => exporter.forceFlush?.() ?? Promise.resolve(),
});

export interface Telemetry {
  flush: () => Promise<void>;
  /** Sends what is left, then stops. */
  stop: () => Promise<void>;
}

// Retries included. The last export runs while the process stops, and Docker ends a container 10
// seconds after asking it to stop.
const EXPORT_WITHIN = { timeoutMillis: 3_000 };

// The exporter reads its address and headers from the OTEL_* variables itself.
const exporterFromEnv = () =>
  process.env.OTEL_EXPORTER_OTLP_ENDPOINT ? new OTLPTraceExporter(EXPORT_WITHIN) : undefined;

export function startTelemetry(
  service: Service,
  exporter: SpanExporter | undefined = exporterFromEnv(),
): Telemetry {
  if (!exporter) return { flush: () => Promise.resolve(), stop: () => Promise.resolve() };

  const provider = new TracerProvider({
    resource: resourceFromAttributes({ 'service.name': service }),
    spanProcessors: [new BatchSpanProcessor({ exporter: filtered(exporter) })],
  });
  context.setGlobalContextManager(new AsyncLocalStorageContextManager());
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  trace.setGlobalTracerProvider(provider);

  return {
    flush: () => provider.forceFlush(),
    stop: async () => {
      // A collector that is down must not make the end of the process fail.
      await provider.shutdown().catch(() => undefined);
      trace.disable();
      propagation.disable();
      context.disable();
    },
  };
}
