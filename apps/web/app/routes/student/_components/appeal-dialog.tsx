import { useMutation } from '@tanstack/react-query';
import { MessageSquareWarning } from 'lucide-react';
import { useState, type FormEvent } from 'react';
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
import { Field, FieldDescription, FieldError, FieldLabel, Textarea } from '~/components/ui/field';
import { ProblemAlert } from '~/components/ui/problem-alert';
import { createAppeal, REASON_MAX, reasonLength, validateReason } from './appeals';
import { RichText } from './rich-text';

export interface AppealDialogProps {
  submissionId: string;
  constraint: { code: string; text: string; deduction: number };
  onAppealed: () => void;
  /** The appeal is refused because the page is out of date (409): read it again. */
  onOutdated: (problem: ApiProblemError) => void;
}

export function AppealDialog({
  submissionId,
  constraint,
  onAppealed,
  onOutdated,
}: AppealDialogProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [problem, setProblem] = useState<ApiProblemError | null>(null);

  const appeal = useMutation({
    mutationFn: (text: string) =>
      createAppeal(submissionId, { constraintCode: constraint.code, reason: text }),
    onSuccess: () => {
      setOpen(false);
      setReason('');
      onAppealed();
    },
    onError: (err) => {
      const apiError = toApiProblemError(err);
      // Every 409 of appeals.md §2.1 means the server knows something this page does not: appealed
      // from another tab, the window closed, or the deduction is gone.
      if (apiError.problem.status === 409) {
        setOpen(false);
        onOutdated(apiError);
        return;
      }
      setReasonError(apiError.fieldErrors().reason ?? null);
      setProblem(apiError);
    },
  });

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setProblem(null);
      setReasonError(null);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem(null);
    const invalid = validateReason(reason);
    setReasonError(invalid);
    if (!invalid) appeal.mutate(reason);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger
        aria-label={`Appeal ${constraint.code}`}
        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[5px] border border-border-strong px-3 text-xs font-medium text-foreground transition hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning"
      >
        <MessageSquareWarning className="size-3.5" aria-hidden="true" />
        Appeal
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>Appeal {constraint.code}</DialogTitle>
        <DialogDescription>
          <RichText text={constraint.text} /> (−{constraint.deduction}). You can appeal this
          deduction once; your TA accepts or rejects it with a reason.
        </DialogDescription>

        <form onSubmit={onSubmit} className="mt-4 space-y-4" noValidate>
          <ProblemAlert error={problem} />
          <Field name="reason" invalid={Boolean(reasonError)}>
            <FieldLabel>Why didn&apos;t your code break this constraint?</FieldLabel>
            <Textarea
              value={reason}
              onValueChange={(value) => {
                setReason(value);
                if (reasonError) setReasonError(null);
              }}
              disabled={appeal.isPending}
              className="min-h-32"
            />
            <FieldDescription>
              {reasonLength(reason).toLocaleString()} / {REASON_MAX.toLocaleString()} characters
            </FieldDescription>
            {reasonError ? <FieldError>{reasonError}</FieldError> : null}
          </Field>
          <div className="flex justify-end gap-2">
            <DialogClose className="inline-flex h-9 cursor-pointer items-center rounded-[5px] px-4 text-sm font-medium text-muted transition hover:bg-surface-muted hover:text-foreground">
              Cancel
            </DialogClose>
            <Button type="submit" disabled={appeal.isPending}>
              {appeal.isPending ? 'Sending…' : 'Send appeal'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
