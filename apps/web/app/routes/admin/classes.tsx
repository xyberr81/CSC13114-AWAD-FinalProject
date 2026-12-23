import { BookOpen } from 'lucide-react';
import { Link } from 'react-router';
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
import { CreateClassDialog } from './_components/create-class-dialog';

export default function AdminClassesPage() {
  const classesQuery = $api.useQuery('get', '/v1/classes');
  // The API lists the oldest class first; the one just created belongs at the top.
  const items = [...(classesQuery.data?.items ?? [])].reverse();

  return (
    <div className="space-y-6">
      <PageHeader title="Classes" actions={<CreateClassDialog />} />

      {classesQuery.isPending ? (
        <div
          role="status"
          aria-label="Loading classes"
          className="h-40 animate-pulse rounded-[6px] border border-border bg-surface"
        />
      ) : classesQuery.isError ? (
        <ProblemAlert error={toApiProblemError(classesQuery.error)} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="size-7" aria-hidden="true" />}
          title="No classes yet"
        />
      ) : (
        <Table>
          <TableHead>
            <tr>
              <TableHeaderCell className="w-px whitespace-nowrap">Code</TableHeaderCell>
              <TableHeaderCell>Name</TableHeaderCell>
            </tr>
          </TableHead>
          <TableBody>
            {items.map((cls) => (
              <TableRow key={cls.id}>
                <TableCell className="font-mono text-xs font-medium">
                  <span className="inline-block w-max max-w-32 wrap-break-word sm:max-w-md">
                    {cls.code}
                  </span>
                </TableCell>
                <TableCell className="wrap-anywhere">
                  <Link to={`/admin/classes/${cls.id}`} className="font-medium hover:underline">
                    {cls.name}
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
