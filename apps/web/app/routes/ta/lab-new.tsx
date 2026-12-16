import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  Textarea,
} from '~/components/ui/field';
import { PageHeader } from '~/components/ui/page-header';
import { ProblemAlert } from '~/components/ui/problem-alert';
import { toRfc3339Local } from './_components/domain';

interface ConstraintDraft {
  id: string;
  code: string;
  text: string;
  deduction: string;
}

interface TestDraft {
  id: string;
  input: string;
  expectedOutput: string;
}

export default function TaLabNewPage() {
  const { classId = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const nextId = useRef(2);

  const [title, setTitle] = useState('');
  const [statement, setStatement] = useState('');
  const [deadline, setDeadline] = useState('');
  const [timeLimitMs, setTimeLimitMs] = useState('1000');
  const [memoryLimitMb, setMemoryLimitMb] = useState('256');
  const [constraints, setConstraints] = useState<ConstraintDraft[]>([
    { id: 'c-1', code: '', text: '', deduction: '2' },
  ]);
  const [tests, setTests] = useState<TestDraft[]>([{ id: 't-1', input: '', expectedOutput: '' }]);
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
          timeLimitMs: Number(timeLimitMs),
          memoryLimitMb: Number(memoryLimitMb),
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
        description="Define the problem statement, deadline, grading constraints, and judge test cases."
      />

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6" noValidate>
        <ProblemAlert error={problemError} />

        <Card>
          <CardHeader>
            <CardTitle>Lab details</CardTitle>
            <CardDescription>Visible to students enrolled in the class.</CardDescription>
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

            <Field name="statement" invalid={Boolean(fieldErrors.statement)}>
              <FieldLabel>Problem statement</FieldLabel>
              <Textarea
                placeholder="Implement merge sort in C++ without calling std::sort."
                value={statement}
                onValueChange={setStatement}
                rows={5}
                required
              />
              {fieldErrors.statement ? <FieldError>{fieldErrors.statement}</FieldError> : null}
            </Field>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field name="deadline" invalid={Boolean(fieldErrors.deadline)}>
                <FieldLabel>Deadline</FieldLabel>
                <Input
                  type="datetime-local"
                  value={deadline}
                  onValueChange={setDeadline}
                  className="font-mono"
                  required
                />
                <FieldDescription>Local time (sent with timezone offset).</FieldDescription>
                {fieldErrors.deadline ? <FieldError>{fieldErrors.deadline}</FieldError> : null}
              </Field>

              <Field name="timeLimitMs" invalid={Boolean(fieldErrors.timeLimitMs)}>
                <FieldLabel>Time limit (ms)</FieldLabel>
                <Input
                  type="number"
                  min={1000}
                  max={5000}
                  step={100}
                  value={timeLimitMs}
                  onValueChange={setTimeLimitMs}
                  className="font-mono"
                />
                {fieldErrors.timeLimitMs ? (
                  <FieldError>{fieldErrors.timeLimitMs}</FieldError>
                ) : null}
              </Field>

              <Field name="memoryLimitMb" invalid={Boolean(fieldErrors.memoryLimitMb)}>
                <FieldLabel>Memory limit (MB)</FieldLabel>
                <Input
                  type="number"
                  min={64}
                  max={512}
                  step={16}
                  value={memoryLimitMb}
                  onValueChange={setMemoryLimitMb}
                  className="font-mono"
                />
                {fieldErrors.memoryLimitMb ? (
                  <FieldError>{fieldErrors.memoryLimitMb}</FieldError>
                ) : null}
              </Field>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between gap-4">
            <div className="space-y-1">
              <CardTitle>Constraints</CardTitle>
              <CardDescription>
                Rules checked on Accepted submissions, with point deductions (0–10).
              </CardDescription>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={addConstraint}>
              <Plus className="size-3.5" aria-hidden="true" />
              Add constraint
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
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
                  className="grid gap-3 rounded-[5px] border border-border bg-background/50 p-4 sm:grid-cols-[12rem_minmax(0,1fr)_6.5rem_auto]"
                >
                  <Field name={`constraints-${idx}-code`} invalid={Boolean(codeErr)}>
                    <FieldLabel>Code</FieldLabel>
                    <Input
                      className="font-mono"
                      placeholder="NO_STD_SORT"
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
                    <Input
                      type="number"
                      min={0}
                      max={10}
                      step={1}
                      className="font-mono"
                      value={item.deduction}
                      onValueChange={(value) => updateConstraint(item.id, { deduction: value })}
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
          <CardHeader className="flex-row items-center justify-between gap-4">
            <div className="space-y-1">
              <CardTitle>Test cases</CardTitle>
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
            {fieldErrors.tests ? (
              <p className="text-xs font-medium text-danger">{fieldErrors.tests}</p>
            ) : null}
            {tests.map((item, idx) => {
              const inputErr = fieldErrors[`tests/${idx}/input`];
              const outputErr = fieldErrors[`tests/${idx}/expectedOutput`];
              return (
                <div
                  key={item.id}
                  className="grid gap-3 rounded-[5px] border border-border bg-background/50 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
                >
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
                      onValueChange={(value) => updateTest(item.id, { expectedOutput: value })}
                      rows={3}
                    />
                    {outputErr ? <FieldError>{outputErr}</FieldError> : null}
                  </Field>

                  <div className="flex items-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove test case ${idx + 1}`}
                      disabled={tests.length <= 1}
                      onClick={() => removeTest(item.id)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-3">
          <Link
            to={`/ta/classes/${classId}`}
            className="inline-flex h-9 items-center justify-center rounded-[5px] px-4 text-sm font-medium text-muted transition hover:bg-surface-muted hover:text-foreground"
          >
            Cancel
          </Link>
          <Button type="submit" disabled={createLabMutation.isPending}>
            {createLabMutation.isPending ? 'Creating lab…' : 'Create lab'}
          </Button>
        </div>
      </form>
    </div>
  );
}
