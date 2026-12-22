import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
  type FastifyServerOptions,
} from 'fastify';
import {
  INTERNAL_DETAIL,
  ProblemError,
  problem,
  type Problem,
  type ProblemFieldError,
} from './problem.js';
import { keywords } from './ajv.js';
import type { Db } from './db/client.js';
import { documentApi } from './docs.js';
import { loggerOptions } from './log.js';
import { measureRequests } from './metrics.js';
import { traceRequests } from './trace.js';
import type { JobQueue } from './queue/queue.js';
import { adminRoutes } from './routes/admin.js';
import { appealRoutes } from './routes/appeals.js';
import { authRoutes } from './routes/auth.js';
import { healthRoutes } from './routes/health.js';
import { labRoutes } from './routes/labs.js';
import { gateRoutes } from './routes/gate.js';
import { reviewQueueRoutes } from './routes/review-queue.js';
import { submissionResultRoutes } from './routes/submission-results.js';
import { submissionRoutes } from './routes/submissions.js';
import { versionRoutes } from './routes/version.js';

const PROBLEM_JSON = 'application/problem+json';

export interface AppDeps {
  db: Db;
  jwtSecret: string;
  /** Left out only by tests that do not judge: submissions then stay queued. */
  queue?: JobQueue;
  /** Shown by GET /v1/version. */
  commit?: string;
}

/** Without `loggerInstance`: a logger made elsewhere would not have the rules of log.ts. */
export type AppOptions = FastifyServerOptions & { loggerInstance?: never };

export function buildApp(deps: AppDeps, opts: AppOptions = {}): FastifyInstance {
  const { logger } = opts;
  // allErrors: a validation problem lists every broken field, not just the first.
  // coerceTypes off: Fastify's default would accept `"code": 12345` as the string "12345".
  // Query strings and path params are therefore parsed by hand (see parseId).
  const app = Fastify({
    ...opts,
    // Set here, so that no caller can log without the rules of log.ts.
    ...(logger ? { logger: { ...(logger === true ? {} : logger), ...loggerOptions('api') } } : {}),
    ajv: { customOptions: { allErrors: true, coerceTypes: false, keywords } },
    // A long id must reach its route's checks, so the token is checked first. Node's 16 KiB header
    // limit bounds the URL.
    routerOptions: { maxParamLength: 16 * 1024 },
    // A URL that cannot be decoded never reaches the handlers below.
    frameworkErrors: (_error, request, reply) => {
      void noSuchPath(request, reply);
    },
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    const body = toProblem(error);
    if (body.status >= 500) request.log.error({ err: error }, 'unhandled error');
    return reply.status(body.status).type(PROBLEM_JSON).send(body);
  });

  app.setNotFoundHandler(noSuchPath);

  // Bodies are JSON only: without this, Fastify would accept text/plain as a string (§2, 415).
  app.removeContentTypeParser('text/plain');
  // An empty JSON body is a missing body: let schema validation report it (pointer ""), in order.
  const parseJson = app.getDefaultJsonParser('error', 'error');
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (request, body, done) => {
    if (body === '') {
      done(null, undefined);
      return;
    }
    void parseJson(request, body as string, done);
  });

  traceRequests(app);
  measureRequests(app);
  documentApi(app);

  void app.register(healthRoutes, { prefix: '/v1' });
  void app.register(versionRoutes, { prefix: '/v1', commit: deps.commit });
  void app.register(authRoutes, { prefix: '/v1', ...deps });
  void app.register(adminRoutes, { prefix: '/v1', ...deps });
  void app.register(labRoutes, { prefix: '/v1', ...deps });
  void app.register(submissionRoutes, { prefix: '/v1', ...deps });
  void app.register(submissionResultRoutes, { prefix: '/v1', ...deps });
  void app.register(reviewQueueRoutes, { prefix: '/v1', ...deps });
  void app.register(gateRoutes, { prefix: '/v1', ...deps });
  void app.register(appealRoutes, { prefix: '/v1', ...deps });

  return app;
}

function noSuchPath(request: FastifyRequest, reply: FastifyReply) {
  const body = problem('not-found', `No such path: ${request.method} ${request.url.split('?')[0]}`);
  return reply.status(404).type(PROBLEM_JSON).send(body);
}

function toProblem(error: FastifyError): Problem {
  if (error instanceof ProblemError) return error.problem;

  if (error.validation) {
    const errors: ProblemFieldError[] = error.validation.map((v) => {
      const pointer = withMissing(v.instancePath ?? '', v.params);
      const detail = v.message ?? 'is invalid';
      return error.validationContext === 'querystring'
        ? { parameter: pointer.replace(/^\//, ''), detail }
        : { pointer, detail };
    });
    const n = errors.length;
    return problem('validation', `${n} ${n === 1 ? 'field is' : 'fields are'} invalid`, errors);
  }

  switch (error.code) {
    case 'FST_ERR_CTP_INVALID_JSON_BODY':
    case 'FST_ERR_CTP_EMPTY_JSON_BODY':
      return problem('invalid-json', 'The request body is not valid JSON.');
    case 'FST_ERR_CTP_BODY_TOO_LARGE':
      return problem('payload-too-large', 'The request body is too large.');
    case 'FST_ERR_CTP_INVALID_MEDIA_TYPE':
      return problem('unsupported-media-type', 'Send the body as application/json.');
  }

  return problem('internal', INTERNAL_DETAIL);
}

/** Ajv reports a missing property on its parent; point at the property itself. */
function withMissing(path: string, params: Record<string, unknown> | undefined): string {
  const missing = params?.missingProperty;
  return typeof missing === 'string' ? `${path}/${missing}` : path;
}
