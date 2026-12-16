import { CheckCircle2, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { $api } from '~/api/client';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '~/components/ui/dialog';
import { Field, FieldError, FieldLabel, Input } from '~/components/ui/field';
import { ProblemAlert } from '~/components/ui/problem-alert';

export interface EnrollStudentDialogProps {
  classId: string;
  classLabel?: string;
}

export function EnrollStudentDialog({ classId, classLabel }: EnrollStudentDialogProps) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [enrolledEmail, setEnrolledEmail] = useState<string | null>(null);
  const [problemError, setProblemError] = useState<ApiProblemError | null>(null);

  const enrollMutation = $api.useMutation('post', '/v1/classes/{classId}/members');

  function resetForm() {
    setEmail('');
    setEnrolledEmail(null);
    setProblemError(null);
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      resetForm();
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblemError(null);

    try {
      const result = await enrollMutation.mutateAsync({
        params: { path: { classId } },
        body: { email: email.trim(), role: 'student' },
      });
      setEnrolledEmail(result.user?.email ?? email.trim());
      setEmail('');
    } catch (err) {
      setProblemError(toApiProblemError(err, 422));
    }
  }

  const fieldErrors = problemError?.fieldErrors() ?? {};

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger className="inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-[5px] border border-border-strong bg-transparent px-4 text-sm font-medium text-foreground transition hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning">
        <UserPlus className="size-3.5" aria-hidden="true" />
        Enroll student
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>Enroll student</DialogTitle>
        <DialogDescription>
          Add an existing student account to{' '}
          {classLabel ? (
            <span className="font-medium text-foreground">{classLabel}</span>
          ) : (
            'this class'
          )}
          .
        </DialogDescription>

        {enrolledEmail ? (
          <div className="mt-5 space-y-4">
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-[5px] border border-success/30 border-l-2 border-l-success bg-success-surface px-3.5 py-3 text-sm text-success"
            >
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="font-medium">Student enrolled</p>
                <p className="font-mono text-xs text-foreground/85">{enrolledEmail}</p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={resetForm}>
                Enroll another
              </Button>
              <DialogClose className="inline-flex h-9 cursor-pointer items-center justify-center rounded-[5px] bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90">
                Done
              </DialogClose>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4" noValidate>
            <ProblemAlert error={problemError} />

            <Field name="email" invalid={Boolean(fieldErrors.email)}>
              <FieldLabel>Student email</FieldLabel>
              <Input
                type="email"
                placeholder="student@leetkob.local"
                value={email}
                onValueChange={(value) => setEmail(value)}
                required
              />
              {fieldErrors.email ? <FieldError>{fieldErrors.email}</FieldError> : null}
            </Field>

            <div className="flex justify-end gap-2 pt-2">
              <DialogClose className="inline-flex h-9 cursor-pointer items-center justify-center rounded-[5px] px-4 text-sm font-medium text-muted transition hover:bg-surface-muted hover:text-foreground">
                Cancel
              </DialogClose>
              <Button type="submit" disabled={enrollMutation.isPending}>
                {enrollMutation.isPending ? 'Enrolling…' : 'Enroll'}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
