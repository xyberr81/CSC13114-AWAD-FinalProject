// Spans of the API and the workers. Without telemetry.ts started, every call here does nothing.
import {
  context,
  SpanKind,
  SpanStatusCode,
  trace,
  type Attributes,
  type Context,
  type Span,
} from '@opentelemetry/api';
import type { FastifyInstance, FastifyRequest } from 'fastify';

/** Finds the trace of a submission by its id. */
export const SUBMISSION_ID = 'leetkob.submission_id';

// Asked for on every use: a tracer taken before telemetry starts could stay a no-op.
const tracer = () => trace.getTracer('leetkob');

const typeOf = (error: unknown) => (error instanceof Error ? error.constructor.name : typeof error);

/** Runs `fn` in a span of its own. A failure is marked by its type: its message may hold data. */
export function inSpan<T>(
  name: string,
  attributes: Attributes,
  fn: (span: Span) => Promise<T>,
  kind: SpanKind = SpanKind.INTERNAL,
): Promise<T> {
  return tracer().startActiveSpan(name, { attributes, kind }, async (span) => {
    try {
      return await fn(span);
    } catch (error) {
      span.setAttribute('error.type', typeOf(error));
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}

/** Adds to the span that is running, if there is one. */
export const annotate = (attributes: Attributes) =>
  void trace.getActiveSpan()?.setAttributes(attributes);

/** A span for something that is already over. */
export function pastSpan(name: string, start: Date, end: Date) {
  tracer().startSpan(name, { startTime: start }).end(end);
}

/** The health check is left out: it is called all day and would bury the rest. */
export const isTraced = (request: FastifyRequest) => request.routeOptions.url !== '/v1/health';

/** One span per request. A `traceparent` from outside is ignored, so a trace starts here. */
export function traceRequests(app: FastifyInstance) {
  const contexts = new WeakMap<FastifyRequest, Context>();

  app.addHook('onRequest', (request, _reply, done) => {
    if (!isTraced(request)) {
      done();
      return;
    }
    const route = request.routeOptions.url;
    const span = tracer().startSpan(`${request.method} ${route ?? '(no route)'}`, {
      kind: SpanKind.SERVER,
      root: true,
      attributes: {
        'http.request.method': request.method,
        ...(route === undefined ? {} : { 'http.route': route }),
      },
    });
    const own = trace.setSpan(context.active(), span);
    contexts.set(request, own);
    context.with(own, done);
  });

  // Again before the handler: reading the body may have left the context of onRequest.
  app.addHook('preHandler', (request, _reply, done) => {
    context.with(contexts.get(request) ?? context.active(), done);
  });

  app.addHook('onResponse', (request, reply, done) => {
    const own = contexts.get(request);
    const span = own && trace.getSpan(own);
    span?.setAttribute('http.response.status_code', reply.statusCode);
    if (reply.statusCode >= 500) span?.setStatus({ code: SpanStatusCode.ERROR });
    span?.end();
    done();
  });
}
