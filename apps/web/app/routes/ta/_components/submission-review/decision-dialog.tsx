import { useState, type FormEvent } from 'react';
import { $api } from '~/api/client';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import { Button, type ButtonVariant } from '~/components/ui/button';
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
import { formatLineRanges, parseLineNumbers } from '../shared/domain';

export interface DecisionDialogProps {
  submissionId: string;
  constraintCode: string;
  maxLine: number;
  initialLines: number[];
  triggerLabel: string;
  /** Filled `danger` when the checker already flags a violation; outline otherwise. */
  triggerVariant?: ButtonVariant;
  /** Extra trigger classes, e.g. a soft tint on a card that is not selected. */
  triggerClassName?: string;
  disabled?: boolean;
  onSuccess?: () => void;
  /** Controlled open state, e.g. for a keyboard shortcut. Omit both to let the trigger own it. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function DecisionDialog({
  submissionId,
  constraintCode,
  maxLine,
  initialLines,
  triggerLabel,
  triggerVariant = 'danger',
  triggerClassName = '',
  disabled = false,
  onSuccess,
  open: controlledOpen,
  onOpenChange,
}: DecisionDialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const [linesInput, setLinesInput] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [problemError, setProblemError] = useState<ApiProblemError | null>(null);

  const decisionMutation = $api.useMutation(
    'put',
    '/v1/submissions/{submissionId}/verdicts/{constraintCode}/decision',
  );

  // Reset the form whenever the dialog opens, whether the trigger or the parent opened it.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setLinesInput(initialLines.join(', '));
      setValidationError(null);
      setProblemError(null);
    }
  }

  function setOpen(next: boolean) {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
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
  const preview = parseLineNumbers(linesInput, maxLine);
  // The API points at the list (`/lines`) or at one entry of it (`/lines/0`).
  const serverLinesError = Object.entries(fieldErrors).find(
    ([pointer]) => pointer === 'lines' || pointer.startsWith('lines/'),
  )?.[1];
  const linesError = validationError ?? serverLinesError ?? null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        disabled={disabled}
        render={
          <Button
            type="button"
            variant={triggerVariant}
            size="sm"
            className={['min-h-9 flex-1 font-semibold', triggerClassName].join(' ')}
          />
        }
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
              {preview.ok ? `Lines ${formatLineRanges(preview.lines)}. ` : ''}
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
