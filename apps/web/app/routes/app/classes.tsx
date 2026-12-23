import { BookOpen } from 'lucide-react';
import { Link, useOutletContext } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError } from '~/api/problem';
import type { SessionUser, UserRole } from '~/auth/session';
import { Badge } from '~/components/ui/badge';
import { Card, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { EmptyState } from '~/components/ui/empty-state';
import { PageHeader } from '~/components/ui/page-header';
import { ProblemAlert } from '~/components/ui/problem-alert';

// Where a class card leads, per role. A role without an entry shows the card without a link.
const CLASS_HREF: Partial<Record<UserRole, (classId: number) => string>> = {
  student: (classId) => `/student/classes/${classId}`,
  ta: (classId) => `/ta/classes/${classId}`,
};

export default function DashboardPage() {
  const { user } = useOutletContext<{ user: SessionUser }>();
  const classesQuery = $api.useQuery('get', '/v1/classes');
  const items = classesQuery.data?.items ?? [];
  const hrefFor = CLASS_HREF[user.role];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Classes"
        description={
          user.role === 'admin'
            ? 'All classes in LeeTKOB.'
            : user.role === 'ta'
              ? 'Classes you assist and review submissions for.'
              : 'Classes you are enrolled in.'
        }
      />

      {classesQuery.isError ? <ProblemAlert error={toApiProblemError(classesQuery.error)} /> : null}

      {classesQuery.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((key) => (
            <div
              key={key}
              className="h-28 animate-pulse rounded-[6px] border border-border bg-surface"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="size-7" aria-hidden="true" />}
          title="No classes yet"
          description={
            user.role === 'admin'
              ? 'Create a class to start adding TAs, students, and labs.'
              : 'Ask your administrator or TA to add you to a class.'
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((cls) => {
            const card = (
              <Card
                className={[
                  'h-full transition',
                  hrefFor ? 'hover:-translate-y-0.5 hover:border-border-strong' : '',
                ].join(' ')}
              >
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="primary" className="font-mono">
                      {cls.code}
                    </Badge>
                    <span className="font-mono text-xs text-muted tabular-nums">#{cls.id}</span>
                  </div>
                  <CardTitle className="pt-2">{cls.name}</CardTitle>
                  <CardDescription>Labs &amp; constraint reviews</CardDescription>
                </CardHeader>
              </Card>
            );
            return hrefFor && cls.id !== undefined ? (
              <Link
                key={cls.id}
                to={hrefFor(cls.id)}
                className="rounded-[6px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning"
              >
                {card}
              </Link>
            ) : (
              <div key={cls.id}>{card}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}
