import { BookOpen } from 'lucide-react';
import { useOutletContext } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError } from '~/api/problem';
import type { SessionUser } from '~/auth/session';
import { Badge } from '~/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { ProblemAlert } from '~/components/ui/problem-alert';

export default function DashboardPage() {
  const { user } = useOutletContext<{ user: SessionUser }>();
  const classesQuery = $api.useQuery('get', '/v1/classes');
  const items = classesQuery.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Classes</h1>
          <p className="text-sm text-muted">
            {user.role === 'admin'
              ? 'All classes in LeeTKOB.'
              : user.role === 'ta'
                ? 'Classes you assist and review submissions for.'
                : 'Classes you are enrolled in.'}
          </p>
        </div>
      </div>

      {classesQuery.isError ? <ProblemAlert error={toApiProblemError(classesQuery.error)} /> : null}

      {classesQuery.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((key) => (
            <div
              key={key}
              className="h-28 animate-pulse rounded-xl border border-border bg-surface-muted/60"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
            <BookOpen className="size-8 text-muted" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">No classes yet</p>
            <p className="max-w-sm text-xs text-muted">
              {user.role === 'admin'
                ? 'Create a class via POST /v1/classes (or the upcoming Admin screen).'
                : 'Ask your administrator or TA to add you to a class.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((cls) => (
            <Card key={cls.id} className="transition hover:border-primary/40">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="primary" className="font-mono">
                    {cls.code}
                  </Badge>
                  <span className="text-xs text-muted">#{cls.id}</span>
                </div>
                <CardTitle className="pt-2 text-base">{cls.name}</CardTitle>
                <CardDescription>Labs &amp; constraint reviews</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
