import { useQuery } from '@tanstack/react-query';
import { fetchClient } from '~/api/client';
import type { paths } from '~/api/schema';

export type ReviewQueueResponse =
  paths['/v1/labs/{labId}/review-queue']['get']['responses'][200]['content']['application/json'];
export type ReviewQueueItem = NonNullable<ReviewQueueResponse['items']>[number];

export interface AllReviewQueueData {
  provisional: boolean;
  pending: number;
  total: number;
  items: ReviewQueueItem[];
  /** The queue has more items than the client loads (`MAX_PAGES` × `PAGE_SIZE`). */
  truncated: boolean;
}

export function reviewQueueAllQueryKey(labId: string) {
  return ['ta', 'review-queue-all', labId] as const;
}

const PAGE_SIZE = 100;
const MAX_PAGES = 50;

export async function fetchAllReviewQueue(labId: string): Promise<AllReviewQueueData> {
  const items: ReviewQueueItem[] = [];
  let provisional = false;
  let pending = 0;
  let total = 0;
  let complete = false;

  for (let page = 1; page <= MAX_PAGES; page++) {
    const { data, error } = await fetchClient.GET('/v1/labs/{labId}/review-queue', {
      params: {
        path: { labId },
        query: { page: String(page), pageSize: String(PAGE_SIZE) },
      },
    });
    if (error) {
      throw error;
    }
    const pageItems = data?.items ?? [];
    if (page === 1) {
      provisional = Boolean(data?.provisional);
      pending = data?.pending ?? 0;
      total = data?.total ?? pageItems.length;
    }
    items.push(...pageItems);
    if (pageItems.length < PAGE_SIZE || items.length >= total) {
      complete = true;
      break;
    }
  }

  return { provisional, pending, total, items, truncated: !complete };
}

export function useAllReviewQueue(labId: string, enabled: boolean = Boolean(labId)) {
  return useQuery({
    queryKey: reviewQueueAllQueryKey(labId),
    queryFn: () => fetchAllReviewQueue(labId),
    enabled: Boolean(labId) && enabled,
  });
}
