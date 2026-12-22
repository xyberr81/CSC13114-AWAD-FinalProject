// Statements and constraints are plain text where `backticks` mark code, as in the contract's
// examples; render those spans as code and keep everything else as typed.
export function RichText({ text }: { text: string | undefined }) {
  if (!text) return null;
  return text.split(/(`[^`\n]+`)/).map((part, i) =>
    part.length > 2 && part.startsWith('`') && part.endsWith('`') ? (
      <code
        key={i}
        className="rounded-[3px] bg-surface-muted px-1 py-px font-mono text-[0.9em] [font-variant-ligatures:none]"
      >
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    ),
  );
}
