import { Toolbar, ToolbarButton, ToolbarSeparator } from '@ui-sdk/react/toolbar';
import { Bold, Code, Code2, Heading2, Italic, List, ListOrdered, Quote } from 'lucide-react';
import { useLayoutEffect, useRef, type ComponentType } from 'react';
import { Textarea } from './field';
import { applyMarkdownFormat, type MarkdownFormat } from './markdown-format';

export interface MarkdownEditorProps {
  value: string;
  onValueChange: (markdown: string) => void;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  invalid?: boolean;
  placeholder?: string;
  className?: string;
}

const TOOLS: ReadonlyArray<{
  format: MarkdownFormat;
  label: string;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  separatorBefore?: boolean;
}> = [
  { format: 'heading', label: 'Heading', icon: Heading2 },
  { format: 'bold', label: 'Bold', icon: Bold },
  { format: 'italic', label: 'Italic', icon: Italic },
  { format: 'code', label: 'Inline code', icon: Code },
  { format: 'codeBlock', label: 'Code block', icon: Code2 },
  { format: 'bulletList', label: 'Bullet list', icon: List, separatorBefore: true },
  { format: 'orderedList', label: 'Numbered list', icon: ListOrdered },
  { format: 'quote', label: 'Quote', icon: Quote },
];

/**
 * A plain Markdown textarea. The toolbar only inserts Markdown syntax, so the text the author
 * sees is exactly the text that is sent.
 */
export function MarkdownEditor({
  value,
  onValueChange,
  ariaLabel = 'Markdown editor',
  ariaLabelledBy,
  invalid = false,
  placeholder,
  className = '',
}: MarkdownEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pendingSelection = useRef<[number, number] | null>(null);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    const selection = pendingSelection.current;
    if (!textarea || !selection) return;
    pendingSelection.current = null;
    textarea.focus();
    textarea.setSelectionRange(selection[0], selection[1]);
  }, [value]);

  const format = (kind: MarkdownFormat) => {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? value.length;
    const end = textarea?.selectionEnd ?? value.length;
    const edit = applyMarkdownFormat(value, start, end, kind);
    pendingSelection.current = [edit.selectionStart, edit.selectionEnd];
    onValueChange(edit.value);
  };

  return (
    <div
      data-invalid={invalid ? '' : undefined}
      className={[
        'overflow-hidden rounded-[5px] border bg-background transition focus-within:border-warning',
        invalid ? 'border-danger' : 'border-border-strong',
      ].join(' ')}
    >
      <Toolbar
        aria-label="Formatting"
        className="flex flex-wrap items-center gap-0.5 border-b border-border bg-surface-muted/40 px-2 py-1.5"
      >
        {TOOLS.map(({ format: kind, label, icon: Icon, separatorBefore }) => [
          separatorBefore ? (
            <ToolbarSeparator key={`${kind}-sep`} className="mx-1 h-4 w-px bg-border" />
          ) : null,
          <ToolbarButton
            key={kind}
            aria-label={label}
            title={label}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => format(kind)}
            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-[4px] text-muted transition hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-warning"
          >
            <Icon className="size-3.5" aria-hidden />
          </ToolbarButton>,
        ])}
      </Toolbar>
      <Textarea
        ref={textareaRef}
        value={value}
        onValueChange={onValueChange}
        placeholder={placeholder}
        spellCheck={false}
        {...(ariaLabelledBy ? { 'aria-labelledby': ariaLabelledBy } : { 'aria-label': ariaLabel })}
        aria-invalid={invalid || undefined}
        className={[
          'min-h-44 rounded-none border-0 px-3.5 py-3 font-mono text-[13px]',
          className,
        ].join(' ')}
      />
    </div>
  );
}
