import { VERDICT_META, type VerdictKind } from './domain';

export interface CodeViewerProps {
  code: string;
  highlightedLines?: number[];
  highlightVerdict?: VerdictKind;
  activeConstraintCode?: string;
  selectable?: boolean;
  selectedLines?: number[];
  onToggleLine?: (line: number) => void;
}

export function CodeViewer({
  code,
  highlightedLines = [],
  highlightVerdict = 'violation',
  activeConstraintCode,
  selectable = false,
  selectedLines = [],
  onToggleLine,
}: CodeViewerProps) {
  const lines = code.split('\n');
  const highlightedSet = new Set(highlightedLines);
  const selectedSet = new Set(selectedLines);
  const highlightGutter = VERDICT_META[highlightVerdict].gutterClass;

  return (
    <section
      aria-label="Source code"
      className="overflow-hidden rounded-[6px] border border-border bg-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2 text-xs text-muted">
        <span className="font-mono">
          main.cpp · {lines.length} {lines.length === 1 ? 'line' : 'lines'}
        </span>
        <div className="flex items-center gap-3">
          {selectable ? (
            <span>
              {selectedLines.length > 0
                ? `Selected: ${selectedLines.join(', ')}`
                : 'Click line numbers to select evidence'}
            </span>
          ) : null}
          {activeConstraintCode ? (
            <span>
              Evidence for <code className="font-mono text-foreground">{activeConstraintCode}</code>
            </span>
          ) : null}
        </div>
      </div>

      <pre className="overflow-x-auto py-2 font-mono text-[13px] leading-6 [font-variant-ligatures:none]">
        {lines.map((text, index) => {
          const lineNumber = index + 1;
          const isSelected = selectedSet.has(lineNumber);
          const isHighlighted = highlightedSet.has(lineNumber);

          const rowClass = isSelected
            ? 'border-l-danger bg-danger-surface'
            : isHighlighted
              ? highlightGutter
              : 'border-l-transparent';

          return (
            <div key={lineNumber} className={['flex border-l-2', rowClass].join(' ')}>
              {selectable && onToggleLine ? (
                <button
                  type="button"
                  onClick={() => onToggleLine(lineNumber)}
                  aria-pressed={isSelected}
                  aria-label={`Toggle line ${lineNumber}`}
                  className={[
                    'w-12 shrink-0 cursor-pointer pr-4 text-right select-none tabular-nums transition-colors',
                    'hover:text-foreground focus-visible:outline-2 focus-visible:outline-warning',
                    isSelected ? 'font-semibold text-danger' : 'text-muted/70',
                  ].join(' ')}
                >
                  {lineNumber}
                </button>
              ) : (
                <span className="w-12 shrink-0 pr-4 text-right text-muted/70 select-none tabular-nums">
                  {lineNumber}
                </span>
              )}
              <code className="pr-4 whitespace-pre">{text || ' '}</code>
            </div>
          );
        })}
      </pre>
    </section>
  );
}
