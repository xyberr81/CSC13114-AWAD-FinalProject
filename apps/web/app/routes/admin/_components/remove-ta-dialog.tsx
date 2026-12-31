import { useQueryClient } from '@tanstack/react-query';
import { UserMinus } from 'lucide-react';
import { useState } from 'react';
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
import { ProblemAlert } from '~/components/ui/problem-alert';

export function RemoveTaDialog({
  classId,
  userId,
  email,
}: {
  classId: string;
  userId: number;
  email: string;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<ApiProblemError | null>(null);
  const remove = $api.useMutation('delete', '/v1/classes/{classId}/members/{userId}');

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ['get', '/v1/classes/{classId}/members'] });

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) setError(null);
  }

  async function handleRemove() {
    setError(null);
    try {
      await remove.mutateAsync({ params: { path: { classId, userId: String(userId) } } });
    } catch (err) {
      const problem = toApiProblemError(err);
      // admin.md §2.3: a repeated request is 404 once the TA is gone, which is what was asked for.
      if (problem.problem.status !== 404) {
        setError(problem);
        return;
      }
    }
    await refresh();
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={<Button variant="ghost" size="sm" aria-label={`Remove ${email} from the class`} />}
      >
        <UserMinus className="size-3.5" aria-hidden="true" />
        Remove
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>Remove this TA?</DialogTitle>
        <DialogDescription>
          {email} loses access to this class, its labs and its review queue. The account, and the
          decisions they made, stay. Adding them again gives the access back.
        </DialogDescription>
        <div className="mt-4 space-y-4">
          <ProblemAlert error={error} />
          <div className="flex justify-end gap-2">
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <Button
              variant="danger"
              disabled={remove.isPending}
              onClick={() => void handleRemove()}
            >
              {remove.isPending ? 'Removing…' : 'Remove TA'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
