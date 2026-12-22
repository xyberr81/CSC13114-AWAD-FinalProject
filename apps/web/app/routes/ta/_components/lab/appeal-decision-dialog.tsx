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
} from '~/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldLabel, Textarea } from '~/components/ui/field';
import { ProblemAlert } from '~/components/ui/problem-alert';
import {
  APPEAL_RESPONSE_MAX,
  appealResponseLength,
  validateAppealResponse,
  type AppealDecisionStatus,
  type TaAppealItem,
} from './appeals';

export interface AppealDecisionDialogProps {
  appeal: TaAppealItem | null;
  decision: AppealDecisionStatus | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDecided: () => void;
  onConflict: (problem: ApiProblemError) => void;
}

export function AppealDecisionDialog({
  appeal,
  decision,
  open,
  onOpenChange,
  onDecided,
  onConflict,
}: AppealDecisionDialogProps) {
  const [response, setResponse] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [problemError, setProblemError] = useState<ApiProblemError | null>(null);

  const decideMutation = $api.useMutation('put', '/v1/appeals/{appealId}/decision');

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setResponse('');
      setValidationError(null);
      setProblemError(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!appeal?.id || !decision) return;

    setValidationError(null);
    setProblemError(null);

    const invalid = validateAppealResponse(response);
    if (invalid) {
      setValidationError(invalid);
      return;
    }

    try {
      await decideMutation.mutateAsync({
        params: { path: { appealId: String(appeal.id) } },
        body: { status: decision, response },
      });
      onOpenChange(false);
      onDecided();
    } catch (err) {
      const apiError = toApiProblemError(err, 400);
      if (apiError.problem.status === 409) {
        onOpenChange(false);
        onConflict(apiError);
        return;
      }
      setProblemError(apiError);
    }
  }

  const isAccept = decision === 'accepted';
  const code = appeal?.constraint?.code ?? 'Constraint';
  const deduction = appeal?.constraint?.deduction;
  const studentEmail = appeal?.student?.email ?? 'student';
  const count = appealResponseLength(response);
  const serverResponseError = problemError?.fieldErrors().response ?? null;
  const responseError = validationError ?? serverResponseError;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>{isAccept ? 'Accept appeal' : 'Reject appeal'}</DialogTitle>
        <DialogDescription>
          <code className="font-mono font-semibold text-foreground">{code}</code>
          {typeof deduction === 'number' ? (
            <span className="ml-1 font-mono text-danger">−{deduction}</span>
          ) : null}{' '}
          for <span className="font-mono text-foreground">{studentEmail}</span>.{' '}
          {isAccept
            ? `Accepting removes the ${typeof deduction === 'number' ? `−${deduction} ` : ''}deduction and updates the student's published mark immediately. This decision cannot be changed once submitted.`
            : 'Rejecting keeps the deduction on the student’s published mark. This decision cannot be changed once submitted.'}
        </DialogDescription>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4" noValidate>
          <ProblemAlert error={problemError} />

          <Field name="response" invalid={Boolean(responseError)}>
            <FieldLabel>{isAccept ? 'Reason for accepting' : 'Reason for rejecting'}</FieldLabel>
            <Textarea
              value={response}
              onValueChange={(value) => {
                setResponse(value);
                if (validationError) setValidationError(null);
              }}
              placeholder={
                isAccept
                  ? 'Explain why the deduction is being removed…'
                  : 'Explain why the deduction still stands…'
              }
              disabled={decideMutation.isPending}
              className="min-h-28"
              required
            />
            <FieldDescription className="font-mono tabular-nums">
              {count.toLocaleString()} / {APPEAL_RESPONSE_MAX.toLocaleString()} characters
            </FieldDescription>
            {responseError ? <FieldError>{responseError}</FieldError> : null}
          </Field>

          <div className="flex justify-end gap-2 pt-1">
            <DialogClose className="inline-flex h-9 cursor-pointer items-center justify-center rounded-[5px] px-4 text-sm font-medium text-muted transition hover:bg-surface-muted hover:text-foreground">
              Cancel
            </DialogClose>
            <Button
              type="submit"
              variant={isAccept ? 'primary' : 'danger'}
              disabled={decideMutation.isPending}
            >
              {decideMutation.isPending ? 'Saving…' : isAccept ? 'Accept appeal' : 'Reject appeal'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
