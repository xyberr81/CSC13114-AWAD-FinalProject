import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, UserPlus, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { EmptyState } from '~/components/ui/empty-state';
import { Field, FieldDescription, FieldError, FieldLabel, Input } from '~/components/ui/field';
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
import { RemoveTaDialog } from './_components/remove-ta-dialog';
import { RenameClassDialog } from './_components/rename-class-dialog';
import { ROLE_LABEL, ROLE_TONE } from './_components/roles';

function fieldErrorsOf(error: ApiProblemError | null): Record<string, string> {
  if (error?.slug === 'user-not-eligible') return { email: error.problem.detail };
  return error?.fieldErrors() ?? {};
}

function AddTaForm({ classId }: { classId: string }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [added, setAdded] = useState<string | null>(null);
  const [error, setError] = useState<ApiProblemError | null>(null);
  const add = $api.useMutation('post', '/v1/classes/{classId}/members', {
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['get', '/v1/classes/{classId}/members'] }),
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setAdded(null);
    const trimmed = email.trim();
    try {
      await add.mutateAsync({
        params: { path: { classId } },
        body: { email: trimmed, role: 'ta' },
      });
      setAdded(trimmed);
      setEmail('');
    } catch (err) {
      setError(toApiProblemError(err));
    }
  }

  const fieldErrors = fieldErrorsOf(error);

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-3 rounded-[6px] border border-border bg-surface p-4"
      noValidate
    >
      {Object.keys(fieldErrors).length === 0 ? <ProblemAlert error={error} /> : null}
      <Field name="email" invalid={Boolean(fieldErrors.email)}>
        <FieldLabel>TA email</FieldLabel>
        <div className="flex flex-wrap gap-3">
          <Input
            type="email"
            value={email}
            onValueChange={(value) => setEmail(value)}
            placeholder="ta@example.edu"
            autoComplete="off"
            maxLength={254}
            className="min-w-64 flex-1"
          />
          <Button type="submit" disabled={add.isPending || !email.trim()}>
            <UserPlus className="size-4" aria-hidden="true" />
            {add.isPending ? 'Adding…' : 'Add TA'}
          </Button>
        </div>
        {fieldErrors.email ? <FieldError match>{fieldErrors.email}</FieldError> : null}
        <FieldDescription>
          The account must exist and be a TA (Accounts). The TA of the class adds its students.
        </FieldDescription>
      </Field>
      {added ? (
        <p role="status" className="text-sm text-success">
          {added} is a TA of this class.
        </p>
      ) : null}
    </form>
  );
}

export default function AdminClassPage() {
  const { classId = '' } = useParams();
  const classesQuery = $api.useQuery('get', '/v1/classes');
  const membersQuery = $api.useQuery('get', '/v1/classes/{classId}/members', {
    params: { path: { classId } },
  });
  const current = classesQuery.data?.items?.find((item) => String(item.id) === classId);
  const members = membersQuery.data?.items ?? [];

  return (
    <div className="space-y-6">
      <Link
        to="/admin/classes"
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Classes
      </Link>
      <PageHeader
        title={current ? `${current.code}: ${current.name}` : `Class ${classId}`}
        actions={
          current?.code && current.name ? (
            <RenameClassDialog classId={classId} code={current.code} name={current.name} />
          ) : null
        }
      />

      {membersQuery.isError ? (
        <ProblemAlert error={toApiProblemError(membersQuery.error)} />
      ) : (
        <>
          <AddTaForm classId={classId} />

          {membersQuery.isPending ? (
            <div
              role="status"
              aria-label="Loading members"
              className="h-40 animate-pulse rounded-[6px] border border-border bg-surface"
            />
          ) : members.length === 0 ? (
            <EmptyState
              icon={<Users className="size-7" aria-hidden="true" />}
              title="No members yet"
            />
          ) : (
            <Table>
              <TableHead>
                <tr>
                  <TableHeaderCell>Email</TableHeaderCell>
                  <TableHeaderCell className="w-px whitespace-nowrap">Role</TableHeaderCell>
                  <TableHeaderCell className="w-px">
                    <span className="sr-only">Actions</span>
                  </TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {members.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell className="wrap-anywhere">{member.email}</TableCell>
                    <TableCell>
                      {member.role ? (
                        <Badge tone={ROLE_TONE[member.role]}>{ROLE_LABEL[member.role]}</Badge>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      {member.role === 'ta' && member.id !== undefined && member.email ? (
                        <div className="flex justify-end">
                          <RemoveTaDialog
                            classId={classId}
                            userId={member.id}
                            email={member.email}
                          />
                        </div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
    </div>
  );
}
