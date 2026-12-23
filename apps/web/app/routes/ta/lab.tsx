import { Progress, ProgressIndicator, ProgressTrack } from '@ui-sdk/react/progress';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError } from '~/api/problem';
import { Badge } from '~/components/ui/badge';
import { ProblemAlert } from '~/components/ui/problem-alert';
import { Tabs, TabsList, TabsPanel, TabsTab } from '~/components/ui/tabs';
import { useDebouncedCallback } from '~/hooks/use-debounce';
import {
  derivePublishGate,
  effectiveVerdict,
  formatDateTime,
  formatDeadlineRelative,
  normalizeVerdict,
} from './_components/shared/domain';
import { type AppealStatusFilter } from './_components/lab/appeals';
import { LabAppealsPanel } from './_components/lab/lab-appeals-panel';
import { LabDetailsPanel } from './_components/lab/lab-details-panel';
import {
  LabQueueFilters,
  type StatusFilter,
  type VerdictFilter,
} from './_components/lab/lab-queue-filters';
import { LabQueueTable } from './_components/lab/lab-queue-table';
import { PublishDialog } from './_components/lab/publish-dialog';
import { useAllReviewQueue, type ReviewQueueItem } from './_components/shared/queue-loader';
import { QueueTruncatedNotice } from './_components/shared/queue-truncated-notice';

const PAGE_SIZE = 20;

type TabKey = 'queue' | 'appeals' | 'details';

function pickEnum<T extends string>(raw: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.find((value) => value === raw) ?? fallback;
}

function parsePage(raw: string | null): number {
  const n = raw && /^\d+$/.test(raw) ? Number(raw) : 1;
  return n >= 1 ? n : 1;
}

function matchesQuery(item: ReviewQueueItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hashId = /^#(\d+)$/.exec(q);
  if (hashId) return String(item.submissionId ?? '').includes(hashId[1]!);
  return (
    (item.student?.email ?? '').toLowerCase().includes(q) ||
    String(item.submissionId ?? '').includes(q)
  );
}

