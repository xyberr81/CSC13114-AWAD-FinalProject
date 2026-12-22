import { useQueryClient } from '@tanstack/react-query';
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MessageSquareText,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { EmptyState } from '~/components/ui/empty-state';
import { ProblemAlert } from '~/components/ui/problem-alert';
import { VERDICT_META, effectiveVerdict, formatDateTime, normalizeVerdict } from '../shared/domain';
import type { ReviewQueueItem } from '../shared/queue-loader';
import { AppealDecisionDialog } from './appeal-decision-dialog';
import {
  APPEAL_STATUS_META,
  normalizeAppealStatus,
  type AppealDecisionStatus,
  type AppealStatusFilter,
  type TaAppealItem,
} from './appeals';

const STATUS_OPTIONS: { value: AppealStatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Rejected' },
];

export interface LabAppealsPanelProps {
  isPublished: boolean;
  statusFilter: AppealStatusFilter;
  page: number;
  pageSize: number;
  items: TaAppealItem[];
  queueItems?: ReviewQueueItem[];
  total: number;
  pending: number;
  isPending: boolean;
  error: unknown;
  onStatusFilterChange: (value: AppealStatusFilter) => void;
  onPageChange: (page: number) => void;
}

function reviewKey(submissionId?: number, constraintCode?: string): string {
  return `${submissionId ?? ''}:${constraintCode ?? ''}`;
}

