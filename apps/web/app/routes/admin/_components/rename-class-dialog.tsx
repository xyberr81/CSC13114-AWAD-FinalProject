import { useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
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

export function RenameClassDialog({
  classId,
  code,
  name: currentName,
}: {
  classId: string;
  code: string;
  name: string;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(currentName);
  const [error, setError] = useState<ApiProblemError | null>(null);
  const rename = $api.useMutation('patch', '/v1/classes/{classId}', {
    // The page title comes from the class list.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['get', '/v1/classes'] }),
  });

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setName(currentName);
      setError(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      await rename.mutateAsync({ params: { path: { classId } }, body: { name: name.trim() } });
      setOpen(false);
    } catch (err) {
      setError(toApiProblemError(err));
    }
  }

  const fieldErrors = error?.fieldErrors() ?? {};
  const trimmed = name.trim();

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button variant="secondary" size="sm" />}>
        <Pencil className="size-3.5" aria-hidden="true" />
        Rename
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>Rename class</DialogTitle>
        <DialogDescription>
          The code <span className="font-mono">{code}</span> stays as it is.
        </DialogDescription>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4" noValidate>
          {Object.keys(fieldErrors).length === 0 ? <ProblemAlert error={error} /> : null}

          <Field name="name" invalid={Boolean(fieldErrors.name)}>
            <FieldLabel>Name</FieldLabel>
            <Input
              value={name}
              onValueChange={(value) => setName(value)}
              autoComplete="off"
              maxLength={200}
            />
            {fieldErrors.name ? <FieldError match>{fieldErrors.name}</FieldError> : null}
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <Button
              type="submit"
              disabled={rename.isPending || !trimmed || trimmed === currentName}
            >
              {rename.isPending ? 'Saving…' : 'Save name'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
