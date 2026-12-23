import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from '@ui-sdk/react/password-input';
import { Radio, RadioGroup, RadioIndicator } from '@ui-sdk/react/radio';
import { useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { $api } from '~/api/client';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import type { UserRole } from '~/auth/session';
import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '~/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldLabel, Input } from '~/components/ui/field';
import { ProblemAlert } from '~/components/ui/problem-alert';
import { ROLE_LABEL, ROLES } from './roles';

// pa3-api.md §2.3.
const MIN_PASSWORD = 8;

function fieldErrorsOf(error: ApiProblemError | null): Record<string, string> {
  if (error?.slug === 'email-taken') return { email: error.problem.detail };
  return error?.fieldErrors() ?? {};
}

export function CreateUserDialog() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  const [error, setError] = useState<ApiProblemError | null>(null);
  const create = $api.useMutation('post', '/v1/users', {
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['get', '/v1/users'] }),
  });

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setEmail('');
      setPassword('');
      setRole('student');
      setError(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      await create.mutateAsync({ body: { email: email.trim(), password, role } });
      setOpen(false);
    } catch (err) {
      setError(toApiProblemError(err));
    }
  }

  const fieldErrors = fieldErrorsOf(error);
  const ready = email.trim() !== '' && password.length >= MIN_PASSWORD;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button />}>
        <Plus className="size-4" aria-hidden="true" />
        New account
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>New account</DialogTitle>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4" noValidate>
          {Object.keys(fieldErrors).length === 0 ? <ProblemAlert error={error} /> : null}

          <Field name="email" invalid={Boolean(fieldErrors.email)}>
            <FieldLabel>Email</FieldLabel>
            <Input
              type="email"
              value={email}
              onValueChange={(value) => setEmail(value)}
              placeholder="student@example.edu"
              autoComplete="off"
              maxLength={254}
            />
            {fieldErrors.email ? <FieldError match>{fieldErrors.email}</FieldError> : null}
          </Field>

          <Field name="password" invalid={Boolean(fieldErrors.password)}>
            <FieldLabel>Password</FieldLabel>
            <PasswordInput
              value={password}
              onValueChange={(value) => setPassword(value)}
              autoComplete="new-password"
              className={[
                'flex h-9 w-full items-center rounded-[5px] border border-border-strong bg-background',
                'pr-1 pl-3 text-sm text-foreground transition',
                'focus-within:border-warning has-data-invalid:border-danger',
              ].join(' ')}
            >
              <PasswordInputControl
                maxLength={200}
                className="h-full min-w-0 flex-1 bg-transparent outline-none"
              />
              <PasswordInputToggle
                aria-label="Show password"
                className={[
                  'inline-flex size-7 items-center justify-center rounded-[4px] text-muted transition',
                  'hover:text-foreground focus-visible:outline-2 focus-visible:outline-warning',
                ].join(' ')}
              >
                {(state) =>
                  state.visible ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )
                }
              </PasswordInputToggle>
            </PasswordInput>
            <FieldDescription>At least {MIN_PASSWORD} characters.</FieldDescription>
            {fieldErrors.password ? <FieldError match>{fieldErrors.password}</FieldError> : null}
          </Field>

          <Field name="role" invalid={Boolean(fieldErrors.role)}>
            <FieldLabel>Role</FieldLabel>
            <RadioGroup<UserRole>
              value={role}
              onValueChange={(value) => {
                if (value) setRole(value);
              }}
              className="flex gap-4"
            >
              {ROLES.map((r) => (
                <label key={r} className="flex items-center gap-2 text-sm">
                  <Radio
                    value={r}
                    className="flex size-4 items-center justify-center rounded-full border border-border-strong data-checked:border-primary"
                  >
                    <RadioIndicator className="size-2 rounded-full bg-primary" />
                  </Radio>
                  {ROLE_LABEL[r]}
                </label>
              ))}
            </RadioGroup>
            {fieldErrors.role ? <FieldError match>{fieldErrors.role}</FieldError> : null}
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" disabled={create.isPending || !ready}>
              {create.isPending ? 'Creating…' : 'Create account'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
