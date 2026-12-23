import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { fetchAllReviewQueue } from '~/routes/ta/_components/shared/queue-loader';
import { server } from '../setup';

function mockQueue(total: number) {
  let requests = 0;
  server.use(
    http.get('*/v1/labs/9/review-queue', ({ request }) => {
      requests += 1;
      const url = new URL(request.url);
      const page = Number(url.searchParams.get('page'));
      const pageSize = Number(url.searchParams.get('pageSize'));
      const count = Math.max(0, Math.min(pageSize, total - (page - 1) * pageSize));
      return HttpResponse.json({
        provisional: false,
        page,
        pageSize,
        total,
        pending: total,
        items: Array.from({ length: count }, (_, i) => ({
          submissionId: (page - 1) * pageSize + i + 1,
          constraint: { code: 'C1' },
          verdict: 'unsure',
          decision: null,
        })),
      });
    }),
  );
  return () => requests;
}

describe('fetchAllReviewQueue', () => {
  it('loads every item of a queue under the page cap', async () => {
    const requests = mockQueue(250);
    const data = await fetchAllReviewQueue('9');
    expect(data.items).toHaveLength(250);
    expect(data.truncated).toBe(false);
    expect(requests()).toBe(3);
  });

  it('reports truncation when the queue is longer than the page cap', async () => {
    mockQueue(5_001);
    const data = await fetchAllReviewQueue('9');
    expect(data.items).toHaveLength(5_000);
    expect(data.total).toBe(5_001);
    expect(data.truncated).toBe(true);
  });
});
