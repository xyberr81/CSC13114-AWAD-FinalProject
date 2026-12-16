import { useQueries } from '@tanstack/react-query';
import { ArrowLeft, FlaskConical, Plus, SearchX } from 'lucide-react';
import type { MouseEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError } from '~/api/problem';
import { Badge } from '~/components/ui/badge';
import { EmptyState } from '~/components/ui/empty-state';
import { PageHeader } from '~/components/ui/page-header';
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
  LAB_PHASE_META,
  deriveLabPhase,
  formatDateTime,
  formatDeadlineRelative,
  getLocalTimeZoneLabel,
  type LabPhase,
} from './_components/domain';
import { EnrollStudentDialog } from './_components/enroll-student-dialog';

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

function ReviewCell({ review }: { review: ReviewState }) {
  switch (review.kind) {
    case 'pending':
      return <span className="font-medium text-warning">{review.count} to review</span>;
    case 'ready':
      return <span className="font-medium text-success">Ready to publish</span>;
    case 'loading':
      return (
        <span className="inline-block h-3 w-16 animate-pulse rounded-[3px] bg-surface-muted" />
      );
    case 'none':
      return <span className="text-muted">—</span>;
  }
}

function SkeletonRows() {
  return (
    <>
      {[0, 1, 2].map((key) => (
        <TableRow key={key} className="hover:bg-transparent">
          <TableCell>
            <span className="block h-3.5 w-40 animate-pulse rounded-[3px] bg-surface-muted" />
          </TableCell>
          <TableCell>
            <span className="block h-3 w-32 animate-pulse rounded-[3px] bg-surface-muted" />
          </TableCell>
          <TableCell>
            <span className="block h-5 w-16 animate-pulse rounded-[4px] bg-surface-muted" />
          </TableCell>
          <TableCell>
            <span className="block h-3 w-20 animate-pulse rounded-[3px] bg-surface-muted" />
          </TableCell>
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

      <PageHeader
        title={currentClass?.name ?? 'Class'}
        description={description}
        actions={
          <>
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
          </>
        }
      />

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
        <Table aria-busy={labsQuery.isPending || undefined}>
          <TableHead>
            <TableRow className="hover:bg-transparent">
              <TableHeaderCell>Lab</TableHeaderCell>
              <TableHeaderCell>Deadline ({timeZone})</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell>Review</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {labsQuery.isPending ? (
              <SkeletonRows />
            ) : (
              rows.map((row) => {
                const meta = LAB_PHASE_META[row.phase];
                const relative =
                  row.phase === 'published' ? '' : formatDeadlineRelative(row.deadline);
                return (
                  <TableRow
                    key={row.id}
                    className="cursor-pointer"
                    onClick={(event) => handleRowClick(event, row.id)}
                  >
                    <TableCell>
                      <Link
                        to={`/ta/labs/${row.id}`}
                        className="font-medium text-foreground underline-offset-4 hover:underline"
                      >
                        {row.title}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <div className="font-mono text-xs text-foreground">
                        {formatDateTime(row.deadline)}
                      </div>
                      {relative ? <div className="text-xs text-muted">{relative}</div> : null}
                    </TableCell>
                    <TableCell>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      <ReviewCell review={row.review} />
                    </TableCell>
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
