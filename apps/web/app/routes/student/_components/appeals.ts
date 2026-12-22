import { fetchClient } from '~/api/client';
import { toApiProblemError } from '~/api/problem';
import type { paths } from '~/api/schema';

// docs/contract/appeals.md §1 and §2.1
type AppealPost = paths['/v1/submissions/{submissionId}/appeals']['post'];
export type Appeal = AppealPost['responses'][201]['content']['application/json'];
type NewAppeal = AppealPost['requestBody']['content']['application/json'];

export const REASON_MIN = 10;
export const REASON_MAX = 2000;

// As the server counts it (§1): code points after trimming, so an emoji such as 😀 is 1.
export function reasonLength(reason: string): number {
  return [...reason.trim()].length;
}

export function validateReason(reason: string): string | null {
  const length = reasonLength(reason);
  if (length < REASON_MIN)
    return `Explain why you did not break this constraint, in at least ${REASON_MIN} characters.`;
  if (length > REASON_MAX) return `Keep it to at most ${REASON_MAX.toLocaleString()} characters.`;
  return null;
}

export async function createAppeal(submissionId: string, body: NewAppeal): Promise<Appeal> {
  const { data, error, response } = await fetchClient.POST(
    '/v1/submissions/{submissionId}/appeals',
    { params: { path: { submissionId } }, body },
  );
  if (error !== undefined || !response.ok || !data) throw toApiProblemError(error, response.status);
  return data;
}
