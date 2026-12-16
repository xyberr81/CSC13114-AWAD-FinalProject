import { Fragment, useEffect, useRef, type MouseEvent } from 'react';
import { VERDICT_META, formatLineRanges, type VerdictKind } from './domain';

/** Lines one verdict flags, for the gutter overview ticks. */
export interface VerdictMark {
  code: string;
  kind: VerdictKind;
  lines: number[];
}

/** One inline diagnostic row shown under a line flagged by the active verdict. */
export interface EvidenceCallout {
  line: number;
  text: string;
}

/** Ask the viewer to scroll a line into view; bump `seq` to repeat the same line. */
export interface ScrollRequest {
  line: number;
  seq: number;
}

export interface CodeViewerProps {
  code: string;
  highlightedLines?: number[];
  highlightVerdict?: VerdictKind;
  activeConstraintCode?: string;
  /** Where the active verdict's evidence came from, e.g. `hard_rule` or `TA`. */
  calloutSource?: string;
  callouts?: EvidenceCallout[];
  marks?: VerdictMark[];
  onSelectVerdict?: (code: string) => void;
  selectable?: boolean;
  selectedLines?: number[];
  onSelectionChange?: (lines: number[]) => void;
  scrollRequest?: ScrollRequest | null;
}

const TICK_CLASS: Record<VerdictKind, string> = {
  pass: 'bg-success',
  violation: 'bg-danger',
  unsure: 'bg-warning',
};

const CALLOUT_BORDER: Record<VerdictKind, string> = {
  pass: 'border-l-success',
  violation: 'border-l-danger',
  unsure: 'border-l-warning',
};

/** Applies a gutter click: a plain click toggles one line; Shift+click toggles the range from the anchor. */
export function nextSelection(
  current: number[],
  line: number,
  anchor: number | null,
  shift: boolean,
): number[] {
  const set = new Set(current);
  if (shift && anchor !== null) {
    const from = Math.min(anchor, line);
    const to = Math.max(anchor, line);
    const range: number[] = [];
    for (let n = from; n <= to; n++) range.push(n);
    const allSelected = range.every((n) => set.has(n));
    for (const n of range) {
      if (allSelected) set.delete(n);
      else set.add(n);
    }
  } else if (set.has(line)) {
    set.delete(line);
  } else {
    set.add(line);
  }
  return [...set].sort((a, b) => a - b);
}

function scrollLineIntoView(container: HTMLElement | null, line: number) {
  const row = container?.querySelector<HTMLElement>(`[data-line="${line}"]`);
  if (!row || typeof row.scrollIntoView !== 'function') return;
  const reduce =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  row.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
}

