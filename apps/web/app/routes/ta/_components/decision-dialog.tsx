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
import { Field, FieldDescription, FieldError, FieldLabel, Input } from '~/components/ui/field';
import { ProblemAlert } from '~/components/ui/problem-alert';
import { parseLineNumbers } from './domain';

export interface DecisionDialogProps {
  submissionId: string;
  constraintCode: string;
  maxLine: number;
  initialLines: number[];
  triggerLabel: string;
  disabled?: boolean;
  onSuccess?: () => void;
}

export function DecisionDialog({
  submissionId,
  constraintCode,
  maxLine,
  initialLines,
  triggerLabel,
  disabled = false,
  onSuccess,
}: DecisionDialogProps) {
  const [open, setOpen] = useState(false);
  const [linesInput, setLinesInput] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [problemError, setProblemError] = useState<ApiProblemError | null>(null);

  const decisionMutation = $api.useMutation(
    'put',
    '/v1/submissions/{submissionId}/verdicts/{constraintCode}/decision',
  );

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setLinesInput(initialLines.join(', '));
      setValidationError(null);
      setProblemError(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    setProblemError(null);

    const parsed = parseLineNumbers(linesInput, maxLine);
    if (!parsed.ok) {
      setValidationError(parsed.error);
      return;
    }

    try {
      await decisionMutation.mutateAsync({
        params: { path: { submissionId, constraintCode } },
        body: { verdict: 'violation', lines: parsed.lines },
      });
      onSuccess?.();
      setOpen(false);
    } catch (err) {
      setProblemError(toApiProblemError(err, 400));
    }
  }

  const fieldErrors = problemError?.fieldErrors() ?? {};
  const linesError = validationError ?? fieldErrors.lines ?? null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        disabled={disabled}
        className="inline-flex h-8 flex-1 cursor-pointer items-center justify-center rounded-[5px] bg-danger px-3 text-xs font-medium text-danger-foreground transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning disabled:pointer-events-none disabled:opacity-45"
      >
        {triggerLabel}
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>Record violation</DialogTitle>
        <DialogDescription>
          Record a violation for <code className="font-mono text-foreground">{constraintCode}</code>
          . Specify the offending line numbers shown to the student.
        </DialogDescription>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4" noValidate>
          <ProblemAlert error={problemError} />

          <Field name="lines" invalid={Boolean(linesError)}>
            <FieldLabel>Evidence line numbers</FieldLabel>
            <Input
              className="font-mono"
              placeholder="e.g. 12, 18"
              value={linesInput}
              onValueChange={(value) => {
                setLinesInput(value);
                setValidationError(null);
              }}
              required
            />
            <FieldDescription>
              Comma- or space-separated integers between 1 and {maxLine}.
            </FieldDescription>
            {linesError ? <FieldError>{linesError}</FieldError> : null}
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <DialogClose className="inline-flex h-9 cursor-pointer items-center justify-center rounded-[5px] px-4 text-sm font-medium text-muted transition hover:bg-surface-muted hover:text-foreground">
              Cancel
            </DialogClose>
            <Button type="submit" variant="danger" disabled={decisionMutation.isPending}>
              {decisionMutation.isPending ? 'Saving…' : 'Save violation'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
