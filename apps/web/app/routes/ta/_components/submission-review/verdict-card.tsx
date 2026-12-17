import { useState } from 'react';
import type { paths } from '~/api/schema';
import { Button } from '~/components/ui/button';
import { DecisionDialog } from './decision-dialog';
import {
  UNSURE_REASON_LABEL,
  VERDICT_META,
  effectiveVerdict,
  formatDateTime,
  formatLineRanges,
  normalizeVerdict,
  type VerdictKind,
} from '../shared/domain';
import { VerdictBadge } from '../shared/verdict-badge';

export type SubmissionReview =
  paths['/v1/submissions/{submissionId}/review']['get']['responses'][200]['content']['application/json'];
export type ReviewVerdict = NonNullable<SubmissionReview['verdicts']>[number];

/** Left edge of the selected verdict card, in the tone of its effective verdict. */
const ACTIVE_CARD_EDGE: Record<VerdictKind, string> = {
  pass: 'border-l-success',
  violation: 'border-l-danger',
  unsure: 'border-l-warning',
};

export interface VerdictCardProps {
  item: ReviewVerdict;
  submissionId: string;
  /** Line count of the submission, the upper bound for violation lines. */
  lineCount: number;
  selected: boolean;
  isPublished: boolean;
  /** Lines picked in the code viewer; they seed the violation dialog of the selected card. */
  draftLines: number[];
  /** The constraint is listed for this submission in the review queue. */
  listedInQueue: boolean;
  isPassing: boolean;
  violationOpen: boolean;
  onSelect: () => void;
  onShowLine: (line: number) => void;
  onPass: () => void;
  onViolationOpenChange: (open: boolean) => void;
  onViolationRecorded: () => void;
}

export function VerdictCard({
  item,
  submissionId,
  lineCount,
  selected,
  isPublished,
  draftLines,
  listedInQueue,
  isPassing,
  violationOpen,
  onSelect,
  onShowLine,
  onPass,
  onViolationOpenChange,
  onViolationRecorded,
}: VerdictCardProps) {
  const codeName = item.constraint?.code ?? '';
  const effective = effectiveVerdict(item);
  const unsureLabel = item.unsureReason
    ? (UNSURE_REASON_LABEL[item.unsureReason] ?? item.unsureReason)
    : null;
  const initialViolationLines = selected && draftLines.length > 0 ? draftLines : effective.lines;
  const inQueue = listedInQueue && item.decision == null;
  const checkerKind = normalizeVerdict(item.verdict);
  const taKind = item.decision ? normalizeVerdict(item.decision.verdict) : null;
  const overridden = taKind !== null && taKind !== checkerKind;
  const decisionLines = effective.decidedByTa ? effective.lines : [];
  const [editing, setEditing] = useState(false);
  const isDecided = item.decision != null;
  const showActions = !isPublished && (!isDecided || editing || violationOpen);

  return (
    <div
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
        onClick={onSelect}
        aria-current={selected ? 'true' : undefined}
        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-t-[6px] px-3 pt-3 pb-1.5 text-left focus-visible:outline-2 focus-visible:outline-warning"
      >
        <span className="flex items-center gap-2">
          <code className="font-mono text-xs font-semibold text-foreground">{codeName}</code>
          {typeof item.constraint?.deduction === 'number' ? (
            <span className="font-mono text-xs text-muted tabular-nums">
              −{item.constraint.deduction}
            </span>
          ) : null}
        </span>
        <span className="flex items-center gap-1.5">
          {inQueue ? <span className="font-mono text-xs text-muted">In queue</span> : null}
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
                    onClick={() => onShowLine(ev.line!)}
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
                Checker: {VERDICT_META[checkerKind].label} → TA: {VERDICT_META[taKind].label}
                {taKind === 'violation' && typeof item.constraint?.deduction === 'number'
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
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-xs text-muted">
                {item.decision.by?.email ?? 'TA'} · {formatDateTime(item.decision.at)}
              </p>
              {!isPublished && !editing && !violationOpen ? (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="shrink-0 cursor-pointer text-xs font-medium text-muted underline decoration-border-strong underline-offset-2 transition hover:text-foreground hover:decoration-foreground focus-visible:outline-2 focus-visible:outline-warning"
                >
                  Change decision
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {showActions ? (
        <div className="flex flex-wrap gap-2 border-t border-border px-3 py-2.5">
          {!isDecided || taKind !== 'pass' ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className={[
                'min-h-9 flex-1 font-semibold',
                isDecided || checkerKind !== 'pass'
                  ? ''
                  : selected
                    ? 'border-success! bg-success! text-surface! hover:bg-success/90!'
                    : 'border-success/40! bg-success-surface! text-success! hover:bg-success-surface!',
              ].join(' ')}
              disabled={isPassing}
              onClick={() => {
                setEditing(false);
                onPass();
              }}
            >
              {isPassing
                ? 'Saving…'
                : isDecided
                  ? 'Change to pass'
                  : item.verdict === 'pass'
                    ? 'Confirm pass'
                    : 'Overrule to pass'}
            </Button>
          ) : null}
          <DecisionDialog
            submissionId={submissionId}
            constraintCode={codeName}
            maxLine={lineCount}
            initialLines={initialViolationLines}
            triggerLabel={
              isDecided
                ? taKind === 'violation'
                  ? 'Edit lines'
                  : 'Change to violation'
                : item.verdict === 'violation'
                  ? 'Confirm violation'
                  : 'Mark violation'
            }
            triggerVariant={
              !isDecided && checkerKind === 'violation' && selected ? 'danger' : 'secondary'
            }
            triggerClassName={
              !isDecided && checkerKind === 'violation' && !selected
                ? 'border-danger/40! bg-danger-surface! text-danger! hover:bg-danger-surface!'
                : undefined
            }
            open={violationOpen}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) setEditing(false);
              onViolationOpenChange(nextOpen);
            }}
            onSuccess={() => {
              setEditing(false);
              onViolationRecorded();
            }}
          />
          {isDecided ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-9"
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