export function CodeViewer({
  code,
  highlightedLines = [],
  highlightVerdict = 'violation',
  activeConstraintCode,
  calloutSource,
  callouts = [],
  marks = [],
  onSelectVerdict,
  selectable = false,
  selectedLines = [],
  onSelectionChange,
  scrollRequest = null,
}: CodeViewerProps) {
  const lines = code.split('\n');
  const highlightedSet = new Set(highlightedLines);
  const selectedSet = new Set(selectedLines);
  const highlightGutter = VERDICT_META[highlightVerdict].gutterClass;
  const interactive = selectable && Boolean(onSelectionChange);

  const containerRef = useRef<HTMLPreElement>(null);
  const anchorRef = useRef<number | null>(null);
  const firstHighlighted = highlightedLines.length > 0 ? Math.min(...highlightedLines) : null;

  // Scroll when the active verdict changes, not when its evidence refetches.
  const scrolledForCode = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (activeConstraintCode === scrolledForCode.current) return;
    scrolledForCode.current = activeConstraintCode;
    if (firstHighlighted !== null) scrollLineIntoView(containerRef.current, firstHighlighted);
  }, [activeConstraintCode, firstHighlighted]);

  useEffect(() => {
    if (scrollRequest) scrollLineIntoView(containerRef.current, scrollRequest.line);
  }, [scrollRequest]);

  useEffect(() => {
    if (selectedLines.length === 0) anchorRef.current = null;
  }, [selectedLines.length]);

  const marksByLine = new Map<number, VerdictMark[]>();
  for (const mark of marks) {
    for (const line of new Set(mark.lines)) {
      const list = marksByLine.get(line) ?? [];
      list.push(mark);
      marksByLine.set(line, list);
    }
  }

  const calloutsByLine = new Map<number, EvidenceCallout[]>();
  for (const callout of callouts) {
    const list = calloutsByLine.get(callout.line) ?? [];
    list.push(callout);
    calloutsByLine.set(callout.line, list);
  }

  function handleGutterClick(event: MouseEvent<HTMLButtonElement>, line: number) {
    if (!onSelectionChange) return;
    onSelectionChange(nextSelection(selectedLines, line, anchorRef.current, event.shiftKey));
    anchorRef.current = line;
  }

  return (
    <section
      aria-label="Source code"
      className="overflow-hidden rounded-[6px] border border-border bg-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2 text-xs text-muted">
        <span className="font-mono">
          C++ · {lines.length} {lines.length === 1 ? 'line' : 'lines'}
        </span>
        <div className="flex items-center gap-3">
          {interactive ? (
            <span className="font-mono" aria-live="polite">
              {selectedLines.length > 0
                ? `Lines ${formatLineRanges(selectedLines)}`
                : 'Click line numbers to select evidence, Shift+click for a range'}
            </span>
          ) : null}
          {activeConstraintCode ? (
            <span>
              Evidence for <code className="font-mono text-foreground">{activeConstraintCode}</code>
            </span>
          ) : null}
        </div>
      </div>

      <pre
        ref={containerRef}
        className="overflow-x-auto py-2 font-mono text-[13px] leading-6 [font-variant-ligatures:none]"
      >
        {lines.map((text, index) => {
          const lineNumber = index + 1;
          const isSelected = selectedSet.has(lineNumber);
          const isHighlighted = highlightedSet.has(lineNumber);
          const lineMarks = marksByLine.get(lineNumber) ?? [];
          const lineCallouts = calloutsByLine.get(lineNumber) ?? [];

          const rowClass = isSelected
            ? 'border-l-danger bg-danger-surface'
            : isHighlighted
              ? highlightGutter
              : 'border-l-transparent';

          return (
            <Fragment key={lineNumber}>
              <div data-line={lineNumber} className={['flex border-l-2', rowClass].join(' ')}>
                <span className="flex w-2 shrink-0 items-stretch gap-px py-0.5 pl-0.5">
                  {lineMarks.map((mark) => (
                    <button
                      key={mark.code}
                      type="button"
                      tabIndex={-1}
                      title={mark.code}
                      aria-label={`Show ${mark.code} (line ${lineNumber})`}
                      onClick={() => onSelectVerdict?.(mark.code)}
                      className={[
                        'w-0.5 cursor-pointer rounded-full transition-opacity',
                        TICK_CLASS[mark.kind],
                        mark.code === activeConstraintCode ? 'opacity-100' : 'opacity-50',
                      ].join(' ')}
                    />
                  ))}
                </span>
                {interactive ? (
                  <button
                    type="button"
                    onClick={(event) => handleGutterClick(event, lineNumber)}
                    aria-pressed={isSelected}
                    aria-label={`Toggle line ${lineNumber}`}
                    className={[
                      'group relative w-10 shrink-0 cursor-pointer pr-4 text-right select-none tabular-nums transition-colors',
                      'hover:text-foreground focus-visible:outline-2 focus-visible:outline-warning',
                      isSelected ? 'font-semibold text-danger' : 'text-muted/70',
                    ].join(' ')}
                  >
                    {isSelected ? null : (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 text-muted opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                      >
                        +
                      </span>
                    )}
                    {lineNumber}
                  </button>
                ) : (
                  <span className="w-10 shrink-0 pr-4 text-right text-muted/70 select-none tabular-nums">
                    {lineNumber}
                  </span>
                )}
                <code className="pr-4 whitespace-pre">{text || ' '}</code>
              </div>
              {lineCallouts.map((callout, idx) => (
                <div
                  key={`callout-${lineNumber}-${idx}`}
                  className={[
                    'my-1 mr-4 ml-12 border-l-2 bg-surface-muted px-3 py-1.5 font-sans text-xs leading-5 whitespace-normal',
                    CALLOUT_BORDER[highlightVerdict],
                  ].join(' ')}
                >
                  {activeConstraintCode ? (
                    <code className="mr-2 font-mono font-semibold text-foreground">
                      {activeConstraintCode}
                    </code>
                  ) : null}
                  <span className="text-foreground">{callout.text}</span>
                  {calloutSource ? (
                    <span className="ml-2 font-mono text-[11px] text-muted">{calloutSource}</span>
                  ) : null}
                </div>
              ))}
            </Fragment>
          );
        })}
      </pre>
    </section>
  );
}
