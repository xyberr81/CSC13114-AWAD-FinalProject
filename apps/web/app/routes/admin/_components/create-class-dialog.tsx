import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { $api } from '~/api/client';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '~/components/ui/dialog';
import { Field, FieldError, FieldLabel, Input } from '~/components/ui/field';
import { ProblemAlert } from '~/components/ui/problem-alert';

/** The messages of a failed request that belong to one field; the alert shows the rest. */
function fieldErrorsOf(error: ApiProblemError | null): Record<string, string> {
  if (error?.slug === 'class-code-taken') return { code: error.problem.detail };
  return error?.fieldErrors() ?? {};
}

export function CreateClassDialog() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<ApiProblemError | null>(null);
  const create = $api.useMutation('post', '/v1/classes', {
    // Returned, so that the button stays disabled until the list has the new class.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['get', '/v1/classes'] }),
  });

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setCode('');
      setName('');
      setError(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      await create.mutateAsync({ body: { code: code.trim(), name: name.trim() } });
      setOpen(false);
    } catch (err) {
      setError(toApiProblemError(err));
    }
  }

  const fieldErrors = fieldErrorsOf(error);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button />}>
        <Plus className="size-4" aria-hidden="true" />
        New class
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>New class</DialogTitle>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4" noValidate>
          {Object.keys(fieldErrors).length === 0 ? <ProblemAlert error={error} /> : null}

          <Field name="code" invalid={Boolean(fieldErrors.code)}>
            <FieldLabel>Code</FieldLabel>
            <Input
              value={code}
              onValueChange={(value) => setCode(value)}
              placeholder="CSC13114"
              autoComplete="off"
              maxLength={50}
              className="font-mono"
            />
            {fieldErrors.code ? <FieldError match>{fieldErrors.code}</FieldError> : null}
          </Field>

          <Field name="name" invalid={Boolean(fieldErrors.name)}>
            <FieldLabel>Name</FieldLabel>
            <Input
              value={name}
              onValueChange={(value) => setName(value)}
              placeholder="Advanced Web Development"
              autoComplete="off"
              maxLength={200}
            />
            {fieldErrors.name ? <FieldError match>{fieldErrors.name}</FieldError> : null}
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <Button type="submit" disabled={create.isPending || !code.trim() || !name.trim()}>
              {create.isPending ? 'Creating…' : 'Create class'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
