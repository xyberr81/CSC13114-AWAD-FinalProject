import { KeyRound } from 'lucide-react';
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
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  PasswordInput,
} from '~/components/ui/field';
import { ProblemAlert } from '~/components/ui/problem-alert';

// pa3-api.md §2.3.
const MIN_PASSWORD = 8;

function fieldErrorsOf(error: ApiProblemError | null): Record<string, string> {
  if (error?.slug === 'wrong-password') return { adminPassword: error.problem.detail };
  return error?.fieldErrors() ?? {};
}

export function ResetPasswordDialog({
  userId,
  email,
  onDone,
}: {
  userId: number;
  email: string;
  onDone: (email: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [error, setError] = useState<ApiProblemError | null>(null);
  const reset = $api.useMutation('put', '/v1/users/{userId}/password');

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setNewPassword('');
      setAdminPassword('');
      setError(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      await reset.mutateAsync({
        params: { path: { userId: String(userId) } },
        body: { adminPassword, newPassword },
      });
      setOpen(false);
      onDone(email);
    } catch (err) {
      setError(toApiProblemError(err));
    }
  }

  const fieldErrors = fieldErrorsOf(error);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={<Button variant="ghost" size="sm" aria-label={`Set a new password for ${email}`} />}
      >
        <KeyRound className="size-3.5" aria-hidden="true" />
        Set password
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>Set a new password</DialogTitle>
        <DialogDescription>
          {email} signs in with this password from now on. A session they already have stays open
          for up to 8 hours.
        </DialogDescription>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4" noValidate>
          {Object.keys(fieldErrors).length === 0 ? <ProblemAlert error={error} /> : null}

          <Field name="newPassword" invalid={Boolean(fieldErrors.newPassword)}>
            <FieldLabel>New password</FieldLabel>
            <PasswordInput
              value={newPassword}
              onValueChange={(value) => setNewPassword(value)}
              autoComplete="new-password"
              maxLength={200}
            />
            <FieldDescription>At least {MIN_PASSWORD} characters.</FieldDescription>
            {fieldErrors.newPassword ? (
              <FieldError match>{fieldErrors.newPassword}</FieldError>
            ) : null}
          </Field>

          <Field name="adminPassword" invalid={Boolean(fieldErrors.adminPassword)}>
            <FieldLabel>Your password</FieldLabel>
            <PasswordInput
              value={adminPassword}
              onValueChange={(value) => setAdminPassword(value)}
              autoComplete="current-password"
              maxLength={200}
            />
            <FieldDescription>Your own admin password, to confirm it is you.</FieldDescription>
            {fieldErrors.adminPassword ? (
              <FieldError match>{fieldErrors.adminPassword}</FieldError>
            ) : null}
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <Button
              type="submit"
              disabled={reset.isPending || newPassword.length < MIN_PASSWORD || !adminPassword}
            >
              {reset.isPending ? 'Saving…' : 'Set password'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
