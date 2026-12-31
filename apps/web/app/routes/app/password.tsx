import { useState, type FormEvent } from 'react';
import { $api } from '~/api/client';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import { Button } from '~/components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  PasswordInput,
} from '~/components/ui/field';
import { PageHeader } from '~/components/ui/page-header';
import { ProblemAlert } from '~/components/ui/problem-alert';

// pa3-api.md §2.3.
const MIN_PASSWORD = 8;

function fieldErrorsOf(error: ApiProblemError | null): Record<string, string> {
  if (error?.slug === 'wrong-password') return { currentPassword: error.problem.detail };
  return error?.fieldErrors() ?? {};
}

export default function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changed, setChanged] = useState(false);
  const [error, setError] = useState<ApiProblemError | null>(null);
  const change = $api.useMutation('put', '/v1/me/password');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setChanged(false);
    try {
      await change.mutateAsync({ body: { currentPassword, newPassword } });
      setCurrentPassword('');
      setNewPassword('');
      setChanged(true);
    } catch (err) {
      setError(toApiProblemError(err));
    }
  }

  const fieldErrors = fieldErrorsOf(error);

  return (
    <div className="max-w-md space-y-6">
      <PageHeader
        title="Change password"
        description="You stay signed in. Use the new password the next time you sign in."
      />

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-4 rounded-[6px] border border-border bg-surface p-4"
        noValidate
      >
        {Object.keys(fieldErrors).length === 0 ? <ProblemAlert error={error} /> : null}

        <Field name="currentPassword" invalid={Boolean(fieldErrors.currentPassword)}>
          <FieldLabel>Current password</FieldLabel>
          <PasswordInput
            value={currentPassword}
            onValueChange={(value) => setCurrentPassword(value)}
            autoComplete="current-password"
            maxLength={200}
          />
          {fieldErrors.currentPassword ? (
            <FieldError match>{fieldErrors.currentPassword}</FieldError>
          ) : null}
        </Field>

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

        <Button
          type="submit"
          disabled={change.isPending || !currentPassword || newPassword.length < MIN_PASSWORD}
        >
          {change.isPending ? 'Saving…' : 'Change password'}
        </Button>

        {changed ? (
          <p role="status" className="text-sm text-success">
            Your password is changed.
          </p>
        ) : null}
      </form>
    </div>
  );
}
