import { CheckCircle2, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { toApiProblemError } from '~/api/problem';
import { Button } from '~/components/ui/button';
import { EmptyState } from '~/components/ui/empty-state';
import { ProblemAlert } from '~/components/ui/problem-alert';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '~/components/ui/table';
import {
  UNSURE_REASON_LABEL,
  effectiveVerdict,
  formatDateTime,
  formatLineRanges,
  formatRelativeTime,
  normalizeVerdict,
} from '../shared/domain';
import type { ReviewQueueItem } from '../shared/queue-loader';
import { VerdictBadge } from '../shared/verdict-badge';

function itemKey(item: ReviewQueueItem): string {
  return `${item.submissionId}-${item.constraint?.code}`;
}

function queueReason(item: ReviewQueueItem): string {
  const kind = normalizeVerdict(item.verdict);
  if (kind === 'violation') return 'Violation';
  if (kind === 'pass') return 'Sampled pass';
  const reason = item.unsureReason
    ? (UNSURE_REASON_LABEL[item.unsureReason] ?? item.unsureReason)
    : null;
  return reason ? `Unsure · ${reason}` : 'Unsure';
}

function evidencePreview(item: ReviewQueueItem): string {
  // A decision with no lines (e.g. overruled to pass) still points at what the checker flagged.
  const decided = effectiveVerdict(item).lines;
  const lines = decided.length > 0 ? decided : effectiveVerdict({ ...item, decision: null }).lines;
  const ranges = formatLineRanges(lines);
  if (!ranges) return '';
  return ranges
    .split(', ')
    .map((part) => `L${part}`)
    .join(', ');
}

function QueueRow({
  item,
  onClick,
}: {
  item: ReviewQueueItem;
  onClick: (event: MouseEvent<HTMLTableRowElement>) => void;
}) {
  const overridden =
    item.decision && normalizeVerdict(item.decision.verdict) !== normalizeVerdict(item.verdict);
  const evidence = evidencePreview(item);
  return (
    <TableRow
      data-overridden={overridden ? '' : undefined}
      onClick={onClick}
      className={[
        'cursor-pointer max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-2 max-md:p-3.5',
        overridden ? 'bg-warning-surface/40 max-md:border-l-[3px] max-md:border-l-warning' : '',
      ].join(' ')}
    >
      <TableCell
        className={[
          'max-md:order-1 max-md:p-0',
          overridden ? 'md:border-l-[3px] md:border-l-warning' : '',
        ].join(' ')}
      >
        <Link
          to={`/ta/submissions/${item.submissionId}`}
          className="font-mono font-medium text-foreground underline-offset-4 hover:underline"
        >
          #{item.submissionId}
        </Link>
        <p className="mt-0.5 font-mono text-xs text-muted">{formatDateTime(item.submittedAt)}</p>
      </TableCell>
      <TableCell className="font-mono text-muted max-md:order-3 max-md:col-span-2 max-md:p-0 max-md:break-all">
        {item.student?.email ?? '—'}
      </TableCell>
      <TableCell className="max-md:order-4 max-md:p-0">
        <div className="flex items-center gap-2">
          <code className="font-mono font-semibold text-foreground">{item.constraint?.code}</code>
          {typeof item.constraint?.deduction === 'number' ? (
            <span className="font-mono text-xs text-muted">-{item.constraint.deduction}</span>
          ) : null}
        </div>
      </TableCell>
      <TableCell className="max-md:order-2 max-md:p-0">
        <div className="flex items-center gap-1.5 max-md:justify-end">
          <VerdictBadge verdict={item.verdict} />
          {item.decision ? (
            <>
              <span className="text-xs text-muted" aria-label="decided as">
                →
              </span>
              <VerdictBadge verdict={item.decision.verdict} />
            </>
          ) : null}
        </div>
      </TableCell>
      <TableCell className="text-muted max-md:order-6 max-md:p-0">{queueReason(item)}</TableCell>
      <TableCell className="font-mono text-muted max-md:order-5 max-md:p-0 max-md:text-right">
        {evidence || '—'}
      </TableCell>
      <TableCell className="max-md:order-7 max-md:p-0 max-md:text-right">
        {item.decision ? (
          <div className="font-mono text-xs">
            <p className="text-foreground">{item.decision.by?.email ?? '—'}</p>
            <p className="text-muted">{formatRelativeTime(item.decision.at)}</p>
          </div>
        ) : (
          <span className="font-mono text-xs text-muted">Pending</span>
        )}
      </TableCell>
    </TableRow>
  );
}

function QueuePagination({
  page,
  totalPages,
  listTotal,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  listTotal: number;
  onPageChange: (page: number) => void;
}) {
  return (
    <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted">
      <span className="font-mono tabular-nums">
        Page {page} of {totalPages} ({listTotal} total)
      </span>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          <ChevronLeft className="size-3.5" aria-hidden="true" />
          Previous
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
        >
          Next
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export interface LabQueueTableProps {
  items: ReviewQueueItem[];
  isPending: boolean;
  error: unknown;
  isFiltered: boolean;
  page: number;
  pageSize: number;
  totalPages: number;
  listTotal: number;
  onPageChange: (page: number) => void;
}

export function LabQueueTable({
  items,
  isPending,
  error,
  isFiltered,
  page,
  pageSize,
  totalPages,
  listTotal,
  onPageChange,
}: LabQueueTableProps) {
  const navigate = useNavigate();

  function handleRowClick(event: MouseEvent<HTMLTableRowElement>, submissionId?: number) {
    if (submissionId === undefined) return;
    if ((event.target as HTMLElement).closest('a, button')) return;
    void navigate(`/ta/submissions/${submissionId}`);
  }

  return (
    <>
      {error ? <ProblemAlert error={toApiProblemError(error)} /> : null}

      {isPending ? (
        <div className="space-y-2">
          {[0, 1, 2].map((key) => (
            <div
              key={key}
              className="h-12 animate-pulse rounded-[6px] border border-border bg-surface"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        isFiltered ? (
          <EmptyState
            icon={<Search className="size-7" aria-hidden="true" />}
            title="No matching verdicts"
            description="Change the filters or search to see more of the queue."
          />
        ) : (
          <EmptyState
            icon={<CheckCircle2 className="size-7" aria-hidden="true" />}
            title="Review queue is empty"
            description="No verdicts are waiting in the review queue for this lab."
          />
        )
      ) : (
        <>
          <Table className="max-md:block">
            <TableHead className="max-md:hidden">
              <TableRow className="hover:bg-transparent">
                <TableHeaderCell>Submission</TableHeaderCell>
                <TableHeaderCell>Student</TableHeaderCell>
                <TableHeaderCell>Constraint</TableHeaderCell>
                <TableHeaderCell>Verdict</TableHeaderCell>
                <TableHeaderCell>Reason</TableHeaderCell>
                <TableHeaderCell>Evidence</TableHeaderCell>
                <TableHeaderCell>Decided by</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody className="text-[13px] max-md:block">
              {items.map((item) => (
                <QueueRow
                  key={itemKey(item)}
                  item={item}
                  onClick={(e) => handleRowClick(e, item.submissionId)}
                />
              ))}
            </TableBody>
          </Table>

          {listTotal > pageSize ? (
            <QueuePagination
              page={page}
              totalPages={totalPages}
              listTotal={listTotal}
              onPageChange={onPageChange}
            />
          ) : null}
        </>
      )}
    </>
  );
}
