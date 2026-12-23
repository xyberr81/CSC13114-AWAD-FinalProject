import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Lock } from 'lucide-react';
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
import { formatDateTime, type PublishGateState } from '../shared/domain';
import { reviewQueueAllQueryKey } from '../shared/queue-loader';

export interface PublishDialogProps {
  labId: string;
  labTitle: string;
  gate: PublishGateState;
  /** Distinct submissions in the review queue, shown as an affected count. */
  reviewedSubmissions?: number;
  /** Queue verdicts that end as violations, i.e. deductions students will see. */
  deductionsApplied?: number;
  onPublished?: () => void;
}

function blockedReason(gate: PublishGateState): string | null {
  if (gate.status === 'open') return 'Opens after deadline';
  if (gate.status === 'pending') {
    return `${gate.count} ${gate.count === 1 ? 'decision' : 'decisions'} pending`;
  }
  return null;
}

export function PublishDialog({
  labId,
  labTitle,
  gate,
  reviewedSubmissions,
  deductionsApplied,
  onPublished,
}: PublishDialogProps) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [problemError, setProblemError] = useState<ApiProblemError | null>(null);

  const publishMutation = $api.useMutation('post', '/v1/labs/{labId}/publish');

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setProblemError(null);
    }
  }

  async function handlePublish() {
    setProblemError(null);
    try {
      await publishMutation.mutateAsync({
        params: { path: { labId } },
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['get', '/v1/labs/{labId}'] }),
        queryClient.invalidateQueries({ queryKey: ['get', '/v1/labs/{labId}/review-queue'] }),
        queryClient.invalidateQueries({ queryKey: reviewQueueAllQueryKey(labId) }),
      ]);
      onPublished?.();
      setOpen(false);
    } catch (err) {
      setProblemError(toApiProblemError(err, 409));
    }
  }

  if (gate.status === 'published') {
    return (
      <span className="inline-flex h-9 items-center gap-1.5 rounded-[5px] border border-success/30 bg-success-surface px-3 text-xs font-medium text-success">
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
        Published {formatDateTime(gate.publishedAt)}
      </span>
    );
  }

  const reason = blockedReason(gate);
  const reasonId = `publish-blocked-reason-${labId}`;
  const showCounts = reviewedSubmissions !== undefined && deductionsApplied !== undefined;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {reason ? (
        <span id={reasonId} className="sr-only">
          {reason}
        </span>
      ) : null}
      <DialogTrigger
        aria-describedby={reason ? reasonId : undefined}
        title={reason ?? undefined}
        className={[
          'inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-[5px] px-4 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning',
          reason
            ? 'border border-border-strong text-muted hover:bg-surface-muted hover:text-foreground'
            : 'bg-primary text-primary-foreground hover:opacity-90',
        ].join(' ')}
      >
        {reason ? <Lock className="size-3.5" aria-hidden="true" /> : null}
        Publish marks
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        {gate.status === 'open' ? (
          <>
            <DialogTitle>Publish is blocked</DialogTitle>
            <DialogDescription>
              <span className="font-medium text-foreground">{labTitle}</span> is still open for
              submissions. Marks can be published only after the deadline passes.
            </DialogDescription>
            <div className="mt-4 rounded-[5px] border border-warning/30 border-l-2 border-l-warning bg-warning-surface px-3.5 py-2.5 text-xs text-foreground">
              Deadline: <span className="font-mono">{formatDateTime(gate.deadline)}</span>
            </div>
            <div className="mt-6 flex justify-end">
              <DialogClose className="inline-flex h-9 cursor-pointer items-center justify-center rounded-[5px] border border-border-strong px-4 text-sm font-medium text-foreground transition hover:bg-surface-muted">
                Close
              </DialogClose>
            </div>
          </>
        ) : gate.status === 'pending' ? (
          <>
            <DialogTitle>Publish is blocked</DialogTitle>
            <DialogDescription>
              {gate.count} queued {gate.count === 1 ? 'verdict still needs' : 'verdicts still need'}{' '}
              a TA decision. Students see marks only after every queued verdict is decided.
            </DialogDescription>
            <div className="mt-4 rounded-[5px] border border-warning/30 border-l-2 border-l-warning bg-warning-surface px-3.5 py-2.5 font-mono text-xs text-warning tabular-nums">
              {gate.count} pending {gate.count === 1 ? 'decision' : 'decisions'} remaining
            </div>
            <div className="mt-6 flex justify-end">
              <DialogClose className="inline-flex h-9 cursor-pointer items-center justify-center rounded-[5px] border border-border-strong px-4 text-sm font-medium text-foreground transition hover:bg-surface-muted">
                Close
              </DialogClose>
            </div>
          </>
        ) : (
          <>
            <DialogTitle>Publish marks</DialogTitle>
            <DialogDescription>
              Publish final marks for{' '}
              <span className="font-medium text-foreground">{labTitle}</span>.
            </DialogDescription>

            {showCounts ? (
              <p className="mt-4 font-mono text-xs text-foreground tabular-nums">
                {reviewedSubmissions} {reviewedSubmissions === 1 ? 'submission' : 'submissions'} ·{' '}
                {deductionsApplied} {deductionsApplied === 1 ? 'deduction' : 'deductions'} applied
              </p>
            ) : null}

            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">
              <li>Students will see their final score and applied deductions.</li>
              <li>All TA decisions will be locked.</li>
              {/* pa4-human-gate.md §3.1 rule 2: no endpoint shows judging, so only the server knows. */}
              <li>
                If a student&apos;s last submission is still being judged, Publish is refused; try
                again once judging ends.
              </li>
              <li className="font-medium text-foreground">
                Publishing cannot be undone (there is no unpublish).
              </li>
            </ul>

            {problemError ? (
              <div className="mt-4">
                <ProblemAlert error={problemError} />
              </div>
            ) : null}

            <div className="mt-6 flex justify-end gap-2">
              <DialogClose className="inline-flex h-9 cursor-pointer items-center justify-center rounded-[5px] px-4 text-sm font-medium text-muted transition hover:bg-surface-muted hover:text-foreground">
                Cancel
              </DialogClose>
              <Button
                type="button"
                onClick={() => void handlePublish()}
                disabled={publishMutation.isPending}
              >
                {publishMutation.isPending ? 'Publishing…' : 'Confirm publish'}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
