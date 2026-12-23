import { ArrowLeft, FlaskConical } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError } from '~/api/problem';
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
import { formatDateTime, formatRelative, isOpen, OpenBadge } from './_components/deadline';

interface LabItem {
  id?: number;
  title?: string;
  deadline?: string;
}

// Open labs first, the nearest deadline on top; then closed labs, the latest first.
function byDeadline(a: LabItem, b: LabItem): number {
  const now = Date.now();
  const aOpen = isOpen(a.deadline, now);
  const bOpen = isOpen(b.deadline, now);
  if (aOpen !== bOpen) return aOpen ? -1 : 1;
  const diff = Date.parse(a.deadline ?? '') - Date.parse(b.deadline ?? '');
  return aOpen ? diff : -diff;
}

export default function StudentClassPage() {
  const classId = useParams().classId ?? '';
  const classes = $api.useQuery('get', '/v1/classes');
  const labs = $api.useQuery('get', '/v1/classes/{classId}/labs', {
    params: { path: { classId } },
  });

  const current = classes.data?.items?.find((c) => String(c.id) === classId);
  const items = [...(labs.data?.items ?? [])].sort(byDeadline);

  return (
    <div className="space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Classes
      </Link>

      <PageHeader
        title={current?.name ?? 'Class'}
        description={current?.code ? `${current.code} · Labs` : 'Labs'}
      />

      {labs.isError ? <ProblemAlert error={toApiProblemError(labs.error)} /> : null}

      {labs.isPending ? (
        <div className="h-40 animate-pulse rounded-[6px] border border-border bg-surface" />
      ) : labs.isError ? null : items.length === 0 ? (
        <EmptyState
          icon={<FlaskConical className="size-7" aria-hidden="true" />}
          title="No labs yet"
          description="Your TA has not opened a lab in this class."
        />
      ) : (
        <Table>
          <TableHead>
            <tr>
              <TableHeaderCell>Lab</TableHeaderCell>
              <TableHeaderCell>Deadline</TableHeaderCell>
              <TableHeaderCell className="text-right">Status</TableHeaderCell>
            </tr>
          </TableHead>
          <TableBody>
            {items.map((lab) => (
              <TableRow key={lab.id}>
                <TableCell>
                  <Link
                    to={`/student/labs/${lab.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {lab.title}
                  </Link>
                </TableCell>
                <TableCell>
                  <span className="text-foreground">{formatDateTime(lab.deadline)}</span>
                  <span className="ml-2 text-xs text-muted">{formatRelative(lab.deadline)}</span>
                </TableCell>
                <TableCell className="text-right">
                  <OpenBadge deadline={lab.deadline} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
