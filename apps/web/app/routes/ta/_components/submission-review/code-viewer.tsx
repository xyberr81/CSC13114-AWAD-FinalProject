import { Fragment, useEffect, useRef, type MouseEvent } from 'react';
import { VERDICT_META, codeLines, formatLineRanges, type VerdictKind } from '../shared/domain';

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
  /** The active constraint's rule text, shown in each inline callout instead of the flagged source. */
  calloutRule?: string;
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

/**
 * Scrolls a line into view. With `keepPage`, only the code panel's own scroll position may move:
 * the page stays where the reader left it, so opening a submission never drags the sticky
 * header over the breadcrumb.
 */
function scrollLineIntoView(container: HTMLElement | null, line: number, keepPage = false) {
  const row = container?.querySelector<HTMLElement>(`[data-line="${line}"]`);
  if (!row || typeof row.scrollIntoView !== 'function') return;
  if (keepPage) {
    const { scrollX, scrollY } = window;
    row.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
    if (window.scrollX !== scrollX || window.scrollY !== scrollY) window.scrollTo(scrollX, scrollY);
    return;
  }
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
  calloutRule,
  callouts = [],
  marks = [],
  onSelectVerdict,
  selectable = false,
  selectedLines = [],
  onSelectionChange,
  scrollRequest = null,
}: CodeViewerProps) {
  const lines = codeLines(code);
  const highlightedSet = new Set(highlightedLines);
  const selectedSet = new Set(selectedLines);
  const highlightGutter = VERDICT_META[highlightVerdict].gutterClass;
  const interactive = selectable && Boolean(onSelectionChange);

  const containerRef = useRef<HTMLPreElement>(null);
  const anchorRef = useRef<number | null>(null);
  const firstHighlighted = highlightedLines.length > 0 ? Math.min(...highlightedLines) : null;

  // Scroll when the active verdict changes, not when its evidence refetches. The first verdict
  // shown on mount must not move the page, only a verdict the reader picks may.
  const scrolledForCode = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (activeConstraintCode === scrolledForCode.current) return;
    const initial = scrolledForCode.current === undefined;
    scrolledForCode.current = activeConstraintCode;
    if (firstHighlighted !== null) {
      scrollLineIntoView(containerRef.current, firstHighlighted, initial);
    }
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
      <div className="flex min-h-9 items-center justify-between gap-3 border-b border-border px-4 py-1.5 text-xs whitespace-nowrap text-muted">
        <span className="shrink-0 font-mono">
          C++ · {lines.length} {lines.length === 1 ? 'line' : 'lines'}
        </span>
        <div className="flex min-w-0 items-center gap-3">
          {interactive ? (
            <span
              className={[
                'font-mono',
                selectedLines.length > 0 ? 'font-semibold text-danger' : '',
              ].join(' ')}
              aria-live="polite"
              title="Click line numbers to select evidence, Shift+click for a range"
            >
              {selectedLines.length > 0 ? `Lines ${formatLineRanges(selectedLines)}` : null}
            </span>
          ) : null}
          {activeConstraintCode ? (
            <span className="truncate">
              Evidence for <code className="font-mono text-foreground">{activeConstraintCode}</code>
            </span>
          ) : null}
        </div>
      </div>

      <div className="relative">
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
                : lineMarks.length > 0
                  ? 'border-l-transparent bg-surface-muted/60'
                  : 'border-l-transparent';
            // Evidence that only repeats the flagged line adds nothing under that same line.
            const lineSource = text.trim();
            const calloutNotes = lineCallouts
              .map((callout) => callout.text.trim())
              .filter((note) => note && note !== lineSource);

            return (
              <Fragment key={lineNumber}>
                <div data-line={lineNumber} className={['flex border-l-[3px]', rowClass].join(' ')}>
                  <span className="flex w-3 shrink-0 items-stretch gap-px py-0.5 pl-0.5">
                    {lineMarks
                      // On a highlighted line the row's own bar already marks the active verdict.
                      .filter((mark) => !(isHighlighted && mark.code === activeConstraintCode))
                      .map((mark) => (
                        <button
                          key={mark.code}
                          type="button"
                          tabIndex={-1}
                          title={mark.code}
                          aria-label={`Show ${mark.code} (line ${lineNumber})`}
                          onClick={() => onSelectVerdict?.(mark.code)}
                          className={[
                            'w-[3px] cursor-pointer rounded-full transition-opacity',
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
                {lineCallouts.length > 0 ? (
                  <div
                    className={[
                      'border-l-[3px] py-1 pr-4 pl-[52px] font-sans text-xs leading-5 whitespace-normal',
                      highlightGutter,
                      CALLOUT_BORDER[highlightVerdict],
                    ].join(' ')}
                  >
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-[4px] bg-surface/70 px-2.5 py-1.5">
                      {activeConstraintCode ? (
                        <code className="font-mono font-semibold text-foreground">
                          {activeConstraintCode}
                        </code>
                      ) : null}
                      {calloutRule ? <span className="text-foreground">{calloutRule}</span> : null}
                      {calloutNotes.map((note, idx) => (
                        <span key={idx} className="font-mono text-foreground">
                          {note}
                        </span>
                      ))}
                      {!calloutRule && calloutNotes.length === 0 && lineCallouts[0]?.text ? (
                        <span className="font-mono text-foreground">{lineCallouts[0].text}</span>
                      ) : null}
                      {calloutSource ? (
                        <span className="font-mono text-muted">{calloutSource}</span>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </Fragment>
            );
          })}
        </pre>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-linear-to-l from-surface to-transparent lg:hidden"
        />
      </div>
    </section>
  );
}
