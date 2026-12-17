import { Progress, ProgressIndicator, ProgressTrack } from '@ui-sdk/react/progress';
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
} from 'lucide-react';
import { useEffect, useState, type FormEvent, type MouseEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError } from '~/api/problem';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { EmptyState } from '~/components/ui/empty-state';
import { Input } from '~/components/ui/field';
import { ProblemAlert } from '~/components/ui/problem-alert';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '~/components/ui/table';
import { Tabs, TabsList, TabsPanel, TabsTab } from '~/components/ui/tabs';
import {
  UNSURE_REASON_LABEL,
  derivePublishGate,
  effectiveVerdict,
  formatDateTime,
  formatDeadlineRelative,
  formatLineRanges,
  formatRelativeTime,
  normalizeVerdict,
} from './_components/domain';
import { MarkdownPreview } from './_components/markdown-preview';
import { PublishDialog } from './_components/publish-dialog';
import { useAllReviewQueue, type ReviewQueueItem } from './_components/queue-loader';
import { VerdictBadge } from './_components/verdict-badge';

const PAGE_SIZE = 20;

type TabKey = 'queue' | 'details';
type StatusFilter = 'all' | 'pending' | 'decided';
type VerdictFilter = 'all' | 'violation' | 'unsure' | 'pass';

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'decided', label: 'Decided' },
];

const VERDICT_OPTIONS: { value: VerdictFilter; label: string }[] = [
  { value: 'all', label: 'All verdicts' },
  { value: 'violation', label: 'Violation' },
  { value: 'unsure', label: 'Unsure' },
  { value: 'pass', label: 'Sampled pass' },
];

function pickEnum<T extends string>(raw: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.find((value) => value === raw) ?? fallback;
}

function parsePage(raw: string | null): number {
  const n = raw && /^\d+$/.test(raw) ? Number(raw) : 1;
  return n >= 1 ? n : 1;
}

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

