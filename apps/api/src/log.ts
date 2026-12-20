// The log of the API and the workers: one JSON object per line. What may not be in it: an email, a
// student's code, a prompt or an answer of the model, a token, a key.
import { trace } from '@opentelemetry/api';
import { DrizzleQueryError } from 'drizzle-orm';
import { pino, stdTimeFunctions, type DestinationStream, type Logger } from 'pino';

export type { Logger } from 'pino';

export type Service = 'api' | 'judge-worker' | 'review-worker' | 'worker';

// A type and not an interface: Fastify wants an index signature, which only a type gets by itself.
type LoggedError = {
  type: string;
  message: string;
  code?: string;
  stack: string;
  cause?: LoggedError;
};

/**
 * The frames of a stack. It starts with the message, which can hold lines that look like a frame, such
 * as `    at = 0;` in a student's code. A stack that does not hold the message as it is now gives none.
 */
function framesOf({ message, stack = '' }: Error): string {
  const start = stack.indexOf(message);
  if (start === -1) return '';
  const lines = stack.slice(start + message.length).split('\n');
  return lines.filter((line) => /^\s+at /.test(line)).join('\n');
}

/**
 * Only the fields named here. Drizzle puts the parameters of a failed query in its message, its stack
 * and a field, and PostgreSQL puts the row in `detail`.
 */
function describeError(error: unknown, depth = 0): LoggedError {
  if (!(error instanceof Error)) return { type: typeof error, message: 'not an Error', stack: '' };
  const { code } = error as { code?: unknown };
  return {
    type: error.constructor.name,
    message: error instanceof DrizzleQueryError ? `Failed query: ${error.query}` : error.message,
    ...(typeof code === 'string' ? { code } : {}),
    stack: framesOf(error),
    ...(error.cause !== undefined && depth < 3
      ? { cause: describeError(error.cause, depth + 1) }
      : {}),
  };
}

export const loggerOptions = (service: Service) => ({
  base: { service },
  timestamp: stdTimeFunctions.isoTime,
  mixin: () => {
    const traceId = trace.getActiveSpan()?.spanContext().traceId;
    return traceId ? { traceId } : {};
  },
  formatters: { level: (level: string) => ({ level }) },
  serializers: {
    err: (error: unknown) => describeError(error),
    req: ({ method, url }: { method: string; url: string }) => ({
      method,
      url: url.split('?')[0],
    }),
    res: ({ statusCode }: { statusCode: number }) => ({ statusCode }),
  },
  hooks: {
    // Without a message of its own, pino takes the error's, which no serializer sees.
    logMethod(this: Logger, args: Parameters<Logger['info']>, method: Logger['info']) {
      const [first, message] = args as [unknown, string?];
      const err = first instanceof Error ? first : (first as { err?: unknown } | null)?.err;
      if (err !== undefined && message === undefined) {
        const fields = first instanceof Error ? { err } : (first as object);
        method.apply(this, [fields, 'error']);
      } else method.apply(this, args);
    },
  },
});

export const createLogger = (
  service: Service,
  level: string,
  stream?: DestinationStream,
): Logger => {
  const options = { ...loggerOptions(service), level };
  return stream ? pino(options, stream) : pino(options);
};
