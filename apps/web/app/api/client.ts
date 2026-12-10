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
    return response;
  },
};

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