function matchesQuery(item: ReviewQueueItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const idQuery = /^#?(\d+)$/.exec(q);
  if (idQuery) return String(item.submissionId ?? '').includes(idQuery[1]!);
  return (item.student?.email ?? '').toLowerCase().includes(q);
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <Select<string> value={value} items={options} onValueChange={(next) => onChange(next ?? 'all')}>
      <SelectTrigger
        aria-label={label}
        className="inline-flex h-8 w-full cursor-pointer items-center justify-between gap-1.5 sm:w-auto sm:justify-start rounded-[5px] border border-border-strong bg-background px-2.5 text-xs font-medium text-foreground transition hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-warning"
      >
        <SelectValue />
        <ChevronDown className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
      </SelectTrigger>
      <SelectContent className="z-50 min-w-(--anchor-width) rounded-[6px] border border-border bg-surface p-1 text-xs shadow-lg">
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            className="cursor-pointer rounded-[4px] px-2 py-1.5 text-foreground data-highlighted:bg-surface-muted data-selected:font-semibold"
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

interface ConstraintSummary {
  code: string;
  deduction?: number;
  violations: number;
  pending: number;
}

function summarizeConstraints(
  constraints: { code?: string; deduction?: number }[],
  items: ReviewQueueItem[],
): ConstraintSummary[] {
  const byCode = new Map<string, ConstraintSummary>();
  for (const c of constraints) {
    if (c.code)
      byCode.set(c.code, { code: c.code, deduction: c.deduction, violations: 0, pending: 0 });
  }
  for (const item of items) {
    const code = item.constraint?.code;
    if (!code) continue;
    const entry = byCode.get(code) ?? {
      code,
      deduction: item.constraint?.deduction,
      violations: 0,
      pending: 0,
    };
    if (effectiveVerdict(item).kind === 'violation') entry.violations += 1;
    if (!item.decision) entry.pending += 1;
    byCode.set(code, entry);
  }
  return [...byCode.values()];
}

export default function TaLabPage() {
  const { labId = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [lookupError, setLookupError] = useState<string | null>(null);

  const tab = pickEnum<TabKey>(searchParams.get('tab'), ['queue', 'details'], 'queue');
  const status = pickEnum<StatusFilter>(
    searchParams.get('status'),
    ['all', 'pending', 'decided'],
    'all',
  );
  const verdictFilter = pickEnum<VerdictFilter>(
    searchParams.get('verdict'),
    ['all', 'violation', 'unsure', 'pass'],
    'all',
  );
  const constraintFilter = searchParams.get('constraint') || 'all';
  const query = searchParams.get('q') ?? '';
  const [searchInput, setSearchInput] = useState(query);
  const [prevQuery, setPrevQuery] = useState(query);
  const [committedQuery, setCommittedQuery] = useState<string | null>(null);
  if (query !== prevQuery) {
    setPrevQuery(query);
    if (query !== committedQuery) {
      setSearchInput(query);
    }
  }
  const page = parsePage(searchParams.get('page'));
  const isFiltered =
    status !== 'all' ||
    verdictFilter !== 'all' ||
    constraintFilter !== 'all' ||
    query.trim() !== '';

  function updateParams(updates: Record<string, string | null>, resetPage = true) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(updates)) {
          if (value === null || value === '' || value === 'all') next.delete(key);
          else next.set(key, value);
        }
        if (resetPage) next.delete('page');
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  }

  useEffect(() => {
    if (searchInput === query) return;
    const pendingValue = searchInput;
    const timer = setTimeout(() => {
      setCommittedQuery(pendingValue);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (pendingValue === '') next.delete('q');
          else next.set('q', pendingValue);
          next.delete('page');
          return next;
        },
        { replace: true, preventScrollReset: true },
      );
    }, 200);
    return () => clearTimeout(timer);
  }, [searchInput, query, setSearchParams]);

  function setPage(nextPage: number) {
    updateParams({ page: nextPage > 1 ? String(nextPage) : null }, false);
  }

  const labQuery = $api.useQuery(
    'get',
    '/v1/labs/{labId}',
    { params: { path: { labId } } },
    { enabled: Boolean(labId) },
  );

  const allQueueQuery = useAllReviewQueue(labId);

  // Unfiltered: page through the server so `total` and page counts stay authoritative.
  const pageQuery = $api.useQuery(
    'get',
    '/v1/labs/{labId}/review-queue',
    {
      params: {
        path: { labId },
        query: { page: String(page), pageSize: String(PAGE_SIZE) },
      },
    },
    { enabled: Boolean(labId) && !isFiltered },
  );

  const lab = labQuery.data;
  const allQueue = allQueueQuery.data;
  const queueSummary = allQueue ?? pageQuery.data;
  const publishGate = derivePublishGate(lab, queueSummary);

  const total = queueSummary?.total ?? 0;
  const pending = queueSummary?.pending ?? 0;
  const decided = Math.max(0, total - pending);
  const progressPct = total > 0 ? Math.round((decided / total) * 100) : 0;

  const allItems = allQueue?.items ?? [];
  const firstPending = allItems.find((item) => !item.decision);
  const constraintSummaries = summarizeConstraints(lab?.constraints ?? [], allItems);
  const deductionsApplied = allItems.filter(
    (item) => effectiveVerdict(item).kind === 'violation',
  ).length;
  const reviewedSubmissions = new Set(allItems.map((item) => item.submissionId)).size;

  const filteredItems = allItems.filter(
    (item) =>
      (status === 'all' || (status === 'pending' ? !item.decision : Boolean(item.decision))) &&
      (verdictFilter === 'all' || normalizeVerdict(item.verdict) === verdictFilter) &&
      (constraintFilter === 'all' || item.constraint?.code === constraintFilter) &&
      matchesQuery(item, query),
  );

  const listTotal = isFiltered ? filteredItems.length : (pageQuery.data?.total ?? total);
  const pageSize = isFiltered ? PAGE_SIZE : (pageQuery.data?.pageSize ?? PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(listTotal / pageSize));
  const items = isFiltered
    ? filteredItems.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
    : (pageQuery.data?.items ?? []);
  const listQuery = isFiltered ? allQueueQuery : pageQuery;
  const listError = isFiltered ? allQueueQuery.error : pageQuery.error;

  async function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = searchInput.trim();
    const idMatch = /^#?(\d+)$/.exec(trimmed);
    if (idMatch && Number(idMatch[1]) >= 1) {
      setLookupError(null);
      await navigate(`/ta/submissions/${idMatch[1]}`);
      return;
    }
    if (trimmed.startsWith('#') || !trimmed) {
      setLookupError('Enter a numeric submission ID to open it.');
      return;
    }
    if (searchInput !== query) {
      updateParams({ q: searchInput });
    }
  }

  function handleRowClick(event: MouseEvent<HTMLTableRowElement>, submissionId?: number) {
    if (submissionId === undefined) return;
    if ((event.target as HTMLElement).closest('a, button')) return;
    void navigate(`/ta/submissions/${submissionId}`);
  }

  const constraintOptions = [
    { value: 'all', label: 'All constraints' },
    ...constraintSummaries.map((c) => ({ value: c.code, label: c.code })),
  ];

  return (
    <div className="space-y-6">
      <Link
        to={lab?.classId ? `/ta/classes/${lab.classId}` : '/'}
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        {lab?.classId ? `Class #${lab.classId}` : 'Classes'}
      </Link>

      {labQuery.isError ? <ProblemAlert error={toApiProblemError(labQuery.error)} /> : null}

      <div className="flex flex-col gap-4 border-b border-border pb-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-[22px] font-semibold tracking-tight text-foreground sm:text-2xl">
            {lab?.title ?? `Lab #${labId}`}
          </h1>
          <p className="text-sm text-muted">
            {lab
              ? `${lab.constraints?.length ?? 0} ${
                  (lab.constraints?.length ?? 0) === 1 ? 'constraint' : 'constraints'
                }`
              : 'Loading lab details…'}
          </p>
        </div>
        {lab ? (
          <div
            className={[
              'flex w-full flex-wrap items-center gap-2 sm:w-auto',
              '[&>a]:min-h-10 [&>a]:flex-1 [&>a]:whitespace-nowrap sm:[&>a]:min-h-9 sm:[&>a]:flex-none',
              '[&>button]:min-h-10 [&>button]:flex-1 [&>button]:whitespace-nowrap sm:[&>button]:min-h-9 sm:[&>button]:flex-none',
              publishGate.status === 'open' || publishGate.status === 'pending'
                ? '[&>button]:opacity-70'
                : '',
            ].join(' ')}
          >
            <PublishDialog
              labId={labId}
              labTitle={lab.title ?? `Lab #${labId}`}
              gate={publishGate}
              reviewedSubmissions={allQueue ? reviewedSubmissions : undefined}
              deductionsApplied={allQueue ? deductionsApplied : undefined}
            />
            {publishGate.status === 'pending' && firstPending?.submissionId !== undefined ? (
              <Link
                to={`/ta/submissions/${firstPending.submissionId}`}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-[5px] bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning"
              >
                Review next pending
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>

      {lab && queueSummary ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-[6px] border border-border bg-surface px-4 py-3">
            <Progress value={progressPct} aria-label="Decisions made" className="min-w-32 flex-1">
              <ProgressTrack className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                <ProgressIndicator className="h-full bg-success transition-[width]" />
              </ProgressTrack>
            </Progress>
            <p className="font-mono text-xs text-foreground tabular-nums">
              {decided} of {total} decided · {pending} pending
              {queueSummary.provisional ? <span className="text-muted"> · provisional</span> : null}
            </p>
            <p className="font-mono text-xs text-muted tabular-nums">
              {formatDeadlineRelative(lab.deadline)} · {formatDateTime(lab.deadline)}
            </p>
          </div>

          {constraintSummaries.length > 0 ? (
            <ul aria-label="Per-constraint summary" className="flex flex-wrap gap-x-5 gap-y-1.5">
              {constraintSummaries.map((c) => {
                const active = constraintFilter === c.code;
                return (
                  <li key={c.code}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        updateParams({ tab: null, constraint: active ? null : c.code })
                      }
                      className={[
                        'inline-flex cursor-pointer items-baseline gap-2 border-b py-0.5 font-mono text-xs tabular-nums transition focus-visible:outline-2 focus-visible:outline-warning',
                        active
                          ? 'border-foreground text-foreground'
                          : 'border-transparent text-muted hover:text-foreground',
                      ].join(' ')}
                    >
                      <span className="font-semibold text-foreground">{c.code}</span>
                      {typeof c.deduction === 'number' ? (
                        <span className="text-danger">-{c.deduction}</span>
                      ) : null}
                      <span>
                        {c.violations} {c.violations === 1 ? 'violation' : 'violations'} ·{' '}
                        {c.pending} pending
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      ) : null}

      <Tabs
        value={tab}
        onValueChange={(value: unknown) =>
          updateParams({ tab: value === 'details' ? 'details' : null }, false)
        }
      >
        <TabsList aria-label="Lab sections">
          <TabsTab value="queue">
            Review queue{' '}
            <span className="ml-1 font-mono text-xs text-muted tabular-nums">{total}</span>
          </TabsTab>
          <TabsTab value="details">Lab details</TabsTab>
        </TabsList>

        <TabsPanel value="queue" className="space-y-4">
          <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
            <SegmentedControl<StatusFilter>
              aria-label="Decision status"
              value={status}
              onValueChange={(value) => updateParams({ status: value ?? null })}
              className="col-span-2 flex rounded-[5px] border border-border-strong p-0.5 sm:inline-flex"
            >
              {STATUS_OPTIONS.map((option) => (
                <SegmentedControlItem
                  key={option.value}
                  value={option.value}
                  className="h-7 flex-1 cursor-pointer rounded-[4px] px-2.5 text-xs font-medium text-muted transition hover:text-foreground focus-visible:outline-2 focus-visible:outline-warning data-checked:bg-surface-muted data-checked:text-foreground"
                >
                  {option.label}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
            <FilterSelect
              label="Checker verdict"
              value={verdictFilter}
              options={VERDICT_OPTIONS}
              onChange={(value) => updateParams({ verdict: value })}
            />
            <FilterSelect
              label="Constraint"
              value={constraintFilter}
              options={constraintOptions}
              onChange={(value) => updateParams({ constraint: value })}
            />
            <span className="col-span-2 font-mono text-xs text-muted tabular-nums sm:col-span-1">
              Showing {isFiltered ? filteredItems.length : total} of {total}
            </span>

            <form
              onSubmit={(e) => void handleSearchSubmit(e)}
              className="relative col-span-2 flex items-center sm:ml-auto"
              noValidate
            >
              <Search
                className="pointer-events-none absolute left-2.5 size-3.5 text-muted"
                aria-hidden="true"
              />
              <Input
                id="queue-search"
                aria-label="Open submission by ID"
                aria-describedby="queue-search-hint"
                placeholder="Search email or #ID…"
                value={searchInput}
                onValueChange={(value) => {
                  setSearchInput(value);
                  setLookupError(null);
                }}
                className="h-8 min-w-0 flex-1 pl-8 font-mono text-xs sm:w-56 sm:flex-none"
              />
              <span id="queue-search-hint" className="sr-only">
                Filters the queue by student email or submission ID. Press Enter on an ID to open
                that submission.
              </span>
            </form>
          </div>

          {lookupError ? (
            <p className="text-right text-xs font-medium text-danger">{lookupError}</p>
          ) : null}

          {listError ? <ProblemAlert error={toApiProblemError(listError)} /> : null}

          {listQuery.isPending ? (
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
                  {items.map((item) => {
                    const overridden =
                      item.decision &&
                      normalizeVerdict(item.decision.verdict) !== normalizeVerdict(item.verdict);
                    const evidence = evidencePreview(item);
                    return (
                      <TableRow
                        key={itemKey(item)}
                        data-overridden={overridden ? '' : undefined}
                        onClick={(e) => handleRowClick(e, item.submissionId)}
                        className={[
                          'cursor-pointer max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-2 max-md:p-3.5',
                          overridden
                            ? 'bg-warning-surface/40 max-md:border-l-[3px] max-md:border-l-warning'
                            : '',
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
                          <p className="mt-0.5 font-mono text-xs text-muted">
                            {formatDateTime(item.submittedAt)}
                          </p>
                        </TableCell>
                        <TableCell className="font-mono text-muted max-md:order-3 max-md:col-span-2 max-md:p-0 max-md:break-all">
                          {item.student?.email ?? '—'}
                        </TableCell>
                        <TableCell className="max-md:order-4 max-md:p-0">
                          <div className="flex items-center gap-2">
                            <code className="font-mono font-semibold text-foreground">
                              {item.constraint?.code}
                            </code>
                            {typeof item.constraint?.deduction === 'number' ? (
                              <span className="font-mono text-xs text-muted">
                                -{item.constraint.deduction}
                              </span>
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
                        <TableCell className="text-muted max-md:order-6 max-md:p-0">
                          {queueReason(item)}
                        </TableCell>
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
                  })}
                </TableBody>
              </Table>

              {listTotal > pageSize ? (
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
                      onClick={() => setPage(Math.max(1, page - 1))}
                    >
                      <ChevronLeft className="size-3.5" aria-hidden="true" />
                      Previous
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={page >= totalPages}
                      onClick={() => setPage(Math.min(totalPages, page + 1))}
                    >
                      Next
                      <ChevronRight className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </TabsPanel>

        <TabsPanel value="details" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Problem statement</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {lab?.statement ? (
                <MarkdownPreview source={lab.statement} />
              ) : (
                <p className="text-sm text-muted">—</p>
              )}
              <div className="flex flex-wrap gap-4 border-t border-border pt-3 font-mono text-xs text-muted">
                <span>Time limit: {lab?.timeLimitMs ?? '—'} ms</span>
                <span>Memory limit: {lab?.memoryLimitMb ?? '—'} MB</span>
              </div>
              {lab?.reviewNotice ? (
                <div className="rounded-[5px] border border-border bg-surface-muted/50 px-3.5 py-2.5 text-xs text-muted">
                  {lab.reviewNotice}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Constraints</CardTitle>
            </CardHeader>
            <CardContent>
              {lab?.constraints && lab.constraints.length > 0 ? (
                <ul className="divide-y divide-border">
                  {lab.constraints.map((c) => (
                    <li
                      key={c.code}
                      className="flex flex-wrap items-baseline justify-between gap-3 py-3 first:pt-0 last:pb-0 text-sm"
                    >
                      <div className="space-y-0.5">
                        <code className="font-mono text-xs font-semibold text-foreground">
                          {c.code}
                        </code>
                        <p className="text-xs text-muted">{c.text}</p>
                      </div>
                      <span className="font-mono text-xs font-medium text-danger tabular-nums">
                        -{c.deduction} pts
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">No constraints configured.</p>
              )}
            </CardContent>
          </Card>
        </TabsPanel>
      </Tabs>
    </div>
  );
}
