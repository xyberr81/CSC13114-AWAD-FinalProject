import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { ArrowUpRight, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import { Badge } from '~/components/ui/badge';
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
  VERDICT_META,
  codeLines,
  effectiveVerdict,
  formatDateTime,
  normalizeVerdict,
} from '../shared/domain';
import type { ReviewQueueItem } from '../shared/queue-loader';
import { CodeViewer } from '../submission-review/code-viewer';
import {
  APPEAL_RESPONSE_MAX,
  APPEAL_STATUS_META,
  appealResponseLength,
  computeAppealScoreChange,
  normalizeAppealStatus,
  validateAppealResponse,
  type AppealDecisionStatus,
  type TaAppealItem,
} from './appeals';

export interface AppealDecisionDialogProps {
  appeal: TaAppealItem | null;
  originalReview?: ReviewQueueItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDecided: () => void;
  onConflict: (problem: ApiProblemError) => void;
}

export function AppealDecisionDialog({
  appeal,
  originalReview = null,
  open,
  onOpenChange,
  onDecided,
  onConflict,
}: AppealDecisionDialogProps) {
  const [decision, setDecision] = useState<AppealDecisionStatus | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [response, setResponse] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [problemError, setProblemError] = useState<ApiProblemError | null>(null);

  const decideMutation = $api.useMutation('put', '/v1/appeals/{appealId}/decision');
  const submissionId = appeal?.submissionId !== undefined ? String(appeal.submissionId) : '';
  const reviewQuery = $api.useQuery(
    'get',
    '/v1/submissions/{submissionId}/review',
    { params: { path: { submissionId } } },
    { enabled: open && Boolean(submissionId) },
  );
  const reviewLabId = reviewQuery.data?.labId !== undefined ? String(reviewQuery.data.labId) : '';
  const acceptedAppealsQuery = $api.useQuery(
    'get',
    '/v1/labs/{labId}/appeals',
    { params: { path: { labId: reviewLabId }, query: { status: 'accepted', pageSize: '100' } } },
    {
      enabled: open && Boolean(reviewLabId) && normalizeAppealStatus(appeal?.status) === 'pending',
    },
  );

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDecision(null);
      setDecisionError(null);
      setResponse('');
      setValidationError(null);
      setProblemError(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!appeal?.id) return;

    setDecisionError(null);
    setValidationError(null);
    setProblemError(null);

    const invalid = validateAppealResponse(response);
    if (!decision) setDecisionError('Choose whether to accept or reject this appeal.');
    if (invalid) setValidationError(invalid);
    if (!decision || invalid) return;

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

  const appealStatus = normalizeAppealStatus(appeal?.status);
  const isPendingAppeal = appealStatus === 'pending';
  const isAccept = decision === 'accepted';
  const isReject = decision === 'rejected';
  const code = appeal?.constraint?.code ?? 'Constraint';
  const deduction = appeal?.constraint?.deduction;
  const studentEmail = appeal?.student?.email ?? 'student';
  const count = appealResponseLength(response);
  const serverResponseError = problemError?.fieldErrors().response ?? null;
  const responseError = validationError ?? serverResponseError;

  const review = reviewQuery.data;
  const matchedVerdict =
    review?.verdicts?.find((v) => v.constraint?.code === appeal?.constraint?.code) ?? null;
  const judgementSource = matchedVerdict ?? originalReview;
  const effective = judgementSource ? effectiveVerdict(judgementSource) : null;
  const verdictMeta = effective ? VERDICT_META[effective.kind] : null;
  const checkerKind = judgementSource ? normalizeVerdict(judgementSource.verdict) : null;
  const overridden = Boolean(
    judgementSource?.decision && checkerKind && effective && checkerKind !== effective.kind,
  );
  const activeEvidence =
    (judgementSource?.decision ? judgementSource.decision.evidence : judgementSource?.evidence) ??
    [];
  const callouts = activeEvidence
    .filter((ev): ev is { line: number; text?: string } => typeof ev.line === 'number')
    .map((ev) => ({ line: ev.line, text: ev.text ?? '' }));
  const calloutSource = judgementSource?.decision
    ? `TA · ${judgementSource.decision.by?.email ?? 'decision'}`
    : (judgementSource?.source ?? 'checker');
  const sourceCode = review?.code ?? '';
  const totalLines = sourceCode ? codeLines(sourceCode).length : 0;
  const acceptedAppeals = acceptedAppealsQuery.data;
  const acceptedAppealsComplete =
    Boolean(acceptedAppeals) &&
    (acceptedAppeals?.total ?? 0) <= (acceptedAppeals?.items?.length ?? 0);
  const scoreChange =
    isPendingAppeal &&
    review?.verdicts &&
    review.verdicts.length > 0 &&
    appeal?.constraint?.code &&
    acceptedAppealsComplete
      ? computeAppealScoreChange(
          review.verdicts,
          new Set(
            (acceptedAppeals?.items ?? [])
              .filter((item) => item.submissionId === appeal.submissionId)
              .map((item) => item.constraint?.code)
              .filter((c): c is string => Boolean(c)),
          ),
          appeal.constraint.code,
        )
      : null;
  const submissionHref =
    appeal?.submissionId !== undefined
      ? `/ta/submissions/${appeal.submissionId}${
          appeal.constraint?.code ? `?constraint=${encodeURIComponent(appeal.constraint.code)}` : ''
        }`
      : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop />
      <DialogContent className="flex max-h-[90vh] w-[min(96vw,74rem)]! flex-col overflow-hidden p-0!">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 space-y-1">
            <DialogTitle>{isPendingAppeal ? 'Review appeal' : 'Appeal details'}</DialogTitle>
            <DialogDescription className="mt-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <code className="font-mono font-semibold text-foreground">{code}</code>
              {typeof deduction === 'number' ? (
                <span className="font-mono text-danger">−{deduction}</span>
              ) : null}
              <span>·</span>
              <span className="font-mono text-foreground">{studentEmail}</span>
              {appeal?.constraint?.text ? (
                <>
                  <span>·</span>
                  <span>{appeal.constraint.text}</span>
                </>
              ) : null}
            </DialogDescription>
          </div>

          <div className="flex items-center gap-2">
            {submissionHref ? (
              <Link
                to={submissionHref}
                className="inline-flex h-8 items-center gap-1 rounded-[5px] border border-border-strong px-2.5 font-mono text-xs font-medium text-muted transition hover:bg-surface-muted hover:text-foreground"
              >
                Full review
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Link>
            ) : null}
            <DialogClose
              aria-label="Close"
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-[5px] text-muted transition hover:bg-surface-muted hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </DialogClose>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[minmax(0,1.35fr)_minmax(19rem,1fr)] md:overflow-hidden">
          <section
            aria-label="Submission code and original judgement"
            className="flex min-h-72 flex-col border-b border-border bg-background/40 md:min-h-0 md:border-r md:border-b-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted/40 px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-foreground">
                  {judgementSource?.decision ? 'Original TA judgement' : 'Original checker verdict'}
                </span>
                {verdictMeta ? <Badge tone={verdictMeta.tone}>{verdictMeta.label}</Badge> : null}
                {overridden && checkerKind ? (
                  <span className="text-muted">(overrode {VERDICT_META[checkerKind].label})</span>
                ) : null}
              </div>
              <span className="font-mono text-muted tabular-nums">
                {judgementSource?.decision
                  ? `${judgementSource.decision.by?.email ?? 'TA'} · ${formatDateTime(judgementSource.decision.at)}`
                  : null}
                {judgementSource?.decision && totalLines > 0 ? ' · ' : null}
                {totalLines > 0 ? `${totalLines} lines` : null}
              </span>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {reviewQuery.isPending ? (
                <div className="space-y-2 p-2">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div
                      key={i}
                      className="h-4 animate-pulse rounded-[3px] bg-surface-muted"
                      style={{ width: `${55 + ((i * 13) % 40)}%` }}
                    />
                  ))}
                </div>
              ) : reviewQuery.isError ? (
                <ProblemAlert error={toApiProblemError(reviewQuery.error)} />
              ) : sourceCode ? (
                <CodeViewer
                  code={sourceCode}
                  highlightedLines={effective?.lines ?? []}
                  highlightVerdict={effective?.kind ?? 'violation'}
                  activeConstraintCode={appeal?.constraint?.code}
                  calloutSource={calloutSource}
                  calloutRule={appeal?.constraint?.text}
                  callouts={callouts}
                  marks={
                    effective && appeal?.constraint?.code && effective.lines.length > 0
                      ? [
                          {
                            code: appeal.constraint.code,
                            kind: effective.kind,
                            lines: effective.lines,
                          },
                        ]
                      : []
                  }
                />
              ) : (
                <p className="p-3 text-xs text-muted">Submission source code is unavailable.</p>
              )}
            </div>
          </section>

          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="flex min-h-0 flex-col justify-between gap-4 overflow-y-auto p-5"
            noValidate
          >
            <div className="space-y-4">
              <div className="space-y-1.5 rounded-[5px] border border-border bg-surface-muted/40 px-3.5 py-3">
                <p className="text-xs font-medium text-muted">Student appeal</p>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                  {appeal?.reason ?? '—'}
                </p>
              </div>

              {isPendingAppeal ? (
                <>
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-foreground">Decision</span>
                    <SegmentedControl<AppealDecisionStatus>
                      aria-label="Appeal decision"
                      value={decision}
                      onValueChange={(value) => {
                        if (value === 'accepted' || value === 'rejected') {
                          setDecision(value);
                          setDecisionError(null);
                        }
                      }}
                      className="grid grid-cols-2 rounded-[5px] border border-border-strong p-0.5"
                    >
                      <SegmentedControlItem
                        value="accepted"
                        className="h-8 cursor-pointer rounded-[4px] px-3 text-xs font-medium text-muted transition hover:text-foreground data-checked:bg-primary data-checked:text-primary-foreground"
                      >
                        Accept
                      </SegmentedControlItem>
                      <SegmentedControlItem
                        value="rejected"
                        className="h-8 cursor-pointer rounded-[4px] px-3 text-xs font-medium text-muted transition hover:text-foreground data-checked:bg-danger data-checked:text-danger-foreground"
                      >
                        Reject
                      </SegmentedControlItem>
                    </SegmentedControl>
                    {decisionError ? (
                      <p className="text-xs font-medium text-danger">{decisionError}</p>
                    ) : null}
                    {scoreChange && (isAccept || isReject) ? (
                      <div
                        className={[
                          'flex items-center justify-between gap-3 rounded-[5px] border px-3.5 py-2.5 font-mono tabular-nums',
                          isAccept
                            ? 'border-success/40 bg-success-surface text-foreground'
                            : 'border-border-strong bg-surface-muted/70 text-foreground',
                        ].join(' ')}
                      >
                        <span className="font-sans text-xs font-medium text-foreground">
                          Published mark
                        </span>
                        {isAccept ? (
                          <span className="flex items-baseline gap-2">
                            <span className="text-sm text-muted line-through">
                              {scoreChange.before}
                            </span>
                            <span className="text-sm text-muted" aria-hidden="true">
                              →
                            </span>
                            <span className="text-lg font-bold text-success">
                              {scoreChange.after}
                            </span>
                            {scoreChange.after > scoreChange.before ? (
                              <span className="rounded-[4px] bg-success/15 px-1.5 py-0.5 text-xs font-semibold text-success">
                                +{scoreChange.after - scoreChange.before}
                              </span>
                            ) : null}
                          </span>
                        ) : (
                          <span className="flex items-baseline gap-2">
                            <span className="text-lg font-semibold text-foreground">
                              {scoreChange.before}
                            </span>
                            <span className="font-sans text-xs text-muted">(unchanged)</span>
                          </span>
                        )}
                      </div>
                    ) : null}
                  </div>

                  <ProblemAlert error={problemError} />

                  <Field name="response" invalid={Boolean(responseError)}>
                    <FieldLabel>
                      {isAccept
                        ? 'Reason for accepting'
                        : isReject
                          ? 'Reason for rejecting'
                          : 'Response to student'}
                    </FieldLabel>
                    <Textarea
                      value={response}
                      onValueChange={(value) => {
                        setResponse(value);
                        if (validationError) setValidationError(null);
                      }}
                      placeholder={
                        isAccept
                          ? 'Explain why the deduction is being removed…'
                          : isReject
                            ? 'Explain why the deduction still stands…'
                            : 'Explain your decision to the student…'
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
                </>
              ) : (
                <div className="space-y-2 rounded-[5px] border border-border bg-surface-muted/60 px-3.5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-foreground">TA decision</span>
                      <Badge tone={APPEAL_STATUS_META[appealStatus].tone}>
                        {APPEAL_STATUS_META[appealStatus].label}
                      </Badge>
                    </div>
                    <span className="font-mono text-muted tabular-nums">
                      {appeal?.decidedBy?.email ?? '—'} ·{' '}
                      {formatDateTime(appeal?.decidedAt ?? undefined)}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                    {appeal?.response ?? '—'}
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <DialogClose className="inline-flex h-9 cursor-pointer items-center justify-center rounded-[5px] px-4 text-sm font-medium text-muted transition hover:bg-surface-muted hover:text-foreground">
                {isPendingAppeal ? 'Cancel' : 'Close'}
              </DialogClose>
              {isPendingAppeal ? (
                <Button
                  type="submit"
                  variant={isReject ? 'danger' : 'primary'}
                  disabled={decideMutation.isPending}
                >
                  {decideMutation.isPending
                    ? 'Saving…'
                    : isAccept
                      ? 'Accept appeal'
                      : isReject
                        ? 'Reject appeal'
                        : 'Submit decision'}
                </Button>
              ) : null}
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
