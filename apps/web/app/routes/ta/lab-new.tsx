import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronDown, ChevronRight, FileUp, Plus, Trash2 } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Field, FieldError, FieldLabel, Input, Textarea } from '~/components/ui/field';
import { NumberInput } from '~/components/ui/number-input';
import { PageHeader } from '~/components/ui/page-header';
import { ProblemAlert } from '~/components/ui/problem-alert';
import { Tabs, TabsList, TabsPanel, TabsTab } from '~/components/ui/tabs';
import { DeadlinePicker } from './_components/deadline-picker';
import { toRfc3339Local } from './_components/domain';
import {
  defaultDeadlineLocal,
  nextConstraintCode,
  pairTestFiles,
  sumDeductions,
} from './_components/lab-authoring';
import { MarkdownPreview } from './_components/markdown-preview';

interface ConstraintDraft {
  id: string;
  code: string;
  text: string;
  deduction: string;
}

interface TestDraft {
  id: string;
  label?: string;
  input: string;
  expectedOutput: string;
  collapsed?: boolean;
}

const CONSTRAINT_PRESETS = [
  {
    code: 'NO_STD_SORT',
    text: 'Do not call std::sort or std::stable_sort.',
    deduction: '3',
  },
  {
    code: 'NO_GLOBALS',
    text: 'Do not use mutable global variables or arrays.',
    deduction: '2',
  },
] as const;

function lineSummary(text: string): string {
  if (!text) return 'empty';
  const count = text.split('\n').length;
  return `${count} ${count === 1 ? 'line' : 'lines'}`;
}

