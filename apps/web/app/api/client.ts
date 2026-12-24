import createFetchClient, { type Middleware } from 'openapi-fetch';
import createQueryClient from 'openapi-react-query';
import { clearSession, getAccessToken } from '~/auth/session';
import type { paths } from './schema';

const authMiddleware: Middleware = {
  onRequest({ request }) {
    const token = getAccessToken();
    if (token) {
      request.headers.set('Authorization', `Bearer ${token}`);
    }
    return request;
  },
  onResponse({ response }) {
    if (response.status === 401 && typeof window !== 'undefined') {
      const url = new URL(response.url || window.location.href);
      if (!url.pathname.endsWith('/v1/auth/login')) {
        clearSession();
      }
    }
    return withProblemBody(response);
  },
};

/**
 * A failure without a JSON body, such as the 502 of a proxy whose API is down, reaches
 * openapi-fetch as an `error` that is empty, and openapi-react-query then resolves with no data
 * instead of throwing. Give it a problem body, so that it throws and pages show it as any problem.
 */
function withProblemBody(response: Response): Response {
  if (response.ok || response.headers.get('content-type')?.includes('json')) return response;
  const detail =
    response.status >= 500
      ? 'The server did not answer. Try again in a moment.'
      : `The server answered ${response.status} without saying why.`;
  return new Response(
    JSON.stringify({
      type: 'about:blank',
      title: response.statusText || 'Request failed',
      status: response.status,
      detail,
    }),
    {
      status: response.status,
      statusText: response.statusText,
      headers: { 'content-type': 'application/problem+json' },
    },
  );
}

function resolveBaseUrl(): string {
  if (
    typeof window !== 'undefined' &&
    window.location.origin &&
    window.location.origin !== 'null'
  ) {
    return window.location.origin;
  }
  return 'http://localhost:5173';
}

export const fetchClient = createFetchClient<paths>({
  baseUrl: resolveBaseUrl(),
  fetch: (request) => globalThis.fetch(request),
});

fetchClient.use(authMiddleware);

/** Typed TanStack Query hooks backed by Fastify's OpenAPI spec (`npm run openapi:gen`). */
export const $api = createQueryClient(fetchClient);
