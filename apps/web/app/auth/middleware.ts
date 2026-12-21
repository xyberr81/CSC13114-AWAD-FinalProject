import { createContext, redirect, type MiddlewareFunction } from 'react-router';
import { fetchClient } from '~/api/client';
import {
  clearSession,
  readSession,
  writeSession,
  type SessionUser,
  type UserRole,
} from './session';

export const sessionContext = createContext<SessionUser>();

/**
 * React Router v8 client middleware: guarantees an authenticated caller on protected routes.
 * Re-validates the stored token against `GET /v1/me` once per navigation if needed.
 */
export const requireAuthMiddleware: MiddlewareFunction = async ({ context }, next) => {
  const stored = readSession();
  if (!stored) {
    throw redirect('/login');
  }

  const { data, response } = await fetchClient.GET('/v1/me');
  if (!response.ok || !data?.id || !data.email || !data.role) {
    clearSession();
    throw redirect('/login');
  }

  const user: SessionUser = {
    id: data.id,
    email: data.email,
    role: data.role,
  };
  writeSession({ ...stored, user });
  context.set(sessionContext, user);

  return next();
};

/** Redirect already-signed-in users away from `/login`. */
export const redirectIfAuthenticatedMiddleware: MiddlewareFunction = async (_args, next) => {
  if (readSession()) {
    throw redirect('/');
  }
  return next();
};

/** An admin has a class list of their own: `/` sends them there, after login and from the logo. */
export const adminHomeMiddleware: MiddlewareFunction = async ({ context, request }, next) => {
  if (context.get(sessionContext).role === 'admin' && new URL(request.url).pathname === '/') {
    throw redirect('/admin/classes');
  }
  return next();
};

/** Guard a role slice layout: assumes `requireAuthMiddleware` already ran on a parent layout. */
export function requireRole(allowed: readonly UserRole[]): MiddlewareFunction {
  return async ({ context }, next) => {
    const user = context.get(sessionContext);
    if (!allowed.includes(user.role)) {
      throw redirect('/');
    }
    return next();
  };
}
