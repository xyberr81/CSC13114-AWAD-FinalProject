import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '~/components/ui/dialog';
import { ProblemAlert } from '~/components/ui/problem-alert';
import { CodeViewer, type ScrollRequest } from './_components/code-viewer';
import { DecisionDialog } from './_components/decision-dialog';
import {
  UNSURE_REASON_LABEL,
  VERDICT_META,
  effectiveVerdict,
  formatDateTime,
  formatLineRanges,
  normalizeVerdict,
  type VerdictKind,
} from './_components/domain';
import { reviewQueueAllQueryKey, useAllReviewQueue } from './_components/queue-loader';
import { VerdictBadge } from './_components/verdict-badge';

/** Left edge of the selected verdict card, in the tone of its effective verdict. */
const ACTIVE_CARD_EDGE: Record<VerdictKind, string> = {
  pass: 'border-l-success',
  violation: 'border-l-danger',
  unsure: 'border-l-warning',
};

const JUMP_DOT: Record<VerdictKind, string> = {
  pass: 'bg-success',
  violation: 'bg-danger',
  unsure: 'bg-warning',
};

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ['j', '↓'], label: 'Next verdict' },
  { keys: ['k', '↑'], label: 'Previous verdict' },
  { keys: ['p'], label: 'Mark selected verdict as pass' },
  { keys: ['v'], label: 'Record a violation for the selected verdict' },
  { keys: ['['], label: 'Previous submission in queue' },
  { keys: [']'], label: 'Next submission in queue' },
  { keys: ['n'], label: 'Next undecided submission' },
  { keys: ['Click'], label: 'Select an evidence line by its number' },
  { keys: ['Shift', 'Click'], label: 'Select a range of evidence lines' },
  { keys: ['Esc'], label: 'Clear selected lines' },
  { keys: ['?'], label: 'Show or hide this list' },
];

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
  const navigate = useNavigate();
  const queryClient = useQueryClient();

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

  /** A verdict still gates Publish when it has no TA decision and sits in the queue (or the queue lists no codes). */
  function needsDecision(item: (typeof verdicts)[number]): boolean {
    const codeName = item.constraint?.code ?? '';
    return item.decision == null && (inQueueCodes.size === 0 || inQueueCodes.has(codeName));
  }

  const queuedVerdicts =
    inQueueCodes.size > 0
      ? verdicts.filter((v) => inQueueCodes.has(v.constraint?.code ?? ''))
      : verdicts;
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

    const canDecide = !isPublished && Boolean(review) && activeCode !== null;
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
              <nav
                aria-label="Jump to verdict"
                className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden"
              >
                {verdicts.map((item) => {
                  const codeName = item.constraint?.code ?? '';
                  const effective = effectiveVerdict(item);
                  const selected = codeName === activeCode;
                  return (
                    <button
                      key={codeName}
                      type="button"
                      aria-label={`Jump to ${codeName}: ${VERDICT_META[effective.kind].label}`}
                      aria-current={selected ? 'true' : undefined}
                      onClick={() => {
                        selectVerdict(codeName);
                        const first =
                          effective.lines.length > 0 ? Math.min(...effective.lines) : null;
                        if (first !== null) scrollToLine(first);
                      }}
                      className={[
                        'inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[5px] border px-2.5 font-mono text-xs transition-colors',
                        'focus-visible:outline-2 focus-visible:outline-warning',
                        selected
                          ? 'border-foreground bg-foreground font-semibold text-background'
                          : 'border-border bg-transparent text-muted hover:text-foreground',
                      ].join(' ')}
                    >
                      <span
                        aria-hidden="true"
                        className={['size-2 rounded-full', JUMP_DOT[effective.kind]].join(' ')}
                      />
                      {codeName}
                    </button>
                  );
                })}
              </nav>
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
                const selected = codeName === activeCode;
                const effective = effectiveVerdict(item);
                const unsureLabel = item.unsureReason
                  ? (UNSURE_REASON_LABEL[item.unsureReason] ?? item.unsureReason)
                  : null;
                const initialViolationLines =
                  selected && draftLines.length > 0 ? draftLines : effective.lines;
                const isPassingThis = pendingPassCode === codeName && passMutation.isPending;
                const inQueue = inQueueCodes.has(codeName) && item.decision == null;
                const checkerKind = normalizeVerdict(item.verdict);
                const taKind = item.decision ? normalizeVerdict(item.decision.verdict) : null;
                const overridden = taKind !== null && taKind !== checkerKind;
                const decisionLines = effective.decidedByTa ? effective.lines : [];

                return (
                  <div
                    key={codeName}
                    className={[
                      'rounded-[6px] border bg-surface transition',
                      selected
                        ? `border-l-[3px] border-border-strong ${ACTIVE_CARD_EDGE[effective.kind]}`
                        : effective.kind === 'unsure' && item.decision == null
                          ? 'border-border border-l-[3px] border-l-warning'
                          : 'border-border',
                    ].join(' ')}
                  >
                    <button
                      type="button"
                      onClick={() => selectVerdict(codeName)}
                      aria-current={selected ? 'true' : undefined}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-t-[6px] px-3 pt-3 pb-1.5 text-left focus-visible:outline-2 focus-visible:outline-warning"
                    >
                      <span className="flex items-center gap-2">
                        <code className="font-mono text-xs font-semibold text-foreground">
                          {codeName}
                        </code>
                        {typeof item.constraint?.deduction === 'number' ? (
                          <span className="font-mono text-xs text-muted tabular-nums">
                            −{item.constraint.deduction}
                          </span>
                        ) : null}
                      </span>
                      <span className="flex items-center gap-1.5">
                        {inQueue ? (
                          <span className="font-mono text-xs text-muted">In queue</span>
                        ) : null}
                        <VerdictBadge verdict={item.verdict} />
                      </span>
                    </button>

                    <div className="space-y-1.5 px-3 pb-3">
                      {item.constraint?.text ? (
                        <p className="text-[13px] leading-5 text-muted">{item.constraint.text}</p>
                      ) : null}

                      <p className="font-mono text-xs text-muted">
                        {item.source ?? 'checker'}
                        {unsureLabel ? ` · ${unsureLabel}` : ''}
                      </p>

                      {item.evidence && item.evidence.length > 0 ? (
                        <ul className="space-y-1 border-l-2 border-l-border-strong pl-2.5 font-mono text-xs leading-5 text-muted">
                          {item.evidence.map((ev, idx) => (
                            <li
                              key={`${ev.line ?? idx}-${idx}`}
                              className="truncate"
                              title={ev.text ?? undefined}
                            >
                              {typeof ev.line === 'number' ? (
                                <button
                                  type="button"
                                  aria-label={`Show line ${ev.line}`}
                                  onClick={() => {
                                    selectVerdict(codeName);
                                    scrollToLine(ev.line!);
                                  }}
                                  className="mr-1 cursor-pointer font-mono text-foreground underline decoration-border-strong underline-offset-2 hover:decoration-foreground focus-visible:outline-2 focus-visible:outline-warning"
                                >
                                  L{ev.line}
                                </button>
                              ) : null}
                              <span>{ev.text ?? ''}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}

                      {item.decision ? (
                        <div className="space-y-1 border-t border-border pt-2 text-[13px]">
                          {overridden && taKind ? (
                            <p className="font-medium text-foreground">
                              Checker: {VERDICT_META[checkerKind].label} → TA:{' '}
                              {VERDICT_META[taKind].label}
                              {taKind === 'violation' &&
                              typeof item.constraint?.deduction === 'number'
                                ? ` (−${item.constraint.deduction})`
                                : ''}
                            </p>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-foreground">TA decision</span>
                              <VerdictBadge verdict={item.decision.verdict} />
                            </div>
                          )}
                          {decisionLines.length > 0 ? (
                            <p className="font-mono text-xs text-muted">
                              Lines {formatLineRanges(decisionLines)}
                            </p>
                          ) : null}
                          <p className="font-mono text-xs text-muted">
                            {item.decision.by?.email ?? 'TA'} · {formatDateTime(item.decision.at)}
                          </p>
                        </div>
                      ) : null}
                    </div>

                    {!isPublished ? (
                      <div className="flex gap-2 border-t border-border px-3 py-2.5">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className={[
                            'min-h-9 flex-1 font-semibold',
                            checkerKind !== 'pass'
                              ? ''
                              : selected
                                ? 'border-success! bg-success text-surface hover:bg-success/90!'
                                : 'border-success/40! bg-success-surface text-success! hover:bg-success-surface!',
                          ].join(' ')}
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
                          triggerVariant={
                            checkerKind === 'violation' && selected ? 'danger' : 'secondary'
                          }
                          triggerClassName={
                            checkerKind === 'violation' && !selected
                              ? 'border-danger/40! bg-danger-surface text-danger! hover:bg-danger-surface!'
                              : undefined
                          }
                          open={violationCode === codeName}
                          onOpenChange={(open) => setViolationCode(open ? codeName : null)}
                          onSuccess={() => {
                            advanceAfterDecision(codeName);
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

      {showMobileBar && activeCode ? (
        <section
          aria-label="Decision for selected verdict"
          className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-border bg-surface px-4 py-2.5 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] lg:hidden"
        >
          <div className="flex min-w-0 items-center gap-2">
            <code className="truncate font-mono text-xs font-semibold text-foreground">
              {activeCode}
            </code>
            <VerdictBadge verdict={activeEffective?.kind} />
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-label={`Quick pass ${activeCode}`}
              className="min-h-9 border-success/40! bg-success-surface font-semibold text-success! hover:bg-success-surface!"
              disabled={passMutation.isPending}
              onClick={() => void handlePassDecision(activeCode)}
            >
              Pass
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-label={`Quick violation ${activeCode}`}
              className="min-h-9 border-danger/40! bg-danger-surface font-semibold text-danger! hover:bg-danger-surface!"
              onClick={() => setViolationCode(activeCode)}
            >
              Violation
            </Button>
          </div>
        </section>
      ) : null}

      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogBackdrop />
        <DialogContent>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Shortcuts pause while you type in a field.</DialogDescription>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            {SHORTCUTS.map((shortcut) => (
              <div key={shortcut.label} className="contents">
                <dt className="flex gap-1">
                  {shortcut.keys.map((key) => (
                    <kbd
                      key={key}
                      className="rounded-[4px] border border-border-strong bg-background px-1.5 font-mono text-xs text-foreground"
                    >
                      {key}
                    </kbd>
                  ))}
                </dt>
                <dd className="text-muted">{shortcut.label}</dd>
              </div>
            ))}
          </dl>
        </DialogContent>
      </Dialog>
    </div>
  );
}
