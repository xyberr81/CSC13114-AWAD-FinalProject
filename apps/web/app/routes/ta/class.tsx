import { useQueries } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight, FlaskConical, Plus, SearchX } from 'lucide-react';
import type { MouseEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError } from '~/api/problem';
import { Badge } from '~/components/ui/badge';
import { EmptyState } from '~/components/ui/empty-state';
import { ProblemAlert } from '~/components/ui/problem-alert';
import { Table, TableBody, TableHead, TableHeaderCell, TableRow } from '~/components/ui/table';
import {
  LAB_PHASE_META,
  deriveLabPhase,
  formatDateTime,
  formatDeadlineRelative,
  getLocalTimeZoneLabel,
  type LabPhase,
} from './_components/shared/domain';
import { EnrollStudentDialog } from './_components/class/enroll-student-dialog';

type ReviewState =
  { kind: 'none' } | { kind: 'loading' } | { kind: 'pending'; count: number } | { kind: 'ready' };

interface LabRow {
  id: number;
  title: string;
  deadline?: string;
  phase: LabPhase;
  review: ReviewState;
}

const PHASE_ORDER: Record<LabPhase, number> = { open: 0, closed: 1, published: 2 };

function deadlineMs(deadline?: string): number {
  const parsed = deadline ? Date.parse(deadline) : Number.NaN;
  return Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed;
}

/** Open (soonest deadline) → closed (nearest past deadline) → published (most recent deadline). */
function compareByUrgency(a: LabRow, b: LabRow): number {
  if (a.phase !== b.phase) return PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase];
  const diff = deadlineMs(a.deadline) - deadlineMs(b.deadline);
  return a.phase === 'open' ? diff : -diff;
}

function describeLabs(rows: LabRow[]): string {
  const parts = [`${rows.length} ${rows.length === 1 ? 'lab' : 'labs'}`];
  const open = rows.filter((row) => row.phase === 'open').length;
  const toReview = rows.filter((row) => row.review.kind === 'pending').length;
  const ready = rows.filter((row) => row.review.kind === 'ready').length;
  if (open > 0) parts.push(`${open} open`);
  if (toReview > 0) parts.push(`${toReview} awaiting review`);
  if (ready > 0) parts.push(`${ready} ready to publish`);
  return parts.join(' · ');
}

const NEW_LAB_LINK_CLASS =
  'inline-flex h-9 items-center justify-center gap-2 rounded-[5px] bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning';

/*
 * One DOM tree for every width: below `sm` each <tr> becomes a three-line grid
 * (title + chevron, deadline, status + review); from `sm` up it is a table row again.
 * Below `sm` the chevron lives inside the title cell so it sits flush right on every row.
 */
const ROW_CLASS =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-l-[3px] px-3.5 py-3 sm:table-row sm:h-16 sm:p-0';
const CELL_CLASS = 'block min-w-0 sm:table-cell sm:px-4 sm:py-3 sm:align-middle';
const TITLE_CELL_CLASS = `${CELL_CLASS} col-span-2 row-start-1`;
const DEADLINE_CELL_CLASS = `${CELL_CLASS} col-span-2 row-start-2`;
const STATUS_CELL_CLASS = `${CELL_CLASS} col-start-1 row-start-3`;
const REVIEW_CELL_CLASS = `${CELL_CLASS} col-start-2 row-start-3 justify-self-end sm:text-left`;
const CHEVRON_CELL_CLASS = 'hidden sm:table-cell sm:py-3 sm:pr-4 sm:align-middle';

const TITLE_LINK_CLASS: Record<LabPhase, string> = {
  open: 'font-semibold text-foreground',
  closed: 'font-semibold text-foreground',
  published: 'font-medium text-muted',
};

const ROW_ACCENT_CLASS: Record<LabPhase, string> = {
  open: 'border-l-primary/50',
  closed: 'border-l-transparent',
  published: 'border-l-transparent',
};

function ReviewCell({ review }: { review: ReviewState }) {
  switch (review.kind) {
    case 'pending':
      return (
        <span className="text-[13px] font-semibold text-warning">{review.count} to review</span>
      );
    case 'ready':
      return <span className="text-[13px] font-medium text-success">Ready to publish</span>;
    case 'loading':
      return (
        <span className="inline-block h-3 w-16 animate-pulse rounded-[3px] bg-surface-muted" />
      );
    case 'none':
      return (
        <span aria-hidden="true" className="hidden font-mono text-[13px] text-muted/70 sm:inline">
          —
        </span>
      );
  }
}

