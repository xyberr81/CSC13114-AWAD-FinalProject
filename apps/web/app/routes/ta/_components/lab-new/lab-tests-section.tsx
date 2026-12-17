import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { ChevronDown, ChevronRight, FileUp, FolderUp, Plus, Trash2 } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { Field, FieldError, FieldLabel, Textarea } from '~/components/ui/field';
import {
  LAB_LIMITS,
  expectedOutputWarnings,
  formatBytes,
  readDroppedFiles,
  textStats,
} from './lab-authoring';
import { LABEL_CLASS, SECTION_TITLE_CLASS } from './lab-statement-section';

export interface TestDraft {
  id: string;
  label?: string;
  input: string;
  expectedOutput: string;
  collapsed?: boolean;
}

export type TestPatch = Partial<Omit<TestDraft, 'id'>>;

export type ImportMode = 'append' | 'replace';

export interface ImportFeedback {
  pairedCount: number;
  unmatched: string[];
  duplicates: string[];
  replaced: boolean;
  total: number;
}

const SEGMENT_ITEM_CLASS =
  'h-6 cursor-pointer rounded-[4px] px-2 text-xs font-medium text-muted transition hover:text-foreground focus-visible:outline-2 focus-visible:outline-warning data-checked:bg-surface-muted data-checked:text-foreground';
const TEST_TEXTAREA_CLASS = 'min-h-20 max-h-64 resize-y font-mono text-xs [field-sizing:content]';

export function hasTestContent(test: { input: string; expectedOutput: string }): boolean {
  return test.input !== '' || test.expectedOutput !== '';
}

function describeText(text: string): string {
  const { lines, bytes } = textStats(text);
  if (bytes === 0) return 'empty';
  const size = bytes < 1024 ? `${bytes} B` : formatBytes(bytes);
  return `${lines} ${lines === 1 ? 'line' : 'lines'} · ${size}`;
}

interface LabTestsSectionProps {
  tests: readonly TestDraft[];
  fieldErrors: Readonly<Record<string, string>>;
  importFeedback: ImportFeedback | null;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onRemoveAll: () => void;
  onSetAllCollapsed: (collapsed: boolean) => void;
  onUpdate: (id: string, patch: TestPatch) => void;
  onCopyAsExample: (index: number) => void;
  onImportFiles: (files: FileList | File[], mode: ImportMode) => void;
}