export default function TaLabPage() {
  const { labId = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [lookupError, setLookupError] = useState<string | null>(null);

  const tab = pickEnum<TabKey>(searchParams.get('tab'), ['queue', 'appeals', 'details'], 'queue');
  const appealStatus = pickEnum<AppealStatusFilter>(
    searchParams.get('appealStatus'),
    ['all', 'pending', 'accepted', 'rejected'],
    'all',
  );
  const appealPage = parsePage(searchParams.get('appealPage'));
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

  const syncSearchParam = useDebouncedCallback((value: string) => {
    setCommittedQuery(value);
    updateParams({ q: value });
  }, 200);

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
  const isPublished = Boolean(lab?.publishedAt);

  const appealsQuery = $api.useQuery(
    'get',
    '/v1/labs/{labId}/appeals',
    {
      params: {
        path: { labId },
        query: {
          ...(appealStatus !== 'all' ? { status: appealStatus } : {}),
          page: String(appealPage),
          pageSize: String(PAGE_SIZE),
        },
      },
    },
    { enabled: Boolean(labId) && (tab === 'appeals' || isPublished) },
  );

  const appealsPending = appealsQuery.data?.pending ?? 0;
  const appealsTotal = appealsQuery.data?.total ?? 0;
  const appealsPageSize = appealsQuery.data?.pageSize ?? PAGE_SIZE;
  const appealsItems = appealsQuery.data?.items ?? [];

  const classId = lab?.classId != null ? String(lab.classId) : '';
  // Students whose counted submission has no verdicts are not in the queue; the class list still
  // knows their email, which a bare-digit search must not be mistaken for a submission ID against.
  const membersQuery = $api.useQuery(
    'get',
    '/v1/classes/{classId}/members',
    { params: { path: { classId } } },
    { enabled: Boolean(classId) },
  );
  const allQueue = allQueueQuery.data;
  const queueSummary = allQueue ?? pageQuery.data;
  const publishGate = derivePublishGate(lab, queueSummary);

  const total = queueSummary?.total ?? 0;
  const pending = queueSummary?.pending ?? 0;
  const decided = Math.max(0, total - pending);
  const progressPct = total > 0 ? Math.round((decided / total) * 100) : 0;

  const allItems = allQueue?.items ?? [];
  const firstPending = allItems.find((item) => !item.decision);
  const constraintCodes = [
    ...new Set([
      ...(lab?.constraints ?? [])
        .map((c) => c.code)
        .filter((code): code is string => Boolean(code)),
      ...allItems
        .map((item) => item.constraint?.code)
        .filter((code): code is string => Boolean(code)),
    ]),
  ];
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
    syncSearchParam.cancel();
    const trimmed = searchInput.trim();
    const hashId = /^#(\d+)$/.exec(trimmed);
    if (hashId && Number(hashId[1]) >= 1) {
      setLookupError(null);
      await navigate(`/ta/submissions/${hashId[1]}`);
      return;
    }
    const bareId = /^(\d+)$/.exec(trimmed);
    if (bareId && Number(bareId[1]) >= 1) {
      // Student emails start with digits, so bare digits open a submission only when every email
      // is known and none of them contains the digits. Otherwise they filter; `#id` always opens.
      const needle = bareId[1]!;
      const emailsKnown = allQueueQuery.isSuccess && !allQueue?.truncated && membersQuery.isSuccess;
      const emails = [
        ...allItems.map((item) => item.student?.email ?? ''),
        ...(membersQuery.data?.items ?? []).map((member) => member.email ?? ''),
      ];
      if (emailsKnown && !emails.some((email) => email.toLowerCase().includes(needle))) {
        setLookupError(null);
        await navigate(`/ta/submissions/${bareId[1]}`);
        return;
      }
    }
    if (trimmed.startsWith('#') || !trimmed) {
      setLookupError('Enter a numeric submission ID to open it.');
      return;
    }
    if (searchInput !== query) {
      setCommittedQuery(searchInput);
      updateParams({ q: searchInput });
    }
  }

  const constraintOptions = [
    { value: 'all', label: 'All constraints' },
    ...constraintCodes.map((code) => ({ value: code, label: code })),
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
      <QueueTruncatedNotice queue={allQueue} />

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
      ) : null}

      <Tabs
        value={tab}
        onValueChange={(value: unknown) =>
          updateParams({ tab: value === 'appeals' || value === 'details' ? value : null }, false)
        }
      >
        <TabsList aria-label="Lab sections">
          <TabsTab value="queue">
            Review queue{' '}
            <span className="ml-1 font-mono text-xs text-muted tabular-nums">{total}</span>
          </TabsTab>
          <TabsTab value="appeals">
            Appeals
            {appealsPending > 0 ? (
              <Badge tone="warning" className="ml-1.5 font-mono tabular-nums">
                {appealsPending}
              </Badge>
            ) : isPublished || appealsTotal > 0 ? (
              <span className="ml-1.5 font-mono text-xs text-muted tabular-nums">
                {appealsPending}
              </span>
            ) : null}
          </TabsTab>
          <TabsTab value="details">Lab details</TabsTab>
        </TabsList>

        <TabsPanel value="queue" className="space-y-4">
          <LabQueueFilters
            status={status}
            verdictFilter={verdictFilter}
            constraintFilter={constraintFilter}
            constraintOptions={constraintOptions}
            shownCount={isFiltered ? filteredItems.length : total}
            total={total}
            searchInput={searchInput}
            lookupError={lookupError}
            onStatusChange={(value) => updateParams({ status: value })}
            onVerdictChange={(value) => updateParams({ verdict: value })}
            onConstraintChange={(value) => updateParams({ constraint: value })}
            onSearchInputChange={(value) => {
              setSearchInput(value);
              syncSearchParam.call(value);
              setLookupError(null);
            }}
            onSearchSubmit={(e) => void handleSearchSubmit(e)}
          />

          <LabQueueTable
            items={items}
            isPending={listQuery.isPending}
            error={listError}
            isFiltered={isFiltered}
            page={page}
            pageSize={pageSize}
            totalPages={totalPages}
            listTotal={listTotal}
            onPageChange={setPage}
          />
        </TabsPanel>

        <TabsPanel value="appeals" className="space-y-4">
          <LabAppealsPanel
            isPublished={isPublished}
            statusFilter={appealStatus}
            page={appealPage}
            pageSize={appealsPageSize}
            items={appealsItems}
            queueItems={allItems}
            total={appealsTotal}
            pending={appealsPending}
            isPending={appealsQuery.isPending}
            error={appealsQuery.error}
            onStatusFilterChange={(next) =>
              updateParams({ appealStatus: next, appealPage: null }, false)
            }
            onPageChange={(nextPage) =>
              updateParams({ appealPage: nextPage > 1 ? String(nextPage) : null }, false)
            }
          />
        </TabsPanel>

        <TabsPanel value="details" className="space-y-4">
          <LabDetailsPanel lab={lab} />
        </TabsPanel>
      </Tabs>
    </div>
  );
}