function OriginalJudgementBlock({ item }: { item: ReviewQueueItem }) {
  const effective = effectiveVerdict(item);
  const verdictMeta = VERDICT_META[effective.kind];
  const evidence = (item.decision ? item.decision.evidence : item.evidence) ?? [];
  const checkerKind = normalizeVerdict(item.verdict);
  const overridden = Boolean(item.decision && checkerKind !== effective.kind);
  const sourceLabel = item.source === 'hard_rule' ? 'hard rule' : item.source ? 'model' : null;

  return (
    <div className="space-y-1.5 rounded-[5px] border border-border bg-surface-muted/40 px-3.5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-foreground">
            {item.decision ? 'Original TA judgement' : 'Original checker verdict'}
          </span>
          <Badge tone={verdictMeta.tone}>{verdictMeta.label}</Badge>
          {overridden ? (
            <span className="text-muted">(overrode {VERDICT_META[checkerKind].label})</span>
          ) : sourceLabel ? (
            <span className="text-muted">({sourceLabel})</span>
          ) : null}
        </div>
        {item.decision ? (
          <span className="font-mono text-muted tabular-nums">
            {item.decision.by?.email ?? 'TA'} · {formatDateTime(item.decision.at)}
          </span>
        ) : null}
      </div>

      {evidence.length > 0 ? (
        <ul className="space-y-1 font-mono text-xs text-foreground">
          {evidence.map((entry, idx) => (
            <li key={`${entry.line ?? 'x'}-${idx}`} className="flex items-baseline gap-2">
              {typeof entry.line === 'number' ? (
                <span className="shrink-0 text-muted tabular-nums">L{entry.line}</span>
              ) : null}
              <code className="min-w-0 truncate text-foreground/90">{entry.text ?? '—'}</code>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted">No evidence lines recorded.</p>
      )}
    </div>
  );
}

export function LabAppealsPanel({
  isPublished,
  statusFilter,
  page,
  pageSize,
  items,
  queueItems = [],
  total,
  pending,
  isPending,
  error,
  onStatusFilterChange,
  onPageChange,
}: LabAppealsPanelProps) {
  const queryClient = useQueryClient();
  const [selectedAppeal, setSelectedAppeal] = useState<TaAppealItem | null>(null);
  const [selectedDecision, setSelectedDecision] = useState<AppealDecisionStatus | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [conflictError, setConflictError] = useState<ApiProblemError | null>(null);

  const reviewByKey = useMemo(() => {
    const map = new Map<string, ReviewQueueItem>();
    for (const item of queueItems) {
      if (item.submissionId !== undefined && item.constraint?.code) {
        map.set(reviewKey(item.submissionId, item.constraint.code), item);
      }
    }
    return map;
  }, [queueItems]);

  const selectedOriginalReview = selectedAppeal
    ? (reviewByKey.get(reviewKey(selectedAppeal.submissionId, selectedAppeal.constraint?.code)) ??
      null)
    : null;

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  function openDecisionDialog(appeal: TaAppealItem, decision: AppealDecisionStatus) {
    setConflictError(null);
    setSelectedAppeal(appeal);
    setSelectedDecision(decision);
    setDialogOpen(true);
  }

  function invalidateAppeals() {
    void queryClient.invalidateQueries({ queryKey: ['get', '/v1/labs/{labId}/appeals'] });
  }

  function handleStatusChange(next: AppealStatusFilter) {
    setConflictError(null);
    onStatusFilterChange(next);
  }

  function handlePageChange(nextPage: number) {
    setConflictError(null);
    onPageChange(nextPage);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl<AppealStatusFilter>
          aria-label="Appeal status"
          value={statusFilter}
          onValueChange={(value) => handleStatusChange(value ?? 'all')}
          className="inline-flex rounded-[5px] border border-border-strong p-0.5"
        >
          {STATUS_OPTIONS.map((option) => (
            <SegmentedControlItem
              key={option.value}
              value={option.value}
              className="h-7 cursor-pointer rounded-[4px] px-2.5 text-xs font-medium text-muted transition hover:text-foreground focus-visible:outline-2 focus-visible:outline-warning data-checked:bg-surface-muted data-checked:text-foreground"
            >
              {option.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>

        <span className="font-mono text-xs text-muted tabular-nums">
          {total} {total === 1 ? 'appeal' : 'appeals'} · {pending} pending
        </span>
      </div>

      {conflictError ? <ProblemAlert error={conflictError} /> : null}
      {error ? <ProblemAlert error={toApiProblemError(error)} /> : null}

      {isPending ? (
        <div className="space-y-3">
          {[0, 1, 2].map((key) => (
            <div
              key={key}
              className="h-32 animate-pulse rounded-[6px] border border-border bg-surface"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        statusFilter !== 'all' ? (
          <EmptyState
            icon={<Search className="size-7" aria-hidden="true" />}
            title="No matching appeals"
            description="Change the status filter to view other appeals for this lab."
          />
        ) : !isPublished ? (
          <EmptyState
            icon={<MessageSquareText className="size-7" aria-hidden="true" />}
            title="No appeals yet"
            description="Students can submit appeals for 7 days after marks are published."
          />
        ) : (
          <EmptyState
            icon={<CheckCircle2 className="size-7" aria-hidden="true" />}
            title="No appeals submitted"
            description="No students have appealed a deduction on this lab yet."
          />
        )
      ) : (
        <>
          <div className="space-y-3">
            {items.map((appeal) => {
              const status = normalizeAppealStatus(appeal.status);
              const meta = APPEAL_STATUS_META[status];
              const originalReview = reviewByKey.get(
                reviewKey(appeal.submissionId, appeal.constraint?.code),
              );
              const submissionHref =
                appeal.submissionId !== undefined
                  ? `/ta/submissions/${appeal.submissionId}${
                      appeal.constraint?.code
                        ? `?constraint=${encodeURIComponent(appeal.constraint.code)}`
                        : ''
                    }`
                  : null;
              return (
                <article
                  key={appeal.id}
                  aria-label={`Appeal #${appeal.id} by ${appeal.student?.email ?? 'student'}`}
                  className="space-y-3 rounded-[6px] border border-border bg-surface p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="font-mono text-sm font-medium text-foreground break-all">
                          {appeal.student?.email ?? '—'}
                        </span>
                        {submissionHref ? (
                          <Link
                            to={submissionHref}
                            className="inline-flex items-center gap-1 font-mono text-xs font-medium text-muted underline-offset-4 transition hover:text-foreground hover:underline"
                          >
                            Submission #{appeal.submissionId}
                            <ArrowRight className="size-3" aria-hidden="true" />
                          </Link>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-baseline gap-2 text-xs">
                        <code className="font-mono font-semibold text-foreground">
                          {appeal.constraint?.code ?? '—'}
                        </code>
                        {typeof appeal.constraint?.deduction === 'number' ? (
                          <span className="font-mono text-danger">
                            -{appeal.constraint.deduction}
                          </span>
                        ) : null}
                        {appeal.constraint?.text ? (
                          <span className="text-muted">{appeal.constraint.text}</span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                      <span className="font-mono text-xs text-muted tabular-nums">
                        {formatDateTime(appeal.createdAt)}
                      </span>
                    </div>
                  </div>

                  {originalReview ? <OriginalJudgementBlock item={originalReview} /> : null}

                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted">Student reason</p>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                      {appeal.reason}
                    </p>
                  </div>

                  {status === 'pending' ? (
                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        className="min-h-9"
                        onClick={() => openDecisionDialog(appeal, 'rejected')}
                      >
                        Reject
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        className="min-h-9"
                        onClick={() => openDecisionDialog(appeal, 'accepted')}
                      >
                        Accept
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-1 rounded-[5px] border border-border bg-surface-muted/60 px-3.5 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                        <span className="font-medium text-foreground">TA response</span>
                        <span className="font-mono tabular-nums">
                          {appeal.decidedBy?.email ?? '—'} ·{' '}
                          {formatDateTime(appeal.decidedAt ?? undefined)}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                        {appeal.response ?? '—'}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {total > pageSize ? (
            <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted">
              <span className="font-mono tabular-nums">
                Page {page} of {totalPages} ({total} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => handlePageChange(Math.max(1, page - 1))}
                >
                  <ChevronLeft className="size-3.5" aria-hidden="true" />
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => handlePageChange(Math.min(totalPages, page + 1))}
                >
                  Next
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      <AppealDecisionDialog
        appeal={selectedAppeal}
        originalReview={selectedOriginalReview}
        decision={selectedDecision}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onDecided={invalidateAppeals}
        onConflict={(problem) => {
          setConflictError(problem);
          invalidateAppeals();
        }}
      />
    </div>
  );
}
