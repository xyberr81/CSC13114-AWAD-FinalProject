import { BookOpen, Inbox } from 'lucide-react';
import { ApiProblemError } from '~/api/problem';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { EmptyState } from '~/components/ui/empty-state';
import { Field, FieldError, FieldLabel, Input, Textarea } from '~/components/ui/field';
import { PageHeader } from '~/components/ui/page-header';
import { ProblemAlert } from '~/components/ui/problem-alert';

const REVIEW_PENDING = new ApiProblemError({
  type: 'https://leetkob.local/problems/review-pending',
  title: 'Review pending',
  status: 409,
  detail: '3 queued verdicts in lab 7 have no TA decision.',
});

const VALIDATION = new ApiProblemError({
  type: 'https://leetkob.local/problems/validation',
  title: 'Validation failed',
  status: 400,
  detail: 'The request body has 2 problems.',
  errors: [
    { pointer: '/code', detail: 'must match ^[A-Z0-9_]+$' },
    { pointer: '/text', detail: 'must not be empty' },
  ],
});

export default function MockStates() {
  return (
    <div className="space-y-8">
      <PageHeader title="States" description="How empty, loading, and failing views look." />

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Empty</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <EmptyState
            icon={<BookOpen className="size-7" aria-hidden="true" />}
            title="No classes yet"
            description="Create a class to start adding TAs, students, and labs."
            action={<Button size="sm">New class</Button>}
          />
          <EmptyState
            icon={<Inbox className="size-7" aria-hidden="true" />}
            title="Review queue is clear"
            description="Every queued verdict has a TA decision. You can publish marks."
          />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Loading</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((k) => (
            <div
              key={k}
              className="h-28 animate-pulse rounded-[6px] border border-border bg-surface"
            />
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Errors</h2>
        <ProblemAlert error={REVIEW_PENDING} />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Form with validation problems</h2>
        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Add constraint</CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={(e) => e.preventDefault()} noValidate>
              <ProblemAlert error={VALIDATION} />
              <Field name="code" invalid>
                <FieldLabel>Code</FieldLabel>
                <Input defaultValue="no std sort" className="font-mono" />
                <FieldError match>must match ^[A-Z0-9_]+$</FieldError>
              </Field>
              <Field name="text" invalid>
                <FieldLabel>Rule text</FieldLabel>
                <Textarea />
                <FieldError match>must not be empty</FieldError>
              </Field>
              <div className="flex justify-end gap-2">
                <Button variant="ghost">Cancel</Button>
                <Button type="submit">Add constraint</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
