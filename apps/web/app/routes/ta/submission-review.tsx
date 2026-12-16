import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { ProblemAlert } from '~/components/ui/problem-alert';
import { CodeViewer } from './_components/code-viewer';
import { DecisionDialog } from './_components/decision-dialog';
import { UNSURE_REASON_LABEL, effectiveVerdict, formatDateTime } from './_components/domain';
import { VerdictBadge } from './_components/verdict-badge';

export default function TaSubmissionReviewPage() {
  const { submissionId = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedConstraint, setSelectedConstraint] = useState<string | null>(null);
  const [draftLines, setDraftLines] = useState<number[]>([]);
  const [passError, setPassError] = useState<ApiProblemError | null>(null);
  const [pendingPassCode, setPendingPassCode] = useState<string | null>(null);

  const reviewQuery = $api.useQuery(
    'get',
    '/v1/submissions/{submissionId}/review',
    { params: { path: { submissionId } } },
    { enabled: Boolean(submissionId) },
  );

  const review = reviewQuery.data;
  const labId = review?.labId ? String(review.labId) : '';

  const labQuery = $api.useQuery(
    'get',
    '/v1/labs/{labId}',
    { params: { path: { labId } } },
    { enabled: Boolean(labId) },
  );

  const queueQuery = $api.useQuery(
    'get',
    '/v1/labs/{labId}/review-queue',
    { params: { path: { labId }, query: { page: '1', pageSize: '100' } } },
    { enabled: Boolean(labId) },
  );

  const passMutation = $api.useMutation(
    'put',
    '/v1/submissions/{submissionId}/verdicts/{constraintCode}/decision',
  );

  const verdicts = useMemo(() => review?.verdicts ?? [], [review?.verdicts]);
  const activeCode = useMemo(() => {
    if (selectedConstraint && verdicts.some((v) => v.constraint?.code === selectedConstraint)) {
      return selectedConstraint;
    }
    return verdicts[0]?.constraint?.code ?? null;
  }, [selectedConstraint, verdicts]);

  const activeVerdict = verdicts.find((v) => v.constraint?.code === activeCode) ?? null;
  const activeEffective = activeVerdict ? effectiveVerdict(activeVerdict) : null;

  const code = review?.code ?? '';
  const lineCount = code ? code.split('\n').length : 1;
  const isPublished = Boolean(labQuery.data?.publishedAt);

  const queueSubmissionIds = useMemo(() => {
    const seen = new Set<number>();
    const ids: number[] = [];
    for (const item of queueQuery.data?.items ?? []) {
      if (typeof item.submissionId === 'number' && !seen.has(item.submissionId)) {
        seen.add(item.submissionId);
        ids.push(item.submissionId);
      }
    }
    return ids;
  }, [queueQuery.data?.items]);

  const currentSubmissionNum = Number(submissionId);
  const queueIndex = queueSubmissionIds.indexOf(currentSubmissionNum);
  const prevSubmissionId = queueIndex > 0 ? queueSubmissionIds[queueIndex - 1] : null;
  const nextSubmissionId =
    queueIndex >= 0 && queueIndex < queueSubmissionIds.length - 1
      ? queueSubmissionIds[queueIndex + 1]
      : null;

  function selectVerdict(codeName: string) {
    setSelectedConstraint(codeName);
    setDraftLines([]);
  }

  function toggleDraftLine(line: number) {
    setDraftLines((prev) =>
      prev.includes(line) ? prev.filter((n) => n !== line) : [...prev, line].sort((a, b) => a - b),
    );
  }

  async function invalidateReviewQueries() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['get', '/v1/submissions/{submissionId}/review'] }),
      queryClient.invalidateQueries({ queryKey: ['get', '/v1/labs/{labId}/review-queue'] }),
    ]);
  }

  async function handlePassDecision(constraintCode: string) {
    setPassError(null);
    setPendingPassCode(constraintCode);
    try {
      await passMutation.mutateAsync({
        params: { path: { submissionId, constraintCode } },
        body: { verdict: 'pass' },
      });
      setDraftLines([]);
      await invalidateReviewQueries();
    } catch (err) {
      setPassError(toApiProblemError(err, 409));
    } finally {
      setPendingPassCode(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={labId ? `/ta/labs/${labId}` : '/'}
          className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          {labQuery.data?.title ?? (labId ? `Lab #${labId}` : 'Back')}
        </Link>

        {queueIndex >= 0 ? (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Previous submission"
              disabled={prevSubmissionId === null}
              onClick={() => {
                if (prevSubmissionId !== null) {
                  setDraftLines([]);
                  setSelectedConstraint(null);
                  void navigate(`/ta/submissions/${prevSubmissionId}`);
                }
              }}
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Button>
            <span className="font-mono text-xs text-muted tabular-nums">
              {queueIndex + 1} / {queueSubmissionIds.length} in queue
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Next submission"
              disabled={nextSubmissionId === null}
              onClick={() => {
                if (nextSubmissionId !== null) {
                  setDraftLines([]);
                  setSelectedConstraint(null);
                  void navigate(`/ta/submissions/${nextSubmissionId}`);
                }
              }}
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        ) : null}
      </div>

      {reviewQuery.isError ? <ProblemAlert error={toApiProblemError(reviewQuery.error)} /> : null}
      {passError ? <ProblemAlert error={passError} /> : null}

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <h1 className="font-mono text-xl font-semibold tracking-tight">#{submissionId}</h1>
          <p className="text-sm text-muted">
            {review ? (
              <>
                <span className="font-mono">{review.student?.email ?? 'Unknown student'}</span> ·{' '}
                {lineCount} {lineCount === 1 ? 'line' : 'lines'} · Submitted{' '}
                {formatDateTime(review.submittedAt)}
              </>
            ) : (
              'Loading submission…'
            )}
          </p>
        </div>
        {review?.status ? (
          <Badge tone={review.status === 'accepted' ? 'success' : 'neutral'}>{review.status}</Badge>
        ) : null}
      </div>

      {isPublished ? (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-[5px] border border-success/30 border-l-2 border-l-success bg-success-surface px-3.5 py-2.5 text-xs font-medium text-success"
        >
          <Lock className="size-3.5 shrink-0" aria-hidden="true" />
          Marks published — decisions are locked.
        </div>
      ) : null}

      {reviewQuery.isPending ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="h-80 animate-pulse rounded-[6px] border border-border bg-surface" />
          <div className="h-80 animate-pulse rounded-[6px] border border-border bg-surface" />
        </div>
      ) : review ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <CodeViewer
            code={code}
            highlightedLines={activeEffective?.lines ?? []}
            highlightVerdict={activeEffective?.kind ?? 'pass'}
            activeConstraintCode={activeCode ?? undefined}
            selectable={!isPublished}
            selectedLines={draftLines}
            onToggleLine={toggleDraftLine}
          />

          <aside aria-label="Verdicts" className="space-y-3">
            {verdicts.length === 0 ? (
              <div className="rounded-[6px] border border-border bg-surface p-4 text-sm text-muted">
                No constraint verdicts recorded for this submission.
              </div>
            ) : (
              verdicts.map((item) => {
                const codeName = item.constraint?.code ?? '';
                const selected = codeName === activeCode;
                const effective = effectiveVerdict(item);
                const unsureLabel = item.unsureReason
                  ? (UNSURE_REASON_LABEL[item.unsureReason] ?? item.unsureReason)
                  : null;
                const initialViolationLines =
                  selected && draftLines.length > 0 ? draftLines : effective.lines;
                const isPassingThis = pendingPassCode === codeName && passMutation.isPending;

                return (
                  <div
                    key={codeName}
                    className={[
                      'rounded-[6px] border bg-surface transition',
                      selected ? 'border-border-strong' : 'border-border',
                    ].join(' ')}
                  >
                    <button
                      type="button"
                      onClick={() => selectVerdict(codeName)}
                      aria-pressed={selected}
                      className="flex w-full cursor-pointer flex-col gap-2 p-4 text-left focus-visible:outline-2 focus-visible:outline-warning"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <code className="font-mono text-xs font-semibold text-foreground">
                            {codeName}
                          </code>
                          {typeof item.constraint?.deduction === 'number' ? (
                            <span className="font-mono text-[11px] text-muted">
                              -{item.constraint.deduction}
                            </span>
                          ) : null}
                        </div>
                        <VerdictBadge verdict={item.verdict} />
                      </div>

                      {item.constraint?.text ? (
                        <p className="text-xs text-muted">{item.constraint.text}</p>
                      ) : null}

                      <p className="font-mono text-[11px] text-muted/80">
                        {item.source ?? 'checker'}
                        {unsureLabel ? ` · ${unsureLabel}` : ''}
                      </p>

                      {item.evidence && item.evidence.length > 0 ? (
                        <ul className="space-y-1 border-l-2 border-l-border-strong pl-2.5 text-xs text-muted">
                          {item.evidence.map((ev, idx) => (
                            <li key={`${ev.line ?? idx}-${idx}`}>
                              {typeof ev.line === 'number' ? (
                                <span className="font-mono text-foreground">L{ev.line}: </span>
                              ) : null}
                              <span>{ev.text ?? ''}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}

                      {item.decision ? (
                        <div className="mt-1 space-y-1 rounded-[4px] border border-border bg-surface-muted/50 px-2.5 py-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-foreground">TA decision</span>
                            <VerdictBadge verdict={item.decision.verdict} />
                          </div>
                          {item.decision.evidence && item.decision.evidence.length > 0 ? (
                            <p className="font-mono text-[11px] text-muted">
                              Lines:{' '}
                              {item.decision.evidence
                                .map((e) => e.line)
                                .filter((n): n is number => typeof n === 'number')
                                .join(', ')}
                            </p>
                          ) : null}
                          <p className="font-mono text-[11px] text-muted">
                            {item.decision.by?.email ?? 'TA'} · {formatDateTime(item.decision.at)}
                          </p>
                        </div>
                      ) : null}
                    </button>

                    {!isPublished ? (
                      <div className="flex gap-2 border-t border-border p-3">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="flex-1"
                          disabled={isPassingThis}
                          onClick={() => void handlePassDecision(codeName)}
                        >
                          {isPassingThis
                            ? 'Saving…'
                            : item.verdict === 'pass'
                              ? 'Confirm pass'
                              : 'Overrule to pass'}
                        </Button>
                        <DecisionDialog
                          submissionId={submissionId}
                          constraintCode={codeName}
                          maxLine={lineCount}
                          initialLines={initialViolationLines}
                          triggerLabel={
                            item.verdict === 'violation' ? 'Confirm violation' : 'Mark violation'
                          }
                          onSuccess={() => {
                            setDraftLines([]);
                            void invalidateReviewQueries();
                          }}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
