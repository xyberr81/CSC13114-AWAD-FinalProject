export type MarkdownFormat =
  'heading' | 'bold' | 'italic' | 'code' | 'codeBlock' | 'bulletList' | 'orderedList' | 'quote';

export interface MarkdownEdit {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

const INLINE_MARKERS = { bold: '**', italic: '_', code: '`' } as const;

const LINE_PREFIXES = {
  heading: () => '## ',
  bulletList: () => '- ',
  orderedList: (index: number) => `${index + 1}. `,
  quote: () => '> ',
} as const;

/**
 * Inserts raw Markdown syntax around a textarea selection. The result is plain text: what the
 * author sees in the textarea is exactly what is sent and stored.
 */
export function applyMarkdownFormat(
  value: string,
  start: number,
  end: number,
  format: MarkdownFormat,
): MarkdownEdit {
  if (format === 'bold' || format === 'italic' || format === 'code') {
    const marker = INLINE_MARKERS[format];
    const selected = value.slice(start, end);
    return {
      value: value.slice(0, start) + marker + selected + marker + value.slice(end),
      selectionStart: start + marker.length,
      selectionEnd: end + marker.length,
    };
  }

  // lastIndexOf clamps a negative fromIndex to 0, so at start 0 it would find a leading '\n'.
  const lineStart = start === 0 ? 0 : value.lastIndexOf('\n', start - 1) + 1;
  const nextBreak = value.indexOf('\n', Math.max(end, start));
  const lineEnd = nextBreak === -1 ? value.length : nextBreak;
  const block = value.slice(lineStart, lineEnd);

  let replacement: string;
  if (format === 'codeBlock') {
    replacement = `\`\`\`\n${block}\n\`\`\``;
  } else {
    const prefix = LINE_PREFIXES[format];
    replacement = block
      .split('\n')
      .map((line, index) => prefix(index) + line)
      .join('\n');
  }

  const fence = format === 'codeBlock' ? '```\n'.length : 0;
  return {
    value: value.slice(0, lineStart) + replacement + value.slice(lineEnd),
    selectionStart: lineStart + fence,
    selectionEnd: lineStart + replacement.length - fence,
  };
}
