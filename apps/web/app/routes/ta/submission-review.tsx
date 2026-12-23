import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { ProblemAlert } from '~/components/ui/problem-alert';
import { CodeViewer, type ScrollRequest } from './_components/submission-review/code-viewer';
import { codeLines, effectiveVerdict, formatDateTime } from './_components/shared/domain';
import {
  MobileDecisionBar,
  VerdictJumpStrip,
} from './_components/submission-review/mobile-decision-bar';
import { reviewQueueAllQueryKey, useAllReviewQueue } from './_components/shared/queue-loader';
import { QueueTruncatedNotice } from './_components/shared/queue-truncated-notice';
import { ShortcutsDialog } from './_components/submission-review/shortcuts-dialog';
import { VerdictCard } from './_components/submission-review/verdict-card';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'),
  );
}

function isInsideDialog(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('[role="dialog"]'));
}

export default function TaSubmissionReviewPage() {
  const { submissionId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const requestedConstraint = searchParams.get('constraint');

  const [selectedConstraint, setSelectedConstraint] = useState<string | null>(null);
  const [draftLines, setDraftLines] = useState<number[]>([]);
  const [passError, setPassError] = useState<ApiProblemError | null>(null);
  const [pendingPassCode, setPendingPassCode] = useState<string | null>(null);
  const [violationCode, setViolationCode] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [scrollRequest, setScrollRequest] = useState<ScrollRequest | null>(null);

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

  const queueQuery = useAllReviewQueue(labId);

  const passMutation = $api.useMutation(
    'put',
    '/v1/submissions/{submissionId}/verdicts/{constraintCode}/decision',
  );

  const verdicts = useMemo(() => review?.verdicts ?? [], [review?.verdicts]);
  const code = review?.code ?? '';
  const lineCount = codeLines(code ?? '').length;
  const isPublished = Boolean(labQuery.data?.publishedAt);
  const currentSubmissionNum = Number(submissionId);

  const queueItems = useMemo(() => queueQuery.data?.items ?? [], [queueQuery.data?.items]);

  const { queueSubmissionIds, undecidedSubmissionIds, inQueueCodes } = useMemo(() => {
    const ids: number[] = [];
    const undecided = new Set<number>();
    const codes = new Set<string>();
    for (const item of queueItems) {
      if (typeof item.submissionId !== 'number') continue;
      if (!ids.includes(item.submissionId)) ids.push(item.submissionId);
      if (item.decision == null) undecided.add(item.submissionId);
      if (item.submissionId === currentSubmissionNum && item.constraint?.code) {
        codes.add(item.constraint.code);
      }
    }
    return { queueSubmissionIds: ids, undecidedSubmissionIds: undecided, inQueueCodes: codes };
  }, [queueItems, currentSubmissionNum]);

  // Only items of the review queue gate Publish (pa4-human-gate.md §3.1). Until the queue has
  // loaded nobody knows which verdicts those are, so every undecided one is a candidate for
  // navigation, but no progress is claimed.
  const queueLoaded = queueQuery.isSuccess;

  const activeCode = useMemo(() => {
    if (selectedConstraint && verdicts.some((v) => v.constraint?.code === selectedConstraint)) {
      return selectedConstraint;
    }
    if (requestedConstraint && verdicts.some((v) => v.constraint?.code === requestedConstraint)) {
      return requestedConstraint;
    }
    const firstUndecided = verdicts.find(
      (v) => v.decision == null && (!queueLoaded || inQueueCodes.has(v.constraint?.code ?? '')),
    );
    return firstUndecided?.constraint?.code ?? verdicts[0]?.constraint?.code ?? null;
  }, [selectedConstraint, requestedConstraint, verdicts, queueLoaded, inQueueCodes]);

  const activeVerdict = verdicts.find((v) => v.constraint?.code === activeCode) ?? null;
  const activeEffective = activeVerdict ? effectiveVerdict(activeVerdict) : null;

  const queueIndex = queueSubmissionIds.indexOf(currentSubmissionNum);
  const prevSubmissionId = queueIndex > 0 ? queueSubmissionIds[queueIndex - 1]! : null;
  const nextSubmissionId =
    queueIndex >= 0 && queueIndex < queueSubmissionIds.length - 1
      ? queueSubmissionIds[queueIndex + 1]!
      : null;

  // The first undecided submission after this one in queue order, wrapping around.
  const nextUndecidedSubmissionId = useMemo(() => {
    const n = queueSubmissionIds.length;
    for (let step = 1; step <= n; step++) {
      const id = queueSubmissionIds[(queueIndex + step + n) % n]!;
      if (id !== currentSubmissionNum && undecidedSubmissionIds.has(id)) return id;
    }
    return null;
  }, [queueSubmissionIds, queueIndex, currentSubmissionNum, undecidedSubmissionIds]);

  function needsDecision(item: (typeof verdicts)[number]): boolean {
    if (item.decision != null) return false;
    return !queueLoaded || inQueueCodes.has(item.constraint?.code ?? '');
  }

  const queuedVerdicts = queueLoaded
    ? verdicts.filter((v) => inQueueCodes.has(v.constraint?.code ?? ''))
    : [];
  const decidedCount = queuedVerdicts.filter((v) => v.decision != null).length;

  const marks = verdicts
    .map((item) => {
      const effective = effectiveVerdict(item);
      return { code: item.constraint?.code ?? '', kind: effective.kind, lines: effective.lines };
    })
    .filter((mark) => mark.code && mark.lines.length > 0);

  const activeEvidence =
    (activeVerdict?.decision ? activeVerdict.decision.evidence : activeVerdict?.evidence) ?? [];
  const callouts = activeEvidence
    .filter((ev): ev is { line: number; text?: string } => typeof ev.line === 'number')
    .map((ev) => ({ line: ev.line, text: ev.text ?? '' }));
  const calloutSource = activeVerdict?.decision
    ? `TA · ${activeVerdict.decision.by?.email ?? 'decision'}`
    : (activeVerdict?.source ?? 'checker');

  /** The next verdict here that still needs a decision, after the active one, wrapping around. */
  function nextUndecidedVerdictCode(): string | null {
    if (verdicts.length === 0) return null;
    const start = Math.max(
      0,
      verdicts.findIndex((v) => v.constraint?.code === activeCode),
    );
    for (let step = 1; step <= verdicts.length; step++) {
      const candidate = verdicts[(start + step) % verdicts.length]!;
      if (candidate.constraint?.code && needsDecision(candidate)) return candidate.constraint.code;
    }
    return null;
  }

  const hasUndecidedHere = !isPublished && verdicts.some((v) => needsDecision(v));
  const canGoNextUndecided = nextUndecidedSubmissionId !== null || hasUndecidedHere;

  /** Another undecided submission first; otherwise the next undecided verdict on this one. */
  function goToNextUndecided() {
    if (nextUndecidedSubmissionId !== null) {
      goToSubmission(nextUndecidedSubmissionId);
      return;
    }
    const codeName = hasUndecidedHere ? nextUndecidedVerdictCode() : null;
    if (codeName === null) return;
    selectVerdict(codeName);
    const target = verdicts.find((v) => v.constraint?.code === codeName);
    const lines = target ? effectiveVerdict(target).lines : [];
    if (lines.length > 0) scrollToLine(Math.min(...lines));
  }

  function selectVerdict(codeName: string) {
    setSelectedConstraint(codeName);
    setDraftLines([]);
  }

  function scrollToLine(line: number) {
    setScrollRequest((prev) => ({ line, seq: (prev?.seq ?? 0) + 1 }));
  }

  function moveSelection(delta: 1 | -1) {
    if (verdicts.length === 0) return;
    const index = verdicts.findIndex((v) => v.constraint?.code === activeCode);
    const next = verdicts[(index + delta + verdicts.length) % verdicts.length];
    if (next?.constraint?.code) selectVerdict(next.constraint.code);
  }

  /** After a decision on `savedCode`, select the next verdict that still needs one, if any. */
  function advanceAfterDecision(savedCode: string) {
    const start = verdicts.findIndex((v) => v.constraint?.code === savedCode);
    for (let step = 1; step < verdicts.length; step++) {
      const candidate = verdicts[(start + step) % verdicts.length]!;
      const candidateCode = candidate.constraint?.code;
      if (candidateCode && candidateCode !== savedCode && needsDecision(candidate)) {
        selectVerdict(candidateCode);
        return;
      }
    }
    setDraftLines([]);
  }

  function goToSubmission(id: number | null) {
    if (id === null) return;
    setDraftLines([]);
    setSelectedConstraint(null);
    setViolationCode(null);
    setPassError(null);
    void navigate(`/ta/submissions/${id}`);
  }

  async function invalidateReviewQueries() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['get', '/v1/submissions/{submissionId}/review'] }),
      queryClient.invalidateQueries({ queryKey: ['get', '/v1/labs/{labId}/review-queue'] }),
      queryClient.invalidateQueries({ queryKey: reviewQueueAllQueryKey(labId) }),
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
      advanceAfterDecision(constraintCode);
      await invalidateReviewQueries();
    } catch (err) {
      setPassError(toApiProblemError(err, 409));
    } finally {
      setPendingPassCode(null);
    }
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTypingTarget(event.target)) return;

    if (event.key === '?') {
      if (violationCode !== null) return;
      event.preventDefault();
      setHelpOpen((open) => !open);
      return;
    }
    if (helpOpen || violationCode !== null || isInsideDialog(event.target)) return;

    // Shortcuts only decide an undecided verdict; changing a decision goes through the card.
    const canDecide =
      !isPublished && Boolean(review) && activeCode !== null && activeVerdict?.decision == null;
    switch (event.key) {
      case 'j':
      case 'ArrowDown':
        if (verdicts.length === 0) return;
        event.preventDefault();
        moveSelection(1);
        return;
      case 'k':
      case 'ArrowUp':
        if (verdicts.length === 0) return;
        event.preventDefault();
        moveSelection(-1);
        return;
      case 'p':
        if (!canDecide || passMutation.isPending) return;
        event.preventDefault();
        void handlePassDecision(activeCode);
        return;
      case 'v':
        if (!canDecide) return;
        event.preventDefault();
        setViolationCode(activeCode);
        return;
      case '[':
        event.preventDefault();
        goToSubmission(prevSubmissionId);
        return;
      case ']':
        event.preventDefault();
        goToSubmission(nextSubmissionId);
        return;
      case 'n':
        event.preventDefault();
        goToNextUndecided();
        return;
      case 'Escape':
        if (draftLines.length > 0) setDraftLines([]);
        return;
    }
  }

  const showMobileBar = !isPublished && Boolean(review) && activeVerdict !== null;

  // Keep the listener stable while it always sees the latest render's state.
  const keyHandlerRef = useRef(handleKeyDown);
  useEffect(() => {
    keyHandlerRef.current = handleKeyDown;
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyHandlerRef.current(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  return (
    <div className={['space-y-5', showMobileBar ? 'pb-24 lg:pb-0' : ''].join(' ')}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <Link
          to={labId ? `/ta/labs/${labId}` : '/'}
          className="inline-flex min-h-9 min-w-0 items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {labQuery.data?.title ?? (labId ? `Lab #${labId}` : 'Back')}
          </span>
        </Link>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {queueIndex >= 0 ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9"
                aria-label="Previous submission"
                aria-keyshortcuts="["
                disabled={prevSubmissionId === null}
                onClick={() => goToSubmission(prevSubmissionId)}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Button>
              <span className="font-mono text-xs whitespace-nowrap text-muted tabular-nums">
                {queueIndex + 1} / {queueSubmissionIds.length} in queue
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-9"
                aria-label="Next submission"
                aria-keyshortcuts="]"
                disabled={nextSubmissionId === null}
                onClick={() => goToSubmission(nextSubmissionId)}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </>
          ) : null}
          {queueSubmissionIds.length > 0 ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="ml-auto min-h-9 font-semibold sm:ml-0"
              aria-keyshortcuts="n"
              disabled={!canGoNextUndecided}
              onClick={goToNextUndecided}
            >
              Next undecided
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Keyboard shortcuts"
            aria-keyshortcuts="?"
            className="size-9 font-mono"
            onClick={() => setHelpOpen(true)}
          >
            ?
          </Button>
        </div>
      </div>

      {reviewQuery.isError ? <ProblemAlert error={toApiProblemError(reviewQuery.error)} /> : null}
      {passError ? <ProblemAlert error={passError} /> : null}

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="font-mono text-xl font-semibold tracking-tight">#{submissionId}</h1>
            {review?.status ? (
              <Badge tone={review.status === 'accepted' ? 'success' : 'neutral'}>
                {review.status}
              </Badge>
            ) : null}
            {queuedVerdicts.length > 0 ? (
              <span className="font-mono text-xs text-muted tabular-nums">
                {decidedCount} of {queuedVerdicts.length} decided
              </span>
            ) : null}
          </div>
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
      </div>

      <QueueTruncatedNotice queue={queueQuery.data} />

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
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 space-y-3">
            {verdicts.length > 0 ? (
              <VerdictJumpStrip
                verdicts={verdicts}
                activeCode={activeCode}
                onJump={(codeName, firstLine) => {
                  selectVerdict(codeName);
                  if (firstLine !== null) scrollToLine(firstLine);
                }}
              />
            ) : null}
            <CodeViewer
              code={code}
              highlightedLines={activeEffective?.lines ?? []}
              highlightVerdict={activeEffective?.kind ?? 'pass'}
              activeConstraintCode={activeCode ?? undefined}
              callouts={callouts}
              calloutSource={calloutSource}
              calloutRule={activeVerdict?.constraint?.text ?? undefined}
              marks={marks}
              onSelectVerdict={selectVerdict}
              selectable={!isPublished}
              selectedLines={draftLines}
              onSelectionChange={setDraftLines}
              scrollRequest={scrollRequest}
            />
          </div>

          <aside
            aria-label="Verdicts"
            className="space-y-2.5 lg:sticky lg:top-16 lg:max-h-[calc(100vh-5rem)] lg:self-start lg:overflow-y-auto"
          >
            {verdicts.length === 0 ? (
              <div className="rounded-[6px] border border-border bg-surface p-4 text-sm text-muted">
                No constraint verdicts recorded for this submission.
              </div>
            ) : (
              verdicts.map((item) => {
                const codeName = item.constraint?.code ?? '';
                return (
                  <VerdictCard
                    key={codeName}
                    item={item}
                    submissionId={submissionId}
                    lineCount={lineCount}
                    selected={codeName === activeCode}
                    isPublished={isPublished}
                    draftLines={draftLines}
                    listedInQueue={inQueueCodes.has(codeName)}
                    isPassing={pendingPassCode === codeName && passMutation.isPending}
                    violationOpen={violationCode === codeName}
                    onSelect={() => selectVerdict(codeName)}
                    onShowLine={(line) => {
                      selectVerdict(codeName);
                      scrollToLine(line);
                    }}
                    onPass={() => void handlePassDecision(codeName)}
                    onViolationOpenChange={(open) => setViolationCode(open ? codeName : null)}
                    onViolationRecorded={() => {
                      advanceAfterDecision(codeName);
                      void invalidateReviewQueries();
                    }}
                  />
                );
              })
            )}
          </aside>
        </div>
      ) : null}

      {showMobileBar && activeCode ? (
        <MobileDecisionBar
          key={activeCode}
          activeCode={activeCode}
          decided={activeVerdict?.decision != null}
          activeKind={activeEffective?.kind}
          passPending={passMutation.isPending}
          onPass={() => void handlePassDecision(activeCode)}
          onViolation={() => setViolationCode(activeCode)}
        />
      ) : null}

      <ShortcutsDialog open={helpOpen} onOpenChange={setHelpOpen} />
    </div>
  );
}