export function LabTestsSection({
  tests,
  fieldErrors,
  importFeedback,
  onAdd,
  onRemove,
  onRemoveAll,
  onSetAllCollapsed,
  onUpdate,
  onCopyAsExample,
  onImportFiles,
}: LabTestsSectionProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [importMode, setImportMode] = useState<ImportMode>('append');

  const hasAnyTestContent = tests.some(hasTestContent);
  const allCollapsed = tests.every((item) => item.collapsed);

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files && event.target.files.length > 0) {
      onImportFiles(event.target.files, importMode);
      event.target.value = '';
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDraggingFiles(false);
    void readDroppedFiles(event.dataTransfer).then((files) => {
      if (files.length > 0) onImportFiles(files, importMode);
    });
  }

  return (
    <Card id="section-tests" className="scroll-mt-20">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <CardTitle className={SECTION_TITLE_CLASS}>Test cases</CardTitle>
          <span
            className={[
              'font-mono text-xs tabular-nums',
              tests.length > LAB_LIMITS.testsMax ? 'text-danger' : 'text-muted',
            ].join(' ')}
          >
            {tests.length} / {LAB_LIMITS.testsMax}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {tests.length > 1 ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onSetAllCollapsed(!allCollapsed)}
              >
                {allCollapsed ? 'Expand all' : 'Collapse all'}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={onRemoveAll}>
                Remove all
              </Button>
            </>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onAdd}
            disabled={tests.length >= LAB_LIMITS.testsMax}
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Add test case
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setIsDraggingFiles(true);
          }}
          onDragLeave={() => setIsDraggingFiles(false)}
          onDrop={handleDrop}
          className={[
            'flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-dashed px-4 py-3 text-xs transition',
            isDraggingFiles
              ? 'border-warning bg-warning-surface text-foreground'
              : 'border-border-strong bg-background/50 text-muted',
          ].join(' ')}
        >
          <div className="flex items-center gap-2.5">
            <FileUp className="size-4 shrink-0 text-muted" aria-hidden="true" />
            <span className="font-mono">
              <span className="text-foreground">01.in + 01.out</span> ·{' '}
              <span className="text-foreground">input01.txt + output01.txt</span>
            </span>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            aria-label="Import .in and .out test files"
            onChange={handleFileInputChange}
            className="sr-only"
          />
          <input
            ref={(element) => {
              folderInputRef.current = element;
              element?.setAttribute('webkitdirectory', '');
            }}
            type="file"
            multiple
            aria-label="Import a folder of test files"
            onChange={handleFileInputChange}
            className="sr-only"
          />
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              Choose files
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => folderInputRef.current?.click()}
            >
              <FolderUp className="size-3.5" aria-hidden="true" />
              Choose folder
            </Button>
          </div>
        </div>

        {hasAnyTestContent ? (
          <div className="flex items-center gap-2 text-xs text-muted">
            <span id="import-mode-label">When importing</span>
            <SegmentedControl<ImportMode>
              aria-labelledby="import-mode-label"
              value={importMode}
              onValueChange={(value) => setImportMode(value ?? 'append')}
              className="inline-flex rounded-[5px] border border-border-strong p-0.5"
            >
              <SegmentedControlItem value="append" className={SEGMENT_ITEM_CLASS}>
                Append
              </SegmentedControlItem>
              <SegmentedControlItem value="replace" className={SEGMENT_ITEM_CLASS}>
                Replace
              </SegmentedControlItem>
            </SegmentedControl>
          </div>
        ) : null}

        {importFeedback ? <ImportFeedbackStatus feedback={importFeedback} /> : null}

        {fieldErrors.tests ? (
          <p data-invalid="" tabIndex={-1} className="text-xs font-medium text-danger">
            {fieldErrors.tests}
          </p>
        ) : null}

        <div className="divide-y divide-border border-t border-border">
          {tests.map((item, idx) => {
            const inputErr = fieldErrors[`tests/${idx}/input`];
            const outputErr = fieldErrors[`tests/${idx}/expectedOutput`];
            const isCollapsed = Boolean(item.collapsed) && !inputErr && !outputErr;
            const warnings = expectedOutputWarnings(item.expectedOutput);
            return (
              <div key={item.id}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2">
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => onUpdate(item.id, { collapsed: !isCollapsed })}
                    className="order-1 inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-xs font-medium text-foreground hover:text-foreground/80 sm:min-h-8"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="size-3.5 text-muted" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="size-3.5 text-muted" aria-hidden="true" />
                    )}
                    <span className="font-mono">
                      Test #{idx + 1}
                      {item.label ? ` · ${item.label}` : ''}
                    </span>
                  </button>
                  <div className="order-3 flex basis-full flex-wrap gap-x-3 gap-y-0.5 pb-1 sm:order-2 sm:min-w-0 sm:flex-1 sm:basis-auto sm:pb-0">
                    <span className="font-mono text-[11px] text-muted tabular-nums">
                      in {describeText(item.input)} · out {describeText(item.expectedOutput)}
                    </span>
                    {warnings.length > 0 ? (
                      <span className="text-[11px] text-warning">
                        Output: {warnings.join(', ')}
                      </span>
                    ) : null}
                  </div>
                  <div className="order-2 ml-auto flex items-center gap-1 sm:order-3">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-9 sm:min-h-8"
                      aria-label={`Copy as example (test ${idx + 1})`}
                      onClick={() => onCopyAsExample(idx)}
                    >
                      Copy as example
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="min-h-9 min-w-9 sm:min-h-8 sm:min-w-8"
                      aria-label={`Remove test case ${idx + 1}`}
                      disabled={tests.length <= 1}
                      onClick={() => onRemove(item.id)}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                {!isCollapsed ? (
                  <div className="grid gap-3 pb-4 sm:grid-cols-2">
                    <Field name={`tests-${idx}-input`} invalid={Boolean(inputErr)}>
                      <FieldLabel className={LABEL_CLASS}>Input #{idx + 1}</FieldLabel>
                      <Textarea
                        className={TEST_TEXTAREA_CLASS}
                        placeholder={'3\n3 1 2'}
                        value={item.input}
                        onValueChange={(value) => onUpdate(item.id, { input: value })}
                        rows={3}
                      />
                      {inputErr ? <FieldError>{inputErr}</FieldError> : null}
                    </Field>

                    <Field name={`tests-${idx}-expectedOutput`} invalid={Boolean(outputErr)}>
                      <FieldLabel className={LABEL_CLASS}>Expected output #{idx + 1}</FieldLabel>
                      <Textarea
                        className={TEST_TEXTAREA_CLASS}
                        placeholder="1 2 3"
                        value={item.expectedOutput}
                        onValueChange={(value) => onUpdate(item.id, { expectedOutput: value })}
                        rows={3}
                      />
                      {outputErr ? <FieldError>{outputErr}</FieldError> : null}
                    </Field>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function ImportFeedbackStatus({ feedback }: { feedback: ImportFeedback }) {
  return (
    <div
      role="status"
      className="rounded-[5px] border border-border bg-surface-muted/50 px-3.5 py-2 text-xs text-foreground"
    >
      {feedback.replaced ? 'Replaced tests with' : 'Imported'}{' '}
      <span className="font-mono font-medium">{feedback.pairedCount}</span>{' '}
      {feedback.pairedCount === 1 ? 'test pair' : 'test pairs'}.
      {feedback.unmatched.length > 0 ? (
        <span className="ml-1 text-warning">Unmatched: {feedback.unmatched.join(', ')}</span>
      ) : null}
      {feedback.duplicates.length > 0 ? (
        <span className="ml-1 text-warning">
          Duplicate names skipped: {feedback.duplicates.join(', ')}
        </span>
      ) : null}
      {feedback.total > LAB_LIMITS.testsMax ? (
        <span className="ml-1 text-danger">
          {feedback.total} tests is over the limit of {LAB_LIMITS.testsMax}.
        </span>
      ) : null}
    </div>
  );
}
