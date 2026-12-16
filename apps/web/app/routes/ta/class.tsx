import { ArrowLeft, FlaskConical, Plus } from 'lucide-react';
import { Link, useParams } from 'react-router';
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
import { LAB_PHASE_META, deriveLabPhase, formatDateTime } from './_components/domain';
import { EnrollStudentDialog } from './_components/enroll-student-dialog';

export default function TaClassPage() {
  const { classId = '' } = useParams();

  const classesQuery = $api.useQuery('get', '/v1/classes');
  const labsQuery = $api.useQuery(
    'get',
    '/v1/classes/{classId}/labs',
    { params: { path: { classId } } },
    { enabled: Boolean(classId) },
  );

  const currentClass = classesQuery.data?.items?.find((item) => String(item.id) === classId);
  const labs = labsQuery.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 text-xs text-muted">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Classes
        </Link>
        {currentClass?.code ? (
          <>
            <span aria-hidden="true">/</span>
            <Badge tone="primary" className="font-mono">
              {currentClass.code}
            </Badge>
          </>
        ) : null}
      </div>

      <PageHeader
        title={currentClass?.name ?? `Class #${classId}`}
        description={
          currentClass?.code
            ? `${currentClass.code} · Manage labs and student enrollments.`
            : 'Manage labs and student enrollments.'
        }
        actions={
          <>
            <EnrollStudentDialog
              classId={classId}
              classLabel={
                currentClass ? `${currentClass.code ?? ''} · ${currentClass.name ?? ''}` : undefined
              }
            />
            <Link
              to={`/ta/classes/${classId}/labs/new`}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-[5px] bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              New lab
            </Link>
          </>
        }
      />

      {labsQuery.isError ? <ProblemAlert error={toApiProblemError(labsQuery.error)} /> : null}

      {labsQuery.isPending ? (
        <div className="space-y-2">
          {[0, 1, 2].map((key) => (
            <div
              key={key}
              className="h-14 animate-pulse rounded-[6px] border border-border bg-surface"
            />
          ))}
        </div>
      ) : labs.length === 0 ? (
        <EmptyState
          icon={<FlaskConical className="size-7" aria-hidden="true" />}
          title="No labs yet"
          description="Create a lab with constraints and test cases for students to submit against."
          action={
            <Link
              to={`/ta/classes/${classId}/labs/new`}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-[5px] bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              New lab
            </Link>
          }
        />
      ) : (
        <Table>
          <TableHead>
            <TableRow className="hover:bg-transparent">
              <TableHeaderCell>Lab</TableHeaderCell>
              <TableHeaderCell>Deadline</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
              <TableHeaderCell className="text-right">ID</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {labs.map((lab) => {
              const phase = deriveLabPhase(lab.deadline);
              const meta = LAB_PHASE_META[phase];
              return (
                <TableRow key={lab.id}>
                  <TableCell>
                    <Link
                      to={`/ta/labs/${lab.id}`}
                      className="font-medium text-foreground underline-offset-4 hover:underline"
                    >
                      {lab.title}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted">
                    {formatDateTime(lab.deadline)}
                  </TableCell>
                  <TableCell>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs text-muted">
                    #{lab.id}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