export default function TaLabNewPage() {
  const { classId = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const nextId = useRef(2);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [statement, setStatement] = useState('');
  const [deadline, setDeadline] = useState(() => defaultDeadlineLocal(7));
  const [timeLimitMs, setTimeLimitMs] = useState<number | null>(1000);
  const [memoryLimitMb, setMemoryLimitMb] = useState<number | null>(256);
  const [constraints, setConstraints] = useState<ConstraintDraft[]>([
    { id: 'c-1', code: '', text: '', deduction: '2' },
  ]);
  const [tests, setTests] = useState<TestDraft[]>([{ id: 't-1', input: '', expectedOutput: '' }]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{
    pairedCount: number;
    unmatched: string[];
  } | null>(null);
  const [problemError, setProblemError] = useState<ApiProblemError | null>(null);

  const createLabMutation = $api.useMutation('post', '/v1/classes/{classId}/labs');

  function makeId(prefix: string): string {
    const id = nextId.current;
    nextId.current += 1;
    return `${prefix}-${id}`;
  }

  function addConstraint() {
    setConstraints((prev) => [...prev, { id: makeId('c'), code: '', text: '', deduction: '1' }]);
  }

  function applyConstraintPreset(preset: (typeof CONSTRAINT_PRESETS)[number]) {
    setConstraints((prev) => {
      const hasBlankOnly =
        prev.length === 1 && prev[0]!.code.trim() === '' && prev[0]!.text.trim() === '';
      const entry: ConstraintDraft = {
        id: hasBlankOnly ? prev[0]!.id : makeId('c'),
        code: preset.code,
        text: preset.text,
        deduction: preset.deduction,
      };
      return hasBlankOnly ? [entry] : [...prev, entry];
    });
  }

  function removeConstraint(id: string) {
    setConstraints((prev) => (prev.length > 1 ? prev.filter((item) => item.id !== id) : prev));
  }

  function updateConstraint(id: string, patch: Partial<Omit<ConstraintDraft, 'id'>>) {
    setConstraints((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function addTest() {
    setTests((prev) => [...prev, { id: makeId('t'), input: '', expectedOutput: '' }]);
  }

  function removeTest(id: string) {
    setTests((prev) => (prev.length > 1 ? prev.filter((item) => item.id !== id) : prev));
  }

  function updateTest(id: string, patch: Partial<Omit<TestDraft, 'id'>>) {
    setTests((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  async function importFileList(fileList: FileList | File[]) {
    const entries = await Promise.all(
      Array.from(fileList).map(async (file) => ({
        name: file.name,
        content: await file.text(),
      })),
    );
    const { paired, unmatched } = pairTestFiles(entries);
    setImportFeedback({ pairedCount: paired.length, unmatched });

    if (paired.length === 0) return;

    const shouldCollapse = paired.length > 3;
    const imported: TestDraft[] = paired.map((item) => ({
      id: makeId('t'),
      label: item.label,
      input: item.input,
      expectedOutput: item.expectedOutput,
      collapsed: shouldCollapse,
    }));

    setTests((prev) => {
      const isSingleBlank =
        prev.length === 1 && prev[0]!.input === '' && prev[0]!.expectedOutput === '';
      return isSingleBlank ? imported : [...prev, ...imported];
    });
  }

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files && event.target.files.length > 0) {
      void importFileList(event.target.files);
      event.target.value = '';
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDraggingFiles(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      void importFileList(event.dataTransfer.files);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblemError(null);

    try {
      const created = await createLabMutation.mutateAsync({
        params: { path: { classId } },
        body: {
          title: title.trim(),
          statement,
          deadline: toRfc3339Local(deadline),
          timeLimitMs: timeLimitMs ?? 1000,
          memoryLimitMb: memoryLimitMb ?? 256,
          constraints: constraints.map((item) => ({
            code: item.code.trim(),
            text: item.text.trim(),
            deduction: Number(item.deduction),
          })),
          tests: tests.map((item) => ({
            input: item.input,
            expectedOutput: item.expectedOutput,
          })),
        },
      });

      await queryClient.invalidateQueries({ queryKey: ['get', '/v1/classes/{classId}/labs'] });
      if (created.id) {
        await navigate(`/ta/labs/${created.id}`);
      } else {
        await navigate(`/ta/classes/${classId}`);
      }
    } catch (err) {
      setProblemError(toApiProblemError(err, 400));
    }
  }

  const fieldErrors = problemError?.fieldErrors() ?? {};
  const deductionSummary = sumDeductions(constraints);
  const nextSuggestedCode = nextConstraintCode(constraints.map((c) => c.code));

  return (
    <div className="space-y-6">
      <Link
        to={`/ta/classes/${classId}`}
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back to class
      </Link>

      <PageHeader
        title="New lab"
        description="Author the problem statement, constraint deductions, and hidden judge tests."
      />

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]"
        noValidate
      >
        <div className="space-y-6">
          <ProblemAlert error={problemError} />

          <Card>
            <CardHeader>
              <CardTitle>Problem statement</CardTitle>
              <CardDescription>Supports Markdown headings, lists, and code blocks.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Field name="title" invalid={Boolean(fieldErrors.title)}>
                <FieldLabel>Title</FieldLabel>
                <Input
                  placeholder="Lab 02 — Merge Sort"
                  value={title}
                  onValueChange={setTitle}
                  required
                />
                {fieldErrors.title ? <FieldError>{fieldErrors.title}</FieldError> : null}
              </Field>

              <Tabs defaultValue="write">
                <TabsList aria-label="Statement editor">
                  <TabsTab value="write">Write</TabsTab>
                  <TabsTab value="preview">Preview</TabsTab>
                </TabsList>
                <TabsPanel value="write">
                  <Field name="statement" invalid={Boolean(fieldErrors.statement)}>
                    <FieldLabel>Problem statement</FieldLabel>
                    <Textarea
                      placeholder="Read `n` integers and output them in non-decreasing order without calling `std::sort`."
                      value={statement}
                      onValueChange={setStatement}
                      rows={7}
                      className="min-h-40 font-mono text-xs"
                      required
                    />
                    {fieldErrors.statement ? (
                      <FieldError>{fieldErrors.statement}</FieldError>
                    ) : null}
                  </Field>
                </TabsPanel>
                <TabsPanel value="preview">
                  <MarkdownPreview source={statement} />
                </TabsPanel>
              </Tabs>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <CardTitle>Constraints</CardTitle>
                  <Badge tone={deductionSummary.exceedsTen ? 'warning' : 'neutral'}>
                    <span className="font-mono tabular-nums">
                      {deductionSummary.total} / 10 pts
                    </span>
                  </Badge>
                </div>
                <CardDescription>
                  Rules checked on Accepted submissions with integer deductions (0–10).
                </CardDescription>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={addConstraint}>
                <Plus className="size-3.5" aria-hidden="true" />
                Add constraint
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted">Quick add:</span>
                {CONSTRAINT_PRESETS.map((preset) => (
                  <button
                    key={preset.code}
                    type="button"
                    onClick={() => applyConstraintPreset(preset)}
                    className="cursor-pointer rounded-[4px] border border-border-strong bg-background px-2 py-1 font-mono text-xs text-foreground transition hover:bg-surface-muted"
                  >
                    + {preset.code} (-{preset.deduction})
                  </button>
                ))}
              </div>

              {fieldErrors.constraints ? (
                <p className="text-xs font-medium text-danger">{fieldErrors.constraints}</p>
              ) : null}

              {constraints.map((item, idx) => {
                const codeErr = fieldErrors[`constraints/${idx}/code`];
                const textErr = fieldErrors[`constraints/${idx}/text`];
                const deductionErr = fieldErrors[`constraints/${idx}/deduction`];
                return (
                  <div
                    key={item.id}
                    className="grid gap-3 rounded-[5px] border border-border bg-background/50 p-4 sm:grid-cols-[11rem_minmax(0,1fr)_7.5rem_auto]"
                  >
                    <Field name={`constraints-${idx}-code`} invalid={Boolean(codeErr)}>
                      <FieldLabel>Code</FieldLabel>
                      <Input
                        className="font-mono"
                        placeholder={idx === 0 ? 'NO_STD_SORT' : nextSuggestedCode}
                        value={item.code}
                        onValueChange={(value) => updateConstraint(item.id, { code: value })}
                        required
                      />
                      {codeErr ? <FieldError>{codeErr}</FieldError> : null}
                    </Field>

                    <Field name={`constraints-${idx}-text`} invalid={Boolean(textErr)}>
                      <FieldLabel>Description</FieldLabel>
                      <Input
                        placeholder="Do not call std::sort or std::stable_sort."
                        value={item.text}
                        onValueChange={(value) => updateConstraint(item.id, { text: value })}
                        required
                      />
                      {textErr ? <FieldError>{textErr}</FieldError> : null}
                    </Field>

                    <Field name={`constraints-${idx}-deduction`} invalid={Boolean(deductionErr)}>
                      <FieldLabel>Deduction</FieldLabel>
                      <NumberInput
                        min={0}
                        max={10}
                        step={1}
                        value={item.deduction === '' ? null : Number(item.deduction)}
                        onValueChange={(value) =>
                          updateConstraint(item.id, {
                            deduction: value === null ? '' : String(value),
                          })
                        }
                        required
                      />
                      {deductionErr ? <FieldError>{deductionErr}</FieldError> : null}
                    </Field>

                    <div className="flex items-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove constraint ${idx + 1}`}
                        disabled={constraints.length <= 1}
                        onClick={() => removeConstraint(item.id)}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <CardTitle>Test cases</CardTitle>
                  <Badge tone="neutral">
                    <span className="font-mono tabular-nums">{tests.length}</span>
                  </Badge>
                </div>
                <CardDescription>
                  Hidden stdin/stdout tests used by the sandbox judge.
                </CardDescription>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={addTest}>
                <Plus className="size-3.5" aria-hidden="true" />
                Add test case
              </Button>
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
                  <span>
                    Drop <code className="font-mono text-foreground">.in</code> /{' '}
                    <code className="font-mono text-foreground">.out</code> files to pair
                    automatically (e.g. <code className="font-mono">01.in</code> +{' '}
                    <code className="font-mono">01.out</code>).
                  </span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".in,.out"
                  multiple
                  aria-label="Import .in and .out test files"
                  onChange={handleFileInputChange}
                  className="sr-only"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Choose files
                </Button>
              </div>

              {importFeedback ? (
                <div
                  role="status"
                  className="rounded-[5px] border border-border bg-surface-muted/50 px-3.5 py-2 text-xs text-foreground"
                >
                  Imported{' '}
                  <span className="font-mono font-medium">{importFeedback.pairedCount}</span>{' '}
                  {importFeedback.pairedCount === 1 ? 'test pair' : 'test pairs'}.
                  {importFeedback.unmatched.length > 0 ? (
                    <span className="ml-1 text-warning">
                      Unmatched: {importFeedback.unmatched.join(', ')}
                    </span>
                  ) : null}
                </div>
              ) : null}

              {fieldErrors.tests ? (
                <p className="text-xs font-medium text-danger">{fieldErrors.tests}</p>
              ) : null}

              <div className="space-y-3">
                {tests.map((item, idx) => {
                  const inputErr = fieldErrors[`tests/${idx}/input`];
                  const outputErr = fieldErrors[`tests/${idx}/expectedOutput`];
                  const isCollapsed = Boolean(item.collapsed) && !inputErr && !outputErr;
                  return (
                    <div
                      key={item.id}
                      className="rounded-[5px] border border-border bg-background/50"
                    >
                      <div className="flex items-center justify-between gap-2 px-3 py-2">
                        <button
                          type="button"
                          onClick={() => updateTest(item.id, { collapsed: !isCollapsed })}
                          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-foreground hover:text-foreground/80"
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
                          <span className="font-mono text-[11px] font-normal text-muted">
                            (in: {lineSummary(item.input)}, out: {lineSummary(item.expectedOutput)})
                          </span>
                        </button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove test case ${idx + 1}`}
                          disabled={tests.length <= 1}
                          onClick={() => removeTest(item.id)}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      </div>

                      {!isCollapsed ? (
                        <div className="grid gap-3 border-t border-border p-4 sm:grid-cols-2">
                          <Field name={`tests-${idx}-input`} invalid={Boolean(inputErr)}>
                            <FieldLabel>Input #{idx + 1}</FieldLabel>
                            <Textarea
                              className="min-h-20 font-mono text-xs"
                              placeholder={'3\n3 1 2'}
                              value={item.input}
                              onValueChange={(value) => updateTest(item.id, { input: value })}
                              rows={3}
                            />
                            {inputErr ? <FieldError>{inputErr}</FieldError> : null}
                          </Field>

                          <Field name={`tests-${idx}-expectedOutput`} invalid={Boolean(outputErr)}>
                            <FieldLabel>Expected output #{idx + 1}</FieldLabel>
                            <Textarea
                              className="min-h-20 font-mono text-xs"
                              placeholder="1 2 3"
                              value={item.expectedOutput}
                              onValueChange={(value) =>
                                updateTest(item.id, { expectedOutput: value })
                              }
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
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Schedule &amp; limits</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <DeadlinePicker
                value={deadline}
                onChange={setDeadline}
                error={fieldErrors.deadline}
              />

              <div className="grid grid-cols-2 gap-3">
                <Field name="timeLimitMs" invalid={Boolean(fieldErrors.timeLimitMs)}>
                  <FieldLabel>Time (ms)</FieldLabel>
                  <NumberInput
                    min={1000}
                    max={5000}
                    step={500}
                    value={timeLimitMs}
                    onValueChange={setTimeLimitMs}
                  />
                  {fieldErrors.timeLimitMs ? (
                    <FieldError>{fieldErrors.timeLimitMs}</FieldError>
                  ) : null}
                </Field>

                <Field name="memoryLimitMb" invalid={Boolean(fieldErrors.memoryLimitMb)}>
                  <FieldLabel>Memory (MB)</FieldLabel>
                  <NumberInput
                    min={64}
                    max={512}
                    step={64}
                    value={memoryLimitMb}
                    onValueChange={setMemoryLimitMb}
                  />
                  {fieldErrors.memoryLimitMb ? (
                    <FieldError>{fieldErrors.memoryLimitMb}</FieldError>
                  ) : null}
                </Field>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <dt className="text-muted">Constraints</dt>
                  <dd className="font-mono font-medium text-foreground tabular-nums">
                    {constraints.length}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-muted">Max deduction</dt>
                  <dd
                    className={[
                      'font-mono font-medium tabular-nums',
                      deductionSummary.exceedsTen ? 'text-warning' : 'text-foreground',
                    ].join(' ')}
                  >
                    {deductionSummary.total} / 10 pts
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-muted">Test cases</dt>
                  <dd className="font-mono font-medium text-foreground tabular-nums">
                    {tests.length}
                  </dd>
                </div>
              </dl>

              {deductionSummary.exceedsTen ? (
                <p className="rounded-[4px] border border-warning/30 border-l-2 border-l-warning bg-warning-surface px-2.5 py-2 text-xs text-foreground">
                  Total deductions exceed 10 pts. Final student scores floor at 0.
                </p>
              ) : null}

              <div className="flex flex-col gap-2 pt-1">
                <Button type="submit" className="w-full" disabled={createLabMutation.isPending}>
                  {createLabMutation.isPending ? 'Creating lab…' : 'Create lab'}
                </Button>
                <Link
                  to={`/ta/classes/${classId}`}
                  className="inline-flex h-9 items-center justify-center rounded-[5px] px-4 text-sm font-medium text-muted transition hover:bg-surface-muted hover:text-foreground"
                >
                  Cancel
                </Link>
              </div>
            </CardContent>
          </Card>
        </aside>
      </form>
    </div>
  );
}
