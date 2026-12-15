import type { Client } from 'openapi-fetch';
import { fetchClient } from '~/api/client';
import { toApiProblemError } from '~/api/problem';

// docs/contract/appeals.md. The API does not serve appeals yet, so these types are written from the
// contract; once it does, `npm run openapi:gen` generates them and this file shrinks to the call.
export type AppealStatus = 'pending' | 'accepted' | 'rejected';

export interface Appeal {
  id: number;
  submissionId: number;
  constraint: { code: string; text: string; deduction: number };
  reason: string;
  status: AppealStatus;
  createdAt: string;
  response: string | null;
  decidedAt: string | null;
}

export const REASON_MIN = 10;
export const REASON_MAX = 2000;

interface AppealPaths {
  '/v1/submissions/{submissionId}/appeals': {
    parameters: { query?: never; header?: never; path?: never; cookie?: never };
    post: {
      parameters: { path: { submissionId: string } };
      requestBody: {
        content: { 'application/json': { constraintCode: string; reason: string } };
      };
      responses: {
        201: { headers: Record<string, unknown>; content: { 'application/json': Appeal } };
      };
    };
  };
}

const appealsClient = fetchClient as unknown as Client<AppealPaths>;

export function validateReason(reason: string): string | null {
  const trimmed = reason.trim();
  if (trimmed.length < REASON_MIN)
    return `Explain why you did not break this constraint, in at least ${REASON_MIN} characters.`;
  if (reason.length > REASON_MAX) return `Keep it under ${REASON_MAX.toLocaleString()} characters.`;
  return null;
}

export async function createAppeal(
  submissionId: string,
  body: { constraintCode: string; reason: string },
): Promise<Appeal> {
  const { data, error, response } = await appealsClient.POST(
    '/v1/submissions/{submissionId}/appeals',
    { params: { path: { submissionId } }, body },
  );
  if (error !== undefined || !response.ok || !data) throw toApiProblemError(error, response.status);
  return data;
}
