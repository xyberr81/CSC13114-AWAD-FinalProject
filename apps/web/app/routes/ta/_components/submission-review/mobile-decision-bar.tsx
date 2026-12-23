import { useState } from 'react';
import { Button } from '~/components/ui/button';
import { VERDICT_META, effectiveVerdict, type VerdictKind } from '../shared/domain';
import type { ReviewVerdict } from './verdict-card';
import { VerdictBadge } from '../shared/verdict-badge';

const JUMP_DOT: Record<VerdictKind, string> = {
  pass: 'bg-success',
  violation: 'bg-danger',
  unsure: 'bg-warning',
};

export interface VerdictJumpStripProps {
  verdicts: ReviewVerdict[];
  activeCode: string | null;
  /** Select a verdict and scroll to its first highlighted line, if it has one. */
  onJump: (code: string, firstLine: number | null) => void;
}

/** Small-screen strip of verdict chips above the code; hidden from `lg` up. */
export function VerdictJumpStrip({ verdicts, activeCode, onJump }: VerdictJumpStripProps) {
  return (
    <nav aria-label="Jump to verdict" className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden">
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
            onClick={() =>
              onJump(codeName, effective.lines.length > 0 ? Math.min(...effective.lines) : null)
            }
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
  );
}

export interface MobileDecisionBarProps {
  activeCode: string;
  activeKind: VerdictKind | undefined;
  /** A decided verdict needs "Change decision" first, as on its card. */
  decided: boolean;
  passPending: boolean;
  onPass: () => void;
  onViolation: () => void;
}

/** Sticky bottom bar for deciding the selected verdict on small screens; hidden from `lg` up. */
export function MobileDecisionBar({
  activeCode,
  activeKind,
  decided,
  passPending,
  onPass,
  onViolation,
}: MobileDecisionBarProps) {
  const [editing, setEditing] = useState(false);
  const showActions = !decided || editing;

  return (
    <section
      aria-label="Decision for selected verdict"
      className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-border bg-surface px-4 py-2.5 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] lg:hidden"
    >
      <div className="flex min-w-0 items-center gap-2">
        <code className="truncate font-mono text-xs font-semibold text-foreground">
          {activeCode}
        </code>
        <VerdictBadge verdict={activeKind} />
      </div>
      <div className="flex shrink-0 gap-2">
        {showActions ? (
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-label={`Quick pass ${activeCode}`}
              className="min-h-9 border-success/40! bg-success-surface! font-semibold text-success! hover:bg-success-surface!"
              disabled={passPending}
              onClick={() => {
                setEditing(false);
                onPass();
              }}
            >
              Pass
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-label={`Quick violation ${activeCode}`}
              className="min-h-9 border-danger/40! bg-danger-surface! font-semibold text-danger! hover:bg-danger-surface!"
              onClick={() => {
                setEditing(false);
                onViolation();
              }}
            >
              Violation
            </Button>
          </>
        ) : (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label={`Change decision for ${activeCode}`}
            className="min-h-9 font-semibold"
            onClick={() => setEditing(true)}
          >
            Change decision
          </Button>
        )}
      </div>
    </section>
  );
}
