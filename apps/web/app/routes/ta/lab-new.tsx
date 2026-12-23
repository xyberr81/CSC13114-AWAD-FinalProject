import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { $api } from '~/api/client';
import { ApiProblemError, toApiProblemError } from '~/api/problem';
import { Button } from '~/components/ui/button';
import { ProblemAlert } from '~/components/ui/problem-alert';
import { toRfc3339Local } from './_components/shared/domain';
import {
  LAB_LIMITS,
  PAYLOAD_LIMIT_BYTES,
  formatBytes,
  appendMarkdownBlock,
  defaultDeadlineLocal,
  formatClockTime,
  formatTestAsExample,
  jsonByteSize,
  labDraftStorageKey,
  moveItem,
  pairTestFiles,
  parseStoredLabDraft,
  validateLabDraft,
  type LabDraftValues,
  type StoredLabDraft,
} from './_components/lab-new/lab-authoring';
import {
  LabConstraintsSection,
  type ConstraintDraft,
  type ConstraintPatch,
} from './_components/lab-new/lab-constraints-section';
import {
  LabStatementSection,
  type StatementTab,
} from './_components/lab-new/lab-statement-section';
import {
  DEFAULT_MEMORY_LIMIT_MB,
  DEFAULT_TIME_LIMIT_MS,
  LabSummaryRail,
} from './_components/lab-new/lab-summary-rail';
import {
  LabTestsSection,
  hasTestContent,
  type ImportFeedback,
  type ImportMode,
  type TestDraft,
  type TestPatch,
} from './_components/lab-new/lab-tests-section';

const AUTOSAVE_DELAY_MS = 600;
const COLLAPSE_IMPORT_ABOVE = 3;
const LEAVE_MESSAGE = 'Leave this page? Your draft stays saved in this browser.';
const FOCUSABLE = 'input:not([type="file"]), textarea, [contenteditable="true"], [tabindex="-1"]';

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
  const [importFeedback, setImportFeedback] = useState<ImportFeedback | null>(null);
  const [problemError, setProblemError] = useState<ApiProblemError | null>(null);
  const [showClientErrors, setShowClientErrors] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const [statementTab, setStatementTab] = useState<StatementTab>('write');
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
  // Typing withdraws the offer at once: Restore would otherwise replace what was just typed, and
  // the autosave below then writes the new typing over the old draft.
  const restoreOffer = isDirty ? null : pendingDraft;

  useEffect(() => {
    if (submittedRef.current) return;
    if (pendingDraft && !isDirty) return;
    const handle = window.setTimeout(() => {
      if (submittedRef.current) return;
      writeStoredDraft(
        storageKey,
        isDirty ? { savedAt: Date.now(), values: JSON.parse(snapshot) as LabDraftValues } : null,
      );
      if (pendingDraft && isDirty) setPendingDraft(null);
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

  function updateConstraint(id: string, patch: ConstraintPatch) {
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

  function updateTest(id: string, patch: TestPatch) {
    setTests((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function copyTestAsExample(index: number) {
    const test = tests[index];
    if (!test) return;
    setStatement((prev) => appendMarkdownBlock(prev, formatTestAsExample(index + 1, test)));
  }

  async function importFileList(fileList: FileList | File[], importMode: ImportMode) {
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
    const bodyBytes = jsonByteSize(body);
    if (bodyBytes > PAYLOAD_LIMIT_BYTES) {
      // Ctrl+Enter submits even while the button is disabled: say why nothing was sent.
      setProblemError(
        new ApiProblemError({
          type: 'about:blank',
          title: 'Lab not created',
          status: 413,
          detail: `The lab is ${formatBytes(bodyBytes)}, over the 8 MiB request limit. Shorten or remove large test cases.`,
        }),
      );
      return;
    }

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

  const payloadBytes = useMemo(() => jsonByteSize(buildPayload(values)), [values]);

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

      {restoreOffer ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[5px] border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground">
          <p>Restore unsaved draft from {formatClockTime(restoreOffer.savedAt)}?</p>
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

          <LabStatementSection
            title={title}
            onTitleChange={setTitle}
            statement={statement}
            onStatementChange={setStatement}
            tab={statementTab}
            onTabChange={setStatementTab}
            titleError={fieldErrors.title}
            statementError={fieldErrors.statement}
            deadline={deadline}
            timeLimitMs={timeLimitMs ?? DEFAULT_TIME_LIMIT_MS}
            memoryLimitMb={memoryLimitMb ?? DEFAULT_MEMORY_LIMIT_MB}
            constraints={constraints}
          />

          <LabConstraintsSection
            constraints={constraints}
            fieldErrors={fieldErrors}
            onAdd={addConstraint}
            onRemove={removeConstraint}
            onMove={moveConstraint}
            onUpdate={updateConstraint}
          />

          <LabTestsSection
            tests={tests}
            fieldErrors={fieldErrors}
            importFeedback={importFeedback}
            onAdd={addTest}
            onRemove={removeTest}
            onRemoveAll={removeAllTests}
            onSetAllCollapsed={setAllCollapsed}
            onUpdate={updateTest}
            onCopyAsExample={copyTestAsExample}
            onImportFiles={(files, mode) => void importFileList(files, mode)}
          />
        </div>

        <LabSummaryRail
          title={title}
          constraints={constraints}
          tests={tests}
          deadline={deadline}
          onDeadlineChange={setDeadline}
          timeLimitMs={timeLimitMs}
          onTimeLimitMsChange={setTimeLimitMs}
          memoryLimitMb={memoryLimitMb}
          onMemoryLimitMbChange={setMemoryLimitMb}
          fieldErrors={fieldErrors}
          clientErrors={clientErrors}
          payloadBytes={payloadBytes}
          isPending={createLabMutation.isPending}
          cancelHref={`/ta/classes/${classId}`}
          onLeave={confirmLeave}
        />
      </form>
    </div>
  );
}
