import { keepPreviousData } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Users } from 'lucide-react';
import { useState } from 'react';
import { $api } from '~/api/client';
import { toApiProblemError } from '~/api/problem';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { EmptyState } from '~/components/ui/empty-state';
import { Field, FieldLabel, Input } from '~/components/ui/field';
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
import { useDebouncedCallback } from '~/hooks/use-debounce';
import { CreateUserDialog } from './_components/create-user-dialog';
import { ResetPasswordDialog } from './_components/reset-password-dialog';
import { ROLE_LABEL, ROLE_TONE } from './_components/roles';

const PAGE_SIZE = 20;

export default function AdminUsersPage() {
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [passwordSetFor, setPasswordSetFor] = useState<string | null>(null);
  const runSearch = useDebouncedCallback((value: string) => {
    setQ(value.trim());
    setPage(1);
  }, 300);
  const usersQuery = $api.useQuery(
    'get',
    '/v1/users',
    {
      params: {
        query: { page: String(page), pageSize: String(PAGE_SIZE), ...(q ? { q } : {}) },
      },
    },
    { placeholderData: keepPreviousData },
  );
  const items = usersQuery.data?.items ?? [];
  const total = usersQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader title="Accounts" actions={<CreateUserDialog />} />

      <Field name="q" className="max-w-sm">
        <FieldLabel>Search by email</FieldLabel>
        <Input
          value={search}
          onValueChange={(value) => {
            setSearch(value);
            runSearch.call(value);
          }}
          autoComplete="off"
          maxLength={254}
        />
      </Field>

      {passwordSetFor ? (
        <p role="status" className="text-sm text-success">
          {passwordSetFor} has a new password.
        </p>
      ) : null}

      {usersQuery.isPending ? (
        <div
          role="status"
          aria-label="Loading accounts"
          className="h-40 animate-pulse rounded-[6px] border border-border bg-surface"
        />
      ) : usersQuery.isError ? (
        <ProblemAlert error={toApiProblemError(usersQuery.error)} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Users className="size-7" aria-hidden="true" />}
          title={q || usersQuery.isPlaceholderData ? 'No account matches' : 'No accounts yet'}
        />
      ) : (
        <>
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
              {items.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="wrap-anywhere">{user.email}</TableCell>
                  <TableCell>
                    {user.role ? (
                      <Badge tone={ROLE_TONE[user.role]}>{ROLE_LABEL[user.role]}</Badge>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    {/* admin.md §1.2: an admin's password is changed only by its owner. */}
                    {user.role && user.role !== 'admin' && user.id !== undefined && user.email ? (
                      <div className="flex justify-end">
                        <ResetPasswordDialog
                          userId={user.id}
                          email={user.email}
                          onDone={setPasswordSetFor}
                        />
                      </div>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {total > PAGE_SIZE ? (
            <div className="flex items-center justify-between text-xs text-muted">
              <span className="font-mono tabular-nums">
                Page {page} of {totalPages} ({total} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="size-3.5" aria-hidden="true" />
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