function SkeletonRows() {
  return (
    <>
      {[0, 1, 2].map((key) => (
        <TableRow key={key} className={`${ROW_CLASS} border-l-transparent hover:bg-transparent`}>
          <td className={TITLE_CELL_CLASS}>
            <span className="block h-3.5 w-40 animate-pulse rounded-[3px] bg-surface-muted" />
          </td>
          <td className={DEADLINE_CELL_CLASS}>
            <span className="block h-3 w-32 animate-pulse rounded-[3px] bg-surface-muted" />
          </td>
          <td className={STATUS_CELL_CLASS}>
            <span className="block h-5 w-16 animate-pulse rounded-[4px] bg-surface-muted" />
          </td>
          <td className={REVIEW_CELL_CLASS}>
            <span className="block h-3 w-20 animate-pulse rounded-[3px] bg-surface-muted" />
          </td>
          <td className={CHEVRON_CELL_CLASS} aria-hidden="true" />
        </TableRow>
      ))}
    </>
  );
}

export default function TaClassPage() {
  const { classId = '' } = useParams();
  const navigate = useNavigate();

  const classesQuery = $api.useQuery('get', '/v1/classes');
  const labsQuery = $api.useQuery(
    'get',
    '/v1/classes/{classId}/labs',
    { params: { path: { classId } } },
    { enabled: Boolean(classId) },
  );

  const currentClass = classesQuery.data?.items?.find((item) => String(item.id) === classId);
  const labs = labsQuery.data?.items ?? [];

  // The list endpoint omits `publishedAt`; the detail endpoint has it.
  const detailQueries = useQueries({
    queries: labs.map((lab) =>
      $api.queryOptions('get', '/v1/labs/{labId}', {
        params: { path: { labId: String(lab.id) } },
      }),
    ),
  });

  const phases = labs.map((lab, index) =>
    deriveLabPhase(lab.deadline, detailQueries[index]?.data?.publishedAt),
  );

  const queueQueries = useQueries({
    queries: labs.map((lab, index) => ({
      ...$api.queryOptions('get', '/v1/labs/{labId}/review-queue', {
        params: { path: { labId: String(lab.id) }, query: { page: '1', pageSize: '1' } },
      }),
      enabled: phases[index] === 'closed',
    })),
  });

  const rows: LabRow[] = labs
    .map((lab, index): LabRow => {
      const phase = phases[index] ?? 'open';
      const queue = queueQueries[index];
      let review: ReviewState = { kind: 'none' };
      if (phase === 'closed' && queue) {
        if (queue.isPending) review = { kind: 'loading' };
        else if (queue.data && !queue.data.provisional) {
          const pending = queue.data.pending ?? 0;
          review = pending > 0 ? { kind: 'pending', count: pending } : { kind: 'ready' };
        }
      }
      return {
        id: lab.id ?? 0,
        title: lab.title ?? `Lab #${lab.id}`,
        deadline: lab.deadline,
        phase,
        review,
      };
    })
    .sort(compareByUrgency);

  const detailsSettled = detailQueries.every((query) => !query.isPending);
  const allPublished = rows.length > 0 && rows.every((row) => row.phase === 'published');
  const description = labsQuery.isPending
    ? undefined
    : allPublished
      ? 'All labs published'
      : detailsSettled
        ? describeLabs(rows)
        : `${rows.length} ${rows.length === 1 ? 'lab' : 'labs'}`;

  const timeZone = getLocalTimeZoneLabel();

  function handleRowClick(event: MouseEvent<HTMLTableRowElement>, labId: number) {
    if ((event.target as HTMLElement).closest('a, button')) return;
    void navigate(`/ta/labs/${labId}`);
  }

  const backLink = (
    <Link
      to="/"
      className="inline-flex items-center gap-1.5 text-muted transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-3.5" aria-hidden="true" />
      Classes
    </Link>
  );

  if (classesQuery.isSuccess && !currentClass) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-2 text-sm text-muted">{backLink}</div>
        <EmptyState
          icon={<SearchX className="size-7" aria-hidden="true" />}
          title="Class not found"
          description="This class does not exist, or you are not a TA in it."
          action={
            <Link to="/" className={NEW_LAB_LINK_CLASS}>
              Back to classes
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-muted">
        {backLink}
        {currentClass?.code ? (
          <>
            <span aria-hidden="true">/</span>
            <span className="font-mono text-foreground">{currentClass.code}</span>
          </>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {currentClass?.name ?? 'Class'}
          </h1>
          {description ? <p className="text-sm text-muted">{description}</p> : null}
        </div>
        <div className="grid grid-cols-2 gap-2.5 max-sm:[&>*]:h-10 sm:flex sm:shrink-0 sm:items-center sm:gap-2">
          <EnrollStudentDialog
            classId={classId}
            classLabel={
              currentClass ? `${currentClass.code ?? ''} · ${currentClass.name ?? ''}` : undefined
            }
          />
          <Link to={`/ta/classes/${classId}/labs/new`} className={NEW_LAB_LINK_CLASS}>
            <Plus className="size-3.5" aria-hidden="true" />
            New lab
          </Link>
        </div>
      </div>

      {labsQuery.isError ? <ProblemAlert error={toApiProblemError(labsQuery.error)} /> : null}

      {!labsQuery.isPending && !labsQuery.isError && labs.length === 0 ? (
        <EmptyState
          icon={<FlaskConical className="size-7" aria-hidden="true" />}
          title="No labs yet"
          description="Create a lab with constraints and test cases for students to submit against."
          action={
            <Link to={`/ta/classes/${classId}/labs/new`} className={NEW_LAB_LINK_CLASS}>
              <Plus className="size-3.5" aria-hidden="true" />
              New lab
            </Link>
          }
        />
      ) : labsQuery.isError ? null : (
        <Table
          aria-busy={labsQuery.isPending || undefined}
          className="block sm:table sm:table-fixed"
        >
          <TableHead className="hidden sm:table-header-group">
            <TableRow className="hover:bg-transparent">
              <TableHeaderCell className="border-l-[3px] border-l-transparent">Lab</TableHeaderCell>
              <TableHeaderCell className="w-[220px]">Deadline ({timeZone})</TableHeaderCell>
              <TableHeaderCell className="w-[110px]">Status</TableHeaderCell>
              <TableHeaderCell className="w-[150px]">Review</TableHeaderCell>
              <TableHeaderCell className="w-9" aria-hidden="true" />
            </TableRow>
          </TableHead>
          <TableBody className="block sm:table-row-group">
            {labsQuery.isPending ? (
              <SkeletonRows />
            ) : (
              rows.map((row) => {
                const meta = LAB_PHASE_META[row.phase];
                const relative =
                  row.phase === 'published' ? '' : formatDeadlineRelative(row.deadline);
                const needsReview = row.review.kind === 'pending';
                return (
                  <TableRow
                    key={row.id}
                    className={`${ROW_CLASS} cursor-pointer ${
                      needsReview
                        ? 'border-l-warning bg-warning-surface/40'
                        : ROW_ACCENT_CLASS[row.phase]
                    }`}
                    onClick={(event) => handleRowClick(event, row.id)}
                  >
                    <td className={TITLE_CELL_CLASS}>
                      <div className="flex w-full items-start justify-between gap-3 sm:block">
                        <Link
                          to={`/ta/labs/${row.id}`}
                          className={`min-w-0 flex-1 text-[15px] underline-offset-4 hover:underline sm:text-sm ${TITLE_LINK_CLASS[row.phase]}`}
                        >
                          {row.title}
                        </Link>
                        <ChevronRight
                          className="mt-0.5 h-4 w-4 shrink-0 text-muted sm:hidden"
                          aria-hidden="true"
                        />
                      </div>
                    </td>
                    <td className={DEADLINE_CELL_CLASS}>
                      <div className="flex flex-wrap items-baseline gap-x-2 sm:block">
                        <span className="whitespace-nowrap font-mono text-xs tabular-nums text-foreground sm:block">
                          {formatDateTime(row.deadline)}
                          <span className="ml-1.5 text-muted sm:hidden">{timeZone}</span>
                        </span>
                        {relative ? (
                          <span className="whitespace-nowrap text-xs text-muted sm:block">
                            {relative}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className={STATUS_CELL_CLASS}>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </td>
                    <td className={REVIEW_CELL_CLASS}>
                      <ReviewCell review={row.review} />
                    </td>
                    <td className={CHEVRON_CELL_CLASS} aria-hidden="true">
                      <ChevronRight className="h-4 w-4 text-muted" />
                    </td>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
