// Problem details (RFC 9457): the one error model of every /v1 response with a 4xx or 5xx status.
// Clients decide from `type`; `title` is fixed per type; `detail` describes this occurrence only.

export const PROBLEM_TYPE_BASE = 'https://leetkob.example/problems/';

export const PROBLEMS = {
  'invalid-json': { status: 400, title: 'Malformed JSON' },
  validation: { status: 400, title: 'Invalid request' },
  unauthenticated: { status: 401, title: 'Authentication required' },
  forbidden: { status: 403, title: 'Forbidden' },
  'not-found': { status: 404, title: 'Not found' },
  'idempotency-key-missing': { status: 400, title: 'Idempotency-Key required' },
  'lab-closed': { status: 409, title: 'Lab closed' },
  'invalid-credentials': { status: 401, title: 'Invalid credentials' },
  'email-taken': { status: 409, title: 'Email taken' },
  'class-code-taken': { status: 409, title: 'Class code taken' },
  'user-not-eligible': { status: 422, title: 'User not eligible' },
  'wrong-password': { status: 422, title: 'Wrong password' },
  'payload-too-large': { status: 413, title: 'Payload too large' },
  'unsupported-media-type': { status: 415, title: 'Unsupported media type' },
  'idempotency-key-reused': { status: 422, title: 'Idempotency-Key reused' },
  'lab-open': { status: 409, title: 'Lab still open' },
  'review-pending': { status: 409, title: 'Review pending' },
  'lab-published': { status: 409, title: 'Lab published' },
  'lab-not-published': { status: 409, title: 'Lab not published' },
  'appeal-window-closed': { status: 409, title: 'Appeal window closed' },
  'not-deducted': { status: 409, title: 'Not deducted' },
  'appeal-exists': { status: 409, title: 'Appeal exists' },
  'appeal-decided': { status: 409, title: 'Appeal decided' },
  internal: { status: 500, title: 'Internal error' },
} as const;

export type ProblemSlug = keyof typeof PROBLEMS;

export type ProblemFieldError =
  { pointer: string; detail: string } | { parameter: string; detail: string };

export interface Problem {
  type: string;
  title: string;
  status: number;
  detail: string;
  errors?: ProblemFieldError[];
}

export const INTERNAL_DETAIL = 'Something went wrong on our side. Try again later.';

export function problem(slug: ProblemSlug, detail: string, errors?: ProblemFieldError[]): Problem {
  const { status, title } = PROBLEMS[slug];
  return {
    type: PROBLEM_TYPE_BASE + slug,
    title,
    status,
    detail,
    ...(errors ? { errors } : {}),
  };
}

/** Throw from a route handler; the error handler turns it into problem+json. */
export class ProblemError extends Error {
  readonly problem: Problem;

  constructor(slug: ProblemSlug, detail: string, errors?: ProblemFieldError[]) {
    super(detail);
    this.name = 'ProblemError';
    this.problem = problem(slug, detail, errors);
  }
}
