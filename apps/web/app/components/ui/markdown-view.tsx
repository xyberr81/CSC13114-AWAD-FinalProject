import Markdown, { type Components } from 'react-markdown';

interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
}

const FLOW_PARENTS = new Set(['root', 'blockquote', 'listItem']);

/**
 * Turns raw HTML in the source into literal text. C++ statements are full of `<int>` and
 * `<vector>`, which CommonMark reads as HTML tags; dropping them would change the statement,
 * and rendering them would let a statement inject markup.
 */
function remarkHtmlAsText() {
  const visit = (node: MdNode) => {
    const children = node.children;
    if (!children) return;
    node.children = children.map((child) => {
      if (child.type !== 'html') {
        visit(child);
        return child;
      }
      const text: MdNode = { type: 'text', value: child.value ?? '' };
      return FLOW_PARENTS.has(node.type) ? { type: 'paragraph', children: [text] } : text;
    });
  };
  return (tree: MdNode) => visit(tree);
}

const REMARK_PLUGINS = [remarkHtmlAsText];

const COMPONENTS: Components = {
  h1: ({ children }) => (
    <h1 className="text-base font-semibold tracking-tight text-foreground">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="text-sm font-semibold tracking-tight text-foreground">{children}</h2>
  ),
  h3: ({ children }) => <h3 className="text-sm font-medium text-foreground">{children}</h3>,
  h4: ({ children }) => <h4 className="text-sm font-medium text-foreground">{children}</h4>,
  p: ({ children }) => <p className="text-sm/relaxed text-foreground">{children}</p>,
  strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
  ul: ({ children }) => <ul className="list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ start, children }) => (
    <ol start={start} className="list-decimal space-y-1 pl-5">
      {children}
    </ol>
  ),
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 border-l-border-strong pl-3 text-muted">
      {children}
    </blockquote>
  ),
  a: ({ href, children }) => (
    <a href={href} className="text-foreground underline underline-offset-2">
      {children}
    </a>
  ),
  pre: ({ children }) => (
    <pre className="overflow-x-auto rounded-[5px] border border-border bg-surface p-3 font-mono text-xs leading-5 text-foreground [&_code]:border-0 [&_code]:bg-transparent [&_code]:p-0">
      {children}
    </pre>
  ),
  // A fenced block's text ends with the newline before its closing fence; drop it so the
  // block shows the example's lines and nothing after them.
  code: ({ children }) => (
    <code className="rounded-[4px] border border-border bg-surface-muted px-1 py-0.5 font-mono text-xs text-foreground">
      {typeof children === 'string' ? children.replace(/\n$/, '') : children}
    </code>
  ),
};

/**
 * Renders a lab statement (or any author Markdown) as React elements. Raw HTML is shown as
 * text, never rendered, and react-markdown's default URL filter drops `javascript:` links.
 */
export function MarkdownView({ source, className = '' }: { source: string; className?: string }) {
  return (
    <div className={['space-y-3 text-sm/relaxed text-foreground', className].join(' ')}>
      <Markdown remarkPlugins={REMARK_PLUGINS} components={COMPONENTS}>
        {source}
      </Markdown>
    </div>
  );
}
