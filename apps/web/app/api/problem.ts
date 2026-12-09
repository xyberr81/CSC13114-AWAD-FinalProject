export interface ProblemFieldError {
  pointer?: string;
  parameter?: string;
  detail: string;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  errors?: ProblemFieldError[];
}

export class ApiProblemError extends Error {
  readonly problem: ProblemDetails;

  constructor(problem: ProblemDetails) {
    super(problem.detail || problem.title);
    this.name = 'ApiProblemError';
    this.problem = problem;
  }

  /** Extract the problem slug after `.../problems/`, e.g. `invalid-credentials`. */
  get slug(): string {
    const idx = this.problem.type.lastIndexOf('/');
    return idx >= 0 ? this.problem.type.slice(idx + 1) : this.problem.type;
  }

  /** Map RFC 9457 `errors` pointers (e.g. `/email`) to plain field names (`email`). */
  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const item of this.problem.errors ?? []) {
      const key = item.pointer ? item.pointer.replace(/^\//, '') : (item.parameter ?? '');
      if (key && !(key in out)) {
        out[key] = item.detail;
      }
    }
    return out;
  }
}

export function isProblemDetails(value: unknown): value is ProblemDetails {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.type === 'string' &&
    typeof v.title === 'string' &&
    typeof v.status === 'number' &&
    typeof v.detail === 'string'
  );
}

export function toApiProblemError(error: unknown, fallbackStatus = 500): ApiProblemError {
  if (error instanceof ApiProblemError) return error;
  if (isProblemDetails(error)) return new ApiProblemError(error);
  return new ApiProblemError({
    type: 'about:blank',
    title: 'Request failed',
    status: fallbackStatus,
    detail: error instanceof Error ? error.message : 'Unexpected network or server error.',
  });
}
