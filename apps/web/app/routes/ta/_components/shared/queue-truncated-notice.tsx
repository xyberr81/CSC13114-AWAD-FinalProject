import { TriangleAlert } from 'lucide-react';
import type { AllReviewQueueData } from './queue-loader';

/** Says so when the client loaded only part of the review queue. */
export function QueueTruncatedNotice({ queue }: { queue: AllReviewQueueData | undefined }) {
  if (!queue?.truncated) return null;
  const loaded = queue.items.length.toLocaleString('en-US');
  const total = queue.total.toLocaleString('en-US');
  return (
    <div
      role="status"
      className="flex items-center gap-2.5 rounded-[5px] border border-warning/30 border-l-2 border-l-warning bg-warning-surface px-3.5 py-2.5 text-xs font-medium text-warning"
    >
      <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
      Only the first {loaded} of {total} queue items are loaded. Navigation, filters and Next
      undecided skip the rest; the counts come from the server.
    </div>
  );
}
