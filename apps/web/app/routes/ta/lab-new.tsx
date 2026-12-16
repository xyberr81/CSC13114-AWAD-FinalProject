import { useQueryClient } from '@tanstack/react-query';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible';
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  FileUp,
  FolderUp,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { $api } from '~/api/client';
import { ApiProblemError, toApiProblemError } from '~/api/problem';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  Textarea,
} from '~/components/ui/field';
import { MarkdownEditor } from '~/components/ui/markdown-editor';
import { NumberInput } from '~/components/ui/number-input';
import { ProblemAlert } from '~/components/ui/problem-alert';
import { Tabs, TabsList, TabsPanel, TabsTab } from '~/components/ui/tabs';
import { DeadlinePicker } from './_components/deadline-picker';
import { formatDateTime, formatDeadlineRelative, toRfc3339Local } from './_components/domain';
import {
  LAB_LIMITS,
  PAYLOAD_LIMIT_BYTES,
  PAYLOAD_WARN_BYTES,
  appendMarkdownBlock,
  defaultDeadlineLocal,
  expectedOutputWarnings,
  formatBytes,
  formatClockTime,
  formatTestAsExample,
  jsonByteSize,
  labDraftStorageKey,
  moveItem,
  nextConstraintCode,
  pairTestFiles,
  parseStoredLabDraft,
  readDroppedFiles,
  sumDeductions,
  testReadiness,
  textStats,
  validateLabDraft,
  type LabDraftValues,
  type StoredLabDraft,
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

type ImportMode = 'append' | 'replace';
type StatementTab = 'write' | 'preview';
type SectionId = 'statement' | 'constraints' | 'tests' | 'deadline';

interface ImportFeedback {
  pairedCount: number;
  unmatched: string[];
  duplicates: string[];
  replaced: boolean;
  total: number;
}

const DEFAULT_TIME_LIMIT_MS = 1000;
const DEFAULT_MEMORY_LIMIT_MB = 256;
const AUTOSAVE_DELAY_MS = 600;
const COLLAPSE_IMPORT_ABOVE = 3;
const LEAVE_MESSAGE = 'Leave this page? Your draft stays saved in this browser.';
const SEGMENT_ITEM_CLASS =
  'h-6 cursor-pointer rounded-[4px] px-2 text-xs font-medium text-muted transition hover:text-foreground focus-visible:outline-2 focus-visible:outline-warning data-checked:bg-surface-muted data-checked:text-foreground';
/** Field labels read at 13px here; `!` beats the shared FieldLabel's text-xs. */
const LABEL_CLASS = 'text-[13px]!';
const RAIL_CARD_HEADER = 'px-4 pt-4 pb-2';
/** Section titles read at 17px; `!` beats the shared CardTitle's text-base. */
const SECTION_TITLE_CLASS = 'text-[17px]! font-semibold';
const FOCUSABLE = 'input:not([type="file"]), textarea, [contenteditable="true"], [tabindex="-1"]';

function hasTestContent(test: { input: string; expectedOutput: string }): boolean {
  return test.input !== '' || test.expectedOutput !== '';
}

function describeText(text: string): string {
  const { lines, bytes } = textStats(text);
  if (bytes === 0) return 'empty';
  const size = bytes < 1024 ? `${bytes} B` : formatBytes(bytes);
  return `${lines} ${lines === 1 ? 'line' : 'lines'} · ${size}`;
}

function toPlainValues(values: LabDraftValues): LabDraftValues {
  return {
    title: values.title,
    statement: values.statement,
    deadline: values.deadline,
    timeLimitMs: values.timeLimitMs,
    memoryLimitMb: values.memoryLimitMb,
    constraints: values.constraints.map(({ code, text, deduction }) => ({ code, text, deduction })),
    tests: values.tests.map(({ input, expectedOutput }) => ({ input, expectedOutput })),
  };
}

function buildPayload(values: LabDraftValues) {
  return {
    title: values.title.trim(),
    statement: values.statement,
    deadline: toRfc3339Local(values.deadline),
    timeLimitMs: values.timeLimitMs ?? DEFAULT_TIME_LIMIT_MS,
    memoryLimitMb: values.memoryLimitMb ?? DEFAULT_MEMORY_LIMIT_MB,
    constraints: values.constraints.map((item) => ({
      code: item.code.trim(),
      text: item.text.trim(),
      deduction: Number(item.deduction),
    })),
    tests: values.tests.map((item) => ({
      input: item.input,
      expectedOutput: item.expectedOutput,
    })),
  };
}

function sectionOf(key: string): SectionId | null {
  if (key === 'title' || key === 'statement') return 'statement';
  if (key.startsWith('constraints')) return 'constraints';
  if (key.startsWith('tests')) return 'tests';
  if (key === 'deadline') return 'deadline';
  return null;
}

function readStoredDraft(key: string): StoredLabDraft | null {
  try {
    return parseStoredLabDraft(window.localStorage.getItem(key));
  } catch {
    return null;
  }
}

function writeStoredDraft(key: string, draft: StoredLabDraft | null) {
  try {
    if (draft) window.localStorage.setItem(key, JSON.stringify(draft));
    else window.localStorage.removeItem(key);
  } catch {
    // Storage full or blocked: autosave is best effort.
  }
}

export default function TaLabNewPage() {
  const { classId = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const nextId = useRef(2);
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const submittedRef = useRef(false);
  const storageKey = labDraftStorageKey(classId);

  const [initialDeadline] = useState(() => defaultDeadlineLocal(7));
  const [title, setTitle] = useState('');
  const [statement, setStatement] = useState('');
  const [deadline, setDeadline] = useState(initialDeadline);
  const [timeLimitMs, setTimeLimitMs] = useState<number | null>(DEFAULT_TIME_LIMIT_MS);
  const [memoryLimitMb, setMemoryLimitMb] = useState<number | null>(DEFAULT_MEMORY_LIMIT_MB);
  const [constraints, setConstraints] = useState<ConstraintDraft[]>([
    { id: 'c-1', code: '', text: '', deduction: '2' },
  ]);
  const [tests, setTests] = useState<TestDraft[]>([{ id: 't-1', input: '', expectedOutput: '' }]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [importMode, setImportMode] = useState<ImportMode>('append');
  const [importFeedback, setImportFeedback] = useState<ImportFeedback | null>(null);
  const [problemError, setProblemError] = useState<ApiProblemError | null>(null);
  const [showClientErrors, setShowClientErrors] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const [statementTab, setStatementTab] = useState<StatementTab>('write');
  const [limitsOpen, setLimitsOpen] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<StoredLabDraft | null>(() =>
    readStoredDraft(storageKey),
  );

  const createLabMutation = $api.useMutation('post', '/v1/classes/{classId}/labs');

  const values = useMemo<LabDraftValues>(
    () => ({ title, statement, deadline, timeLimitMs, memoryLimitMb, constraints, tests }),
    [title, statement, deadline, timeLimitMs, memoryLimitMb, constraints, tests],
  );
  const snapshot = useMemo(() => JSON.stringify(toPlainValues(values)), [values]);
  const initialSnapshot = useMemo(
    () =>
      JSON.stringify({
        title: '',
        statement: '',
        deadline: initialDeadline,
        timeLimitMs: DEFAULT_TIME_LIMIT_MS,
        memoryLimitMb: DEFAULT_MEMORY_LIMIT_MB,
        constraints: [{ code: '', text: '', deduction: '2' }],
        tests: [{ input: '', expectedOutput: '' }],
      } satisfies LabDraftValues),
    [initialDeadline],
  );
  const isDirty = snapshot !== initialSnapshot;

  useEffect(() => {
    if (pendingDraft || submittedRef.current) return;
    const handle = window.setTimeout(() => {
      if (submittedRef.current) return;
      writeStoredDraft(
        storageKey,
        isDirty ? { savedAt: Date.now(), values: JSON.parse(snapshot) as LabDraftValues } : null,
      );
    }, AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(handle);
  }, [snapshot, isDirty, pendingDraft, storageKey]);

  useEffect(() => {
    if (!isDirty) return;
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (submittedRef.current) return;
      event.preventDefault();
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    if (focusRequest === 0) return;
    const first = formRef.current?.querySelector<HTMLElement>('[data-invalid]');
    if (!first) return;
    const target = first.matches(FOCUSABLE)
      ? first
      : (first.querySelector<HTMLElement>(FOCUSABLE) ?? first);
    target.scrollIntoView?.({ block: 'center' });
    target.focus({ preventScroll: true });
  }, [focusRequest]);

  function makeId(prefix: string): string {
    const id = nextId.current;
    nextId.current += 1;
    return `${prefix}-${id}`;
  }

  function restoreDraft() {
    if (!pendingDraft) return;
    const draft = pendingDraft.values;
    setTitle(draft.title);
    setStatement(draft.statement);
    setDeadline(draft.deadline);
    setTimeLimitMs(draft.timeLimitMs);
    setMemoryLimitMb(draft.memoryLimitMb);
    setConstraints(
      draft.constraints.length > 0
        ? draft.constraints.map((item) => ({ id: makeId('c'), ...item }))
        : [{ id: makeId('c'), code: '', text: '', deduction: '2' }],
    );
    const collapse = draft.tests.length > COLLAPSE_IMPORT_ABOVE;
    setTests(
      draft.tests.length > 0
        ? draft.tests.map((item) => ({ id: makeId('t'), ...item, collapsed: collapse }))
        : [{ id: makeId('t'), input: '', expectedOutput: '' }],
    );
    setPendingDraft(null);
  }

  function discardDraft() {
    writeStoredDraft(storageKey, null);
    setPendingDraft(null);
  }

  function confirmLeave(event: MouseEvent<HTMLAnchorElement>) {
    if (isDirty && !submittedRef.current && !window.confirm(LEAVE_MESSAGE)) {
      event.preventDefault();
    }
  }

  function addConstraint() {
    setConstraints((prev) =>
      prev.length >= LAB_LIMITS.constraintsMax
        ? prev
        : [...prev, { id: makeId('c'), code: '', text: '', deduction: '1' }],
    );
  }

  function removeConstraint(id: string) {
    setConstraints((prev) => (prev.length > 1 ? prev.filter((item) => item.id !== id) : prev));
  }

  function moveConstraint(index: number, delta: -1 | 1) {
    setConstraints((prev) => moveItem(prev, index, delta));
  }

  function updateConstraint(id: string, patch: Partial<Omit<ConstraintDraft, 'id'>>) {
    setConstraints((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function addTest() {
    setTests((prev) =>
      prev.length >= LAB_LIMITS.testsMax
        ? prev
        : [...prev, { id: makeId('t'), input: '', expectedOutput: '' }],
    );
  }

  function removeTest(id: string) {
    setTests((prev) => (prev.length > 1 ? prev.filter((item) => item.id !== id) : prev));
  }

  function removeAllTests() {
    if (!window.confirm(`Remove all ${tests.length} test cases?`)) return;
    setTests([{ id: makeId('t'), input: '', expectedOutput: '' }]);
    setImportFeedback(null);
  }

  function setAllCollapsed(collapsed: boolean) {
    setTests((prev) => prev.map((item) => ({ ...item, collapsed })));
  }

  function updateTest(id: string, patch: Partial<Omit<TestDraft, 'id'>>) {
    setTests((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function copyTestAsExample(index: number) {
    const test = tests[index];
    if (!test) return;
    setStatement((prev) => appendMarkdownBlock(prev, formatTestAsExample(index + 1, test)));
  }

  async function importFileList(fileList: FileList | File[]) {
    const entries = await Promise.all(
      Array.from(fileList).map(async (file) => ({
        name: file.webkitRelativePath || file.name,
        content: await file.text(),
      })),
    );
    const { paired, unmatched, duplicates } = pairTestFiles(entries);
    const replace = importMode === 'replace' || !tests.some(hasTestContent);
    setImportFeedback({
      pairedCount: paired.length,
      unmatched,
      duplicates,
      replaced: replace && paired.length > 0 && tests.some(hasTestContent),
      total: paired.length === 0 ? tests.length : (replace ? 0 : tests.length) + paired.length,
    });

    if (paired.length === 0) return;

    const shouldCollapse = paired.length > COLLAPSE_IMPORT_ABOVE;
    const imported: TestDraft[] = paired.map((item) => ({
      id: makeId('t'),
      label: item.label,
      input: item.input,
      expectedOutput: item.expectedOutput,
      collapsed: shouldCollapse,
    }));

    setTests((prev) => (replace ? imported : [...prev, ...imported]));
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
    void readDroppedFiles(event.dataTransfer).then((files) => {
      if (files.length > 0) void importFileList(files);
    });
  }

  function requestFocusOnFirstError() {
    setStatementTab('write');
    setFocusRequest((n) => n + 1);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (createLabMutation.isPending) return;
    setProblemError(null);

    if (Object.keys(validateLabDraft(values)).length > 0) {
      setShowClientErrors(true);
      requestFocusOnFirstError();
      return;
    }

    const body = buildPayload(values);
    if (jsonByteSize(body) > PAYLOAD_LIMIT_BYTES) return;

    try {
      const created = await createLabMutation.mutateAsync({
        params: { path: { classId } },
        body,
      });

      submittedRef.current = true;
      writeStoredDraft(storageKey, null);
      await queryClient.invalidateQueries({ queryKey: ['get', '/v1/classes/{classId}/labs'] });
      if (created.id) {
        await navigate(`/ta/labs/${created.id}`);
      } else {
        await navigate(`/ta/classes/${classId}`);
      }
    } catch (err) {
      setProblemError(toApiProblemError(err, 400));
      requestFocusOnFirstError();
    }
  }

  function handleFormKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      formRef.current?.requestSubmit();
    }
  }

  function jumpToSection(event: MouseEvent<HTMLAnchorElement>, section: SectionId) {
    event.preventDefault();
    document.getElementById(`section-${section}`)?.scrollIntoView?.({ block: 'start' });
  }

  const clientErrors = useMemo(() => validateLabDraft(values), [values]);
  const visibleClientErrors = showClientErrors ? clientErrors : {};
  const fieldErrors: Record<string, string> = {
    ...(problemError?.fieldErrors() ?? {}),
    ...visibleClientErrors,
  };
  const attentionCount = Object.keys(fieldErrors).length;
  const clientProblem =
    !problemError && Object.keys(visibleClientErrors).length > 0
      ? new ApiProblemError({
          type: 'about:blank',
          title: 'Validation failed',
          status: 400,
          detail: `${attentionCount} ${attentionCount === 1 ? 'field needs' : 'fields need'} attention before the lab can be created.`,
        })
      : null;

  const sectionErrors = new Set<SectionId>();
  for (const key of Object.keys(fieldErrors)) {
    const section = sectionOf(key);
    if (section) sectionErrors.add(section);
  }
  const sectionIncomplete = new Set<SectionId>();
  for (const key of Object.keys(clientErrors)) {
    const section = sectionOf(key);
    if (section) sectionIncomplete.add(section);
  }

  const deferredValues = useDeferredValue(values);
  const payloadBytes = useMemo(() => jsonByteSize(buildPayload(deferredValues)), [deferredValues]);
  const payloadOverLimit = payloadBytes > PAYLOAD_LIMIT_BYTES;
  const payloadNearLimit = payloadBytes > PAYLOAD_WARN_BYTES;

  const deductionSummary = sumDeductions(constraints);
  const populatedConstraints = constraints.filter((c) => c.code.trim() && c.text.trim());
  const populatedDeductions = sumDeductions(populatedConstraints);
  const nextSuggestedCode = nextConstraintCode(constraints.map((c) => c.code));
  const hasAnyTestContent = tests.some(hasTestContent);
  const allCollapsed = tests.every((item) => item.collapsed);
  const deadlineRelative = formatDeadlineRelative(toRfc3339Local(deadline));
  const limitsHaveErrors = Boolean(fieldErrors.timeLimitMs || fieldErrors.memoryLimitMb);

  const testsReadiness = testReadiness(tests);
  if (testsReadiness.filled === 0) sectionIncomplete.add('tests');
  const sectionIds: SectionId[] = ['statement', 'constraints', 'tests', 'deadline'];
  const readyCount = sectionIds.filter(
    (section) => !sectionErrors.has(section) && !sectionIncomplete.has(section),
  ).length;

  function SectionStatus({ section }: { section: SectionId }) {
    if (sectionErrors.has(section)) {
      return <CircleAlert className="size-3.5 text-danger" aria-label="Needs attention" />;
    }
    if (sectionIncomplete.has(section)) {
      return (
        <CircleDashed
          className={['size-3.5', section === 'tests' ? 'text-warning' : 'text-muted'].join(' ')}
          aria-label="Incomplete"
        />
      );
    }
    return <CircleCheck className="size-3.5 text-success" aria-label="Ready" />;
  }

  const summaryRows: { section: SectionId; label: string; value: string }[] = [
    { section: 'statement', label: 'Statement', value: title.trim() ? 'Written' : 'Untitled' },
    {
      section: 'constraints',
      label: 'Constraints',
      value: `${populatedConstraints.length} ${populatedConstraints.length === 1 ? 'rule' : 'rules'} · −${populatedDeductions.total} / 10 pts`,
    },
    {
      section: 'tests',
      label: 'Test cases',
      value:
        testsReadiness.empty > 0
          ? `${testsReadiness.empty} empty`
          : `${tests.length} / ${LAB_LIMITS.testsMax}`,
    },
    { section: 'deadline', label: 'Deadline', value: deadlineRelative || 'Not set' },
  ];

  return (
    <div className="space-y-6">
      <Link
        to={`/ta/classes/${classId}`}
        onClick={confirmLeave}
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back to class
      </Link>

      <div className="border-b border-border pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">New lab</h1>
      </div>

      {pendingDraft ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground">
          <p>Restore unsaved draft from {formatClockTime(pendingDraft.savedAt)}?</p>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={restoreDraft}>
              Restore
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={discardDraft}>
              Discard
            </Button>
          </div>
        </div>
      ) : null}

      <form
        ref={formRef}
        onSubmit={(e) => void handleSubmit(e)}
        onKeyDown={handleFormKeyDown}
        className="grid gap-6 **:placeholder:text-muted/80! lg:grid-cols-[minmax(0,1fr)_20rem] [&_.bg-background]:bg-surface"
        noValidate
      >
        <div className="space-y-6">
          <ProblemAlert error={problemError ?? clientProblem} />

          <Card id="section-statement" className="scroll-mt-20">
            <CardHeader>
              <CardTitle className={SECTION_TITLE_CLASS}>Problem statement</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Field name="title" invalid={Boolean(fieldErrors.title)}>
                <FieldLabel className={LABEL_CLASS}>Title</FieldLabel>
                <Input
                  placeholder="Lab 02 — Merge Sort"
                  value={title}
                  onValueChange={setTitle}
                  required
                />
                {fieldErrors.title ? <FieldError>{fieldErrors.title}</FieldError> : null}
              </Field>

              <Tabs
                value={statementTab}
                onValueChange={(next) => setStatementTab(next as StatementTab)}
              >
                <TabsList aria-label="Statement view" className="w-full border-b border-border">
                  <TabsTab value="write">Write</TabsTab>
                  <TabsTab value="preview">Preview as student</TabsTab>
                </TabsList>

                <TabsPanel value="write" keepMounted className="pt-3">
                  <div className="flex flex-col gap-1.5">
                    <span id="statement-label" className="sr-only">
                      Problem statement (Markdown)
                    </span>
                    <div className="[&_.ProseMirror]:min-h-[160px] sm:[&_.ProseMirror]:min-h-[200px]">
                      <MarkdownEditor
                        ariaLabelledBy="statement-label"
                        value={statement}
                        onValueChange={setStatement}
                        invalid={Boolean(fieldErrors.statement)}
                        placeholder="Write the problem statement. Type ## for headings, `code` for inline code, or - for lists…"
                      />
                    </div>
                    {fieldErrors.statement ? (
                      <p className="text-xs font-medium text-danger">{fieldErrors.statement}</p>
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
                        Due {formatDateTime(toRfc3339Local(deadline))} ·{' '}
                        {timeLimitMs ?? DEFAULT_TIME_LIMIT_MS} ms ·{' '}
                        {memoryLimitMb ?? DEFAULT_MEMORY_LIMIT_MB} MB
                      </p>
                    </div>
                    <MarkdownPreview source={statement} />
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

          <Card id="section-constraints" className="scroll-mt-20">
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
              <div className="flex items-baseline gap-2">
                <CardTitle className={SECTION_TITLE_CLASS}>Constraints</CardTitle>
                <span className="font-mono text-xs text-muted tabular-nums">
                  {populatedConstraints.length} / {LAB_LIMITS.constraintsMax}
                </span>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={addConstraint}
                disabled={constraints.length >= LAB_LIMITS.constraintsMax}
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add constraint
              </Button>
            </CardHeader>
            <CardContent className="divide-y divide-border">
              {fieldErrors.constraints ? (
                <p data-invalid="" tabIndex={-1} className="pb-3 text-xs font-medium text-danger">
                  {fieldErrors.constraints}
                </p>
              ) : null}

              {constraints.map((item, idx) => {
                const codeErr = fieldErrors[`constraints/${idx}/code`];
                const textErr = fieldErrors[`constraints/${idx}/text`];
                const deductionErr = fieldErrors[`constraints/${idx}/deduction`];
                return (
                  <div key={item.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-end gap-3">
                      <Field
                        name={`constraints-${idx}-code`}
                        invalid={Boolean(codeErr)}
                        className="w-full sm:w-auto sm:min-w-40 sm:flex-1"
                      >
                        <FieldLabel className={LABEL_CLASS}>Code</FieldLabel>
                        <Input
                          className="font-mono"
                          placeholder={idx === 0 ? 'NO_STD_SORT' : nextSuggestedCode}
                          value={item.code}
                          onValueChange={(value) => updateConstraint(item.id, { code: value })}
                          required
                        />
                        {codeErr ? <FieldError>{codeErr}</FieldError> : null}
                      </Field>

                      <Field
                        name={`constraints-${idx}-deduction`}
                        invalid={Boolean(deductionErr)}
                        className="w-36"
                      >
                        <FieldLabel className={LABEL_CLASS}>Deduction</FieldLabel>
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

                      <div className="ml-auto flex sm:ml-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="min-h-10 min-w-10 sm:min-h-8 sm:min-w-8"
                          aria-label={`Move constraint ${idx + 1} up`}
                          disabled={idx === 0}
                          onClick={() => moveConstraint(idx, -1)}
                        >
                          <ArrowUp className="size-4" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="min-h-10 min-w-10 sm:min-h-8 sm:min-w-8"
                          aria-label={`Move constraint ${idx + 1} down`}
                          disabled={idx === constraints.length - 1}
                          onClick={() => moveConstraint(idx, 1)}
                        >
                          <ArrowDown className="size-4" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="min-h-10 min-w-10 sm:min-h-8 sm:min-w-8"
                          aria-label={`Remove constraint ${idx + 1}`}
                          disabled={constraints.length <= 1}
                          onClick={() => removeConstraint(item.id)}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>

                    <Field name={`constraints-${idx}-text`} invalid={Boolean(textErr)}>
                      <FieldLabel className={LABEL_CLASS}>Description</FieldLabel>
                      <Textarea
                        placeholder="Do not call std::sort or std::stable_sort."
                        value={item.text}
                        onValueChange={(value) => updateConstraint(item.id, { text: value })}
                        rows={2}
                        className="min-h-14 resize-none [field-sizing:content]"
                        required
                      />
                      {textErr ? (
                        <FieldError>{textErr}</FieldError>
                      ) : (
                        <FieldDescription>
                          The automated reviewer reads this rule alongside the statement.
                        </FieldDescription>
                      )}
                    </Field>
                  </div>
                );
              })}
            </CardContent>
          </Card>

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
                      onClick={() => setAllCollapsed(!allCollapsed)}
                    >
                      {allCollapsed ? 'Expand all' : 'Collapse all'}
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={removeAllTests}>
                      Remove all
                    </Button>
                  </>
                ) : null}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={addTest}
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

              {importFeedback ? (
                <div
                  role="status"
                  className="rounded-[5px] border border-border bg-surface-muted/50 px-3.5 py-2 text-xs text-foreground"
                >
                  {importFeedback.replaced ? 'Replaced tests with' : 'Imported'}{' '}
                  <span className="font-mono font-medium">{importFeedback.pairedCount}</span>{' '}
                  {importFeedback.pairedCount === 1 ? 'test pair' : 'test pairs'}.
                  {importFeedback.unmatched.length > 0 ? (
                    <span className="ml-1 text-warning">
                      Unmatched: {importFeedback.unmatched.join(', ')}
                    </span>
                  ) : null}
                  {importFeedback.duplicates.length > 0 ? (
                    <span className="ml-1 text-warning">
                      Duplicate names skipped: {importFeedback.duplicates.join(', ')}
                    </span>
                  ) : null}
                  {importFeedback.total > LAB_LIMITS.testsMax ? (
                    <span className="ml-1 text-danger">
                      {importFeedback.total} tests is over the limit of {LAB_LIMITS.testsMax}.
                    </span>
                  ) : null}
                </div>
              ) : null}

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
                          onClick={() => updateTest(item.id, { collapsed: !isCollapsed })}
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
                            onClick={() => copyTestAsExample(idx)}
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
                            onClick={() => removeTest(item.id)}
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
                              className="min-h-20 max-h-64 resize-y font-mono text-xs [field-sizing:content]"
                              placeholder={'3\n3 1 2'}
                              value={item.input}
                              onValueChange={(value) => updateTest(item.id, { input: value })}
                              rows={3}
                            />
                            {inputErr ? <FieldError>{inputErr}</FieldError> : null}
                          </Field>

                          <Field name={`tests-${idx}-expectedOutput`} invalid={Boolean(outputErr)}>
                            <FieldLabel className={LABEL_CLASS}>
                              Expected output #{idx + 1}
                            </FieldLabel>
                            <Textarea
                              className="min-h-20 max-h-64 resize-y font-mono text-xs [field-sizing:content]"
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

        <aside className="space-y-3 lg:sticky lg:top-16 lg:self-start">
          <Card id="section-deadline" className="scroll-mt-20">
            <div className={RAIL_CARD_HEADER}>
              <CardTitle className={SECTION_TITLE_CLASS}>Deadline</CardTitle>
            </div>
            <div className="px-4 pb-4">
              <DeadlinePicker
                value={deadline}
                onChange={setDeadline}
                error={fieldErrors.deadline}
              />
            </div>
          </Card>

          <Card>
            <Collapsible
              open={limitsOpen || limitsHaveErrors}
              onOpenChange={(next) => setLimitsOpen(next)}
            >
              <CollapsibleTrigger className="group flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-surface-muted/40 focus-visible:outline-2 focus-visible:outline-warning">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold tracking-tight text-foreground">
                    Runtime limits
                  </p>
                  <p className="font-mono text-xs text-muted tabular-nums">
                    {timeLimitMs ?? DEFAULT_TIME_LIMIT_MS} ms ·{' '}
                    {memoryLimitMb ?? DEFAULT_MEMORY_LIMIT_MB} MB
                  </p>
                </div>
                <ChevronDown
                  className="size-4 shrink-0 text-muted transition-transform group-data-open:rotate-180"
                  aria-hidden="true"
                />
              </CollapsibleTrigger>
              <CollapsiblePanel className="border-t border-border p-4">
                <div className="grid grid-cols-2 gap-3">
                  <Field name="timeLimitMs" invalid={Boolean(fieldErrors.timeLimitMs)}>
                    <FieldLabel className={LABEL_CLASS}>Time (ms)</FieldLabel>
                    <NumberInput
                      min={LAB_LIMITS.timeLimitMs.min}
                      max={LAB_LIMITS.timeLimitMs.max}
                      step={500}
                      value={timeLimitMs}
                      onValueChange={setTimeLimitMs}
                    />
                    {fieldErrors.timeLimitMs ? (
                      <FieldError>{fieldErrors.timeLimitMs}</FieldError>
                    ) : null}
                  </Field>

                  <Field name="memoryLimitMb" invalid={Boolean(fieldErrors.memoryLimitMb)}>
                    <FieldLabel className={LABEL_CLASS}>Memory (MB)</FieldLabel>
                    <NumberInput
                      min={LAB_LIMITS.memoryLimitMb.min}
                      max={LAB_LIMITS.memoryLimitMb.max}
                      step={64}
                      value={memoryLimitMb}
                      onValueChange={setMemoryLimitMb}
                    />
                    {fieldErrors.memoryLimitMb ? (
                      <FieldError>{fieldErrors.memoryLimitMb}</FieldError>
                    ) : null}
                  </Field>
                </div>
              </CollapsiblePanel>
            </Collapsible>
          </Card>

          <Card>
            <div className={RAIL_CARD_HEADER}>
              <CardTitle className={SECTION_TITLE_CLASS}>Summary</CardTitle>
            </div>
            <div className="space-y-3 px-4 pb-4">
              <nav aria-label="Form sections">
                <ul className="-mx-2 space-y-0.5 text-xs">
                  {summaryRows.map((row) => (
                    <li key={row.section}>
                      <a
                        href={`#section-${row.section}`}
                        onClick={(event) => jumpToSection(event, row.section)}
                        className="flex items-center justify-between gap-2 rounded-[4px] px-2 py-1 transition hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-warning"
                      >
                        <span className="flex items-center gap-1.5 text-muted">
                          <SectionStatus section={row.section} />
                          {row.label}
                        </span>
                        <span
                          className={[
                            'font-mono font-medium tabular-nums',
                            row.section === 'constraints' && deductionSummary.exceedsTen
                              ? 'text-warning'
                              : 'text-foreground',
                          ].join(' ')}
                        >
                          {row.value}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>

              <p className="flex items-center justify-between border-t border-border pt-2.5 text-xs">
                <span className="text-muted">Payload</span>
                <span
                  className={[
                    'font-mono tabular-nums',
                    payloadOverLimit
                      ? 'text-danger'
                      : payloadNearLimit
                        ? 'text-warning'
                        : 'text-foreground',
                  ].join(' ')}
                >
                  {formatBytes(payloadBytes)} / 8 MiB
                </span>
              </p>

              {deductionSummary.exceedsTen ? (
                <p className="rounded-[4px] border border-warning/30 border-l-2 border-l-warning bg-warning-surface px-2.5 py-2 text-xs text-foreground">
                  Total deductions exceed 10 pts. Final student scores floor at 0.
                </p>
              ) : null}

              {payloadOverLimit ? (
                <p className="text-xs font-medium text-danger">
                  The lab is over the 8 MiB request limit. Shorten or remove large test cases.
                </p>
              ) : null}

              {attentionCount > 0 ? (
                <p className="text-xs font-medium text-danger">
                  {attentionCount} {attentionCount === 1 ? 'field needs' : 'fields need'} attention
                </p>
              ) : null}

              <p className="font-mono text-xs text-muted tabular-nums">
                {readyCount} of {sectionIds.length} ready
              </p>

              <div className="space-y-2">
                <Button
                  type="submit"
                  className="min-h-10 w-full sm:min-h-9"
                  disabled={createLabMutation.isPending || payloadOverLimit}
                >
                  {createLabMutation.isPending ? 'Creating lab…' : 'Create lab'}
                </Button>
                <div className="flex items-center justify-between gap-2">
                  <Link
                    to={`/ta/classes/${classId}`}
                    onClick={confirmLeave}
                    className="inline-flex min-h-10 items-center rounded-[5px] px-2 text-sm font-medium text-muted transition hover:bg-surface-muted hover:text-foreground sm:min-h-8"
                  >
                    Cancel
                  </Link>
                  <p className="hidden text-[11px] text-muted sm:block">
                    <kbd className="font-mono">Ctrl</kbd> + <kbd className="font-mono">Enter</kbd>{' '}
                    to create
                  </p>
                </div>
              </div>
            </div>
          </Card>
        </aside>
      </form>
    </div>
  );
}
