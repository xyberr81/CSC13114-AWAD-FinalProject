import type { paths } from '~/api/schema';
import type { BadgeTone } from '~/components/ui/badge';

type LabAppealsResponse =
  paths['/v1/labs/{labId}/appeals']['get']['responses'][200]['content']['application/json'];

export type TaAppealItem = NonNullable<LabAppealsResponse['items']>[number];
export type AppealStatus = 'pending' | 'accepted' | 'rejected';
export type AppealStatusFilter = 'all' | AppealStatus;
export type AppealDecisionStatus = 'accepted' | 'rejected';

export const APPEAL_RESPONSE_MIN = 1;
export const APPEAL_RESPONSE_MAX = 2000;

export const APPEAL_STATUS_META: Record<AppealStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Pending', tone: 'warning' },
  accepted: { label: 'Accepted', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'danger' },
};

// Matches docs/contract/appeals.md §1: Unicode code points after trimming, so 😀 counts as 1.
export function appealResponseLength(response: string): number {
  return [...response.trim()].length;
}

export function validateAppealResponse(response: string): string | null {
  const length = appealResponseLength(response);
  if (length < APPEAL_RESPONSE_MIN) {
    return 'Enter a reason for your decision.';
  }
  if (length > APPEAL_RESPONSE_MAX) {
    return `Keep the response to at most ${APPEAL_RESPONSE_MAX.toLocaleString()} characters.`;
  }
  return null;
}

export function normalizeAppealStatus(raw?: string | null): AppealStatus {
  if (raw === 'pending' || raw === 'accepted' || raw === 'rejected') return raw;
  return 'pending';
}
