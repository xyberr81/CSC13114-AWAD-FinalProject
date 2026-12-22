// Sends the spans and metrics of this process to an OpenTelemetry collector, when there is one to send
// to (OTEL_EXPORTER_OTLP_ENDPOINT). A collector that is down costs data, never a request or a job.
import { context, propagation, trace, type Attributes } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { W3CTraceContextPropagator } from '@opentelemetry/core';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {
  MeterProvider,
  PeriodicExportingMetricReader,
  type PushMetricExporter,
} from '@opentelemetry/sdk-metrics';
import {
  BatchSpanProcessor,
  TracerProvider,
  type ReadableSpan,
  type SpanExporter,
} from '@opentelemetry/sdk-trace';
import type { Service } from './log.js';
import { useMeter } from './metrics.js';

const METRICS_EVERY_MS = 15_000;
// The last export runs while the process stops, and Docker ends a container 10 seconds after asking it
// to stop. The first limit is for one export, its retries included. The second is for the metrics as a
// whole: before their export they are read, and that waits for the database.
const EXPORT_WITHIN = { timeoutMillis: 3_000 };
const STOP_WITHIN = { timeoutMillis: 5_000 };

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

// The exporters read their address and headers from the OTEL_* variables themselves.
const configured = () => Boolean(process.env.OTEL_EXPORTER_OTLP_ENDPOINT);

export function startTelemetry(
  service: Service,
  spans: SpanExporter | undefined = configured() ? new OTLPTraceExporter(EXPORT_WITHIN) : undefined,
  metrics: PushMetricExporter | undefined = configured()
    ? new OTLPMetricExporter(EXPORT_WITHIN)
    : undefined,
): Telemetry {
  if (!spans && !metrics) return { flush: () => Promise.resolve(), stop: () => Promise.resolve() };

  const resource = resourceFromAttributes({ 'service.name': service });
  const tracers = new TracerProvider({
    resource,
    spanProcessors: spans ? [new BatchSpanProcessor({ exporter: filtered(spans) })] : [],
  });
  const meters = new MeterProvider({
    resource,
    readers: metrics
      ? [
          new PeriodicExportingMetricReader({
            exporter: metrics,
            exportIntervalMillis: METRICS_EVERY_MS,
            exportTimeoutMillis: METRICS_EVERY_MS,
          }),
        ]
      : [],
  });
  context.setGlobalContextManager(new AsyncLocalStorageContextManager());
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  trace.setGlobalTracerProvider(tracers);
  useMeter(meters.getMeter('leetkob'));

  return {
    flush: async () => {
      await Promise.all([tracers.forceFlush(), meters.forceFlush()]);
    },
    stop: async () => {
      // A collector or a database that is down must not make the end of the process fail.
      await Promise.allSettled([tracers.shutdown(), meters.shutdown(STOP_WITHIN)]);
      useMeter();
      trace.disable();
      propagation.disable();
      context.disable();
    },
  };
}
