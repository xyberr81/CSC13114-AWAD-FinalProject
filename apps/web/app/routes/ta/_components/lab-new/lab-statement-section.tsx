import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { Field, FieldError, FieldLabel, Input } from '~/components/ui/field';
import { MarkdownEditor } from '~/components/ui/markdown-editor';
import { MarkdownView } from '~/components/ui/markdown-view';
import { Tabs, TabsList, TabsPanel, TabsTab } from '~/components/ui/tabs';
import { formatDateTime, toRfc3339Local } from '../shared/domain';
import type { ConstraintDraft } from './lab-constraints-section';

/** Field labels read at 13px here; `!` beats the shared FieldLabel's text-xs. */
export const LABEL_CLASS = 'text-[13px]!';
/** Section titles read at 17px; `!` beats the shared CardTitle's text-base. */
export const SECTION_TITLE_CLASS = 'text-[17px]! font-semibold';

export type StatementTab = 'write' | 'preview';

interface LabStatementSectionProps {
  title: string;
  onTitleChange: (value: string) => void;
  statement: string;
  onStatementChange: (value: string) => void;
  tab: StatementTab;
  onTabChange: (tab: StatementTab) => void;
  titleError?: string;
  statementError?: string;
  /** Shown in the student preview only. */
  deadline: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  constraints: readonly ConstraintDraft[];
}

export function LabStatementSection({
  title,
  onTitleChange,
  statement,
  onStatementChange,
  tab,
  onTabChange,
  titleError,
  statementError,
  deadline,
  timeLimitMs,
  memoryLimitMb,
  constraints,
}: LabStatementSectionProps) {
  return (
    <Card id="section-statement" className="scroll-mt-20">
      <CardHeader>
        <CardTitle className={SECTION_TITLE_CLASS}>Problem statement</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Field name="title" invalid={Boolean(titleError)}>
          <FieldLabel className={LABEL_CLASS}>Title</FieldLabel>
          <Input
            placeholder="Lab 02 — Merge Sort"
            value={title}
            onValueChange={onTitleChange}
            required
          />
          {titleError ? <FieldError>{titleError}</FieldError> : null}
        </Field>

        <Tabs value={tab} onValueChange={(next) => onTabChange(next as StatementTab)}>
          <TabsList aria-label="Statement view" className="w-full border-b border-border">
            <TabsTab value="write">Write</TabsTab>
            <TabsTab value="preview">Preview as student</TabsTab>
          </TabsList>

          <TabsPanel value="write" keepMounted className="pt-3">
            <div className="flex flex-col gap-1.5">
              <span id="statement-label" className="sr-only">
                Problem statement (Markdown)
              </span>
              <MarkdownEditor
                ariaLabelledBy="statement-label"
                value={statement}
                onValueChange={onStatementChange}
                invalid={Boolean(statementError)}
                placeholder="Write the problem statement in Markdown: ## for headings, `code` for inline code, - for lists…"
                className="min-h-[160px] sm:min-h-[200px]"
              />
              {statementError ? (
                <p className="text-xs font-medium text-danger">{statementError}</p>
              ) : null}
            </div>
          </TabsPanel>

          <TabsPanel value="preview" className="pt-3">
            <article className="space-y-4">
              <div className="space-y-1">
                <p className="text-base font-semibold tracking-tight text-foreground">
                  {title.trim() || 'Untitled lab'}
                </p>
                <p className="font-mono text-xs text-muted tabular-nums">
                  Due {formatDateTime(toRfc3339Local(deadline))} · {timeLimitMs} ms ·{' '}
                  {memoryLimitMb} MB
                </p>
              </div>
              {statement.trim() ? (
                <MarkdownView source={statement} />
              ) : (
                <div className="rounded-[5px] border border-dashed border-border bg-background px-4 py-8 text-center text-xs text-muted">
                  Nothing to preview yet. Write a problem statement in Markdown.
                </div>
              )}
              <div className="space-y-2 border-t border-border pt-4">
                <p className="text-sm font-semibold text-foreground">Constraints</p>
                <ul className="space-y-1.5 text-sm text-foreground">
                  {constraints.map((item) => (
                    <li key={item.id} className="flex items-baseline gap-2">
                      <code className="font-mono text-xs tabular-nums">
                        {item.code.trim() || '—'}
                      </code>
                      <span className="flex-1">{item.text.trim() || '—'}</span>
                      <span className="font-mono text-xs text-muted tabular-nums">
                        −{item.deduction || 0} pts
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="text-xs text-muted">Students do not see the test cases.</p>
            </article>
          </TabsPanel>
        </Tabs>
      </CardContent>
    </Card>
  );
}
