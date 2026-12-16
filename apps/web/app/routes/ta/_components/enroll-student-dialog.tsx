import { CheckCircle2, UserPlus, XCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { $api } from '~/api/client';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '~/components/ui/dialog';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  Textarea,
} from '~/components/ui/field';
import { ProblemAlert } from '~/components/ui/problem-alert';
import { Tabs, TabsList, TabsPanel, TabsTab } from '~/components/ui/tabs';

export interface EnrollStudentDialogProps {
  classId: string;
  classLabel?: string;
}

type BulkResult = { email: string; ok: true } | { email: string; ok: false; message: string };

/** Split pasted text on newlines, commas, semicolons and spaces; drop blanks and duplicates. */
export function parseEmailList(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[\s,;]+/)) {
    const email = part.trim();
    const key = email.toLowerCase();
    if (email && !seen.has(key)) {
      seen.add(key);
      out.push(email);
    }
  }
  return out;
}

const DONE_CLASS =
  'inline-flex h-9 cursor-pointer items-center justify-center rounded-[5px] bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90';
const CANCEL_CLASS =
  'inline-flex h-9 cursor-pointer items-center justify-center rounded-[5px] px-4 text-sm font-medium text-muted transition hover:bg-surface-muted hover:text-foreground';

export function EnrollStudentDialog({ classId, classLabel }: EnrollStudentDialogProps) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [enrolledEmail, setEnrolledEmail] = useState<string | null>(null);
  const [problemError, setProblemError] = useState<ApiProblemError | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [bulkText, setBulkText] = useState('');
  const [bulkResults, setBulkResults] = useState<BulkResult[] | null>(null);
  const [bulkRunning, setBulkRunning] = useState(false);

  const enrollMutation = $api.useMutation('post', '/v1/classes/{classId}/members');

  function resetSingle() {
    setEmail('');
    setEnrolledEmail(null);
    setProblemError(null);
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      resetSingle();
      setRecent([]);
      setBulkText('');
      setBulkResults(null);
    }
  }

  function remember(enrolled: string) {
    setRecent((prev) => [enrolled, ...prev.filter((item) => item !== enrolled)]);
  }

  async function enroll(address: string) {
    const result = await enrollMutation.mutateAsync({
      params: { path: { classId } },
      body: { email: address, role: 'student' },
    });
    return result.user?.email ?? address;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblemError(null);

    try {
      const enrolled = await enroll(email.trim());
      setEnrolledEmail(enrolled);
      remember(enrolled);
      setEmail('');
    } catch (err) {
      setProblemError(toApiProblemError(err, 422));
    }
  }

  async function handleBulkSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const emails = parseEmailList(bulkText);
    if (emails.length === 0) return;

    setBulkRunning(true);
    setBulkResults([]);
    const results: BulkResult[] = [];
    for (const address of emails) {
      try {
        const enrolled = await enroll(address);
        remember(enrolled);
        results.push({ email: enrolled, ok: true });
      } catch (err) {
        const problem = toApiProblemError(err, 422);
        const fieldMessage = Object.values(problem.fieldErrors())[0];
        results.push({
          email: address,
          ok: false,
          message: fieldMessage ?? problem.message,
        });
      }
      setBulkResults([...results]);
    }
    setBulkRunning(false);
    setBulkText(
      results
        .filter((result) => !result.ok)
        .map((result) => result.email)
        .join('\n'),
    );
  }

  const fieldErrors = problemError?.fieldErrors() ?? {};
  const bulkCount = parseEmailList(bulkText).length;
  const bulkFailed = bulkResults?.filter((result) => !result.ok).length ?? 0;
  const bulkSucceeded = (bulkResults?.length ?? 0) - bulkFailed;

  const recentList =
    recent.length > 0 ? (
      <div className="space-y-1.5 border-t border-border pt-3">
        <p className="text-xs text-muted">Enrolled this session ({recent.length})</p>
        <ul className="max-h-28 space-y-0.5 overflow-y-auto font-mono text-xs text-foreground/85">
          {recent.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    ) : null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger className="inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-[5px] border border-border-strong bg-transparent px-4 text-sm font-medium text-foreground transition hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning">
        <UserPlus className="size-3.5" aria-hidden="true" />
        Enroll student
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>Enroll student</DialogTitle>
        <DialogDescription>
          Add an existing student account to{' '}
          {classLabel ? (
            <span className="font-medium text-foreground">{classLabel}</span>
          ) : (
            'this class'
          )}
          .
        </DialogDescription>

        <Tabs defaultValue="single" className="mt-4">
          <TabsList aria-label="Enroll mode">
            <TabsTab value="single">Single</TabsTab>
            <TabsTab value="bulk">Bulk paste</TabsTab>
          </TabsList>

          <TabsPanel value="single" className="space-y-4">
            {enrolledEmail ? (
              <div className="space-y-4">
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-[5px] border border-success/30 border-l-2 border-l-success bg-success-surface px-3.5 py-3 text-sm text-success"
                >
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <p className="font-medium">Student enrolled</p>
                    <p className="font-mono text-xs text-foreground/85">{enrolledEmail}</p>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <Button variant="secondary" type="button" onClick={resetSingle}>
                    Enroll another
                  </Button>
                  <DialogClose className={DONE_CLASS}>Done</DialogClose>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
                <ProblemAlert error={problemError} />

                <Field name="email" invalid={Boolean(fieldErrors.email)}>
                  <FieldLabel>Student email</FieldLabel>
                  <Input
                    type="email"
                    placeholder="student@leetkob.local"
                    value={email}
                    onValueChange={(value) => setEmail(value)}
                    required
                  />
                  <FieldDescription>Use the student&apos;s account email.</FieldDescription>
                  {fieldErrors.email ? <FieldError>{fieldErrors.email}</FieldError> : null}
                </Field>

                <div className="flex justify-end gap-2 pt-2">
                  <DialogClose className={CANCEL_CLASS}>Cancel</DialogClose>
                  <Button type="submit" disabled={enrollMutation.isPending}>
                    {enrollMutation.isPending ? 'Enrolling…' : 'Enroll'}
                  </Button>
                </div>
              </form>
            )}
            {recentList}
          </TabsPanel>

          <TabsPanel value="bulk">
            <form onSubmit={(e) => void handleBulkSubmit(e)} className="space-y-4" noValidate>
              <Field name="emails">
                <FieldLabel>Student emails</FieldLabel>
                <Textarea
                  placeholder={'a@leetkob.local\nb@leetkob.local'}
                  value={bulkText}
                  onValueChange={(value) => setBulkText(value)}
                  disabled={bulkRunning}
                  className="font-mono text-xs"
                />
                <FieldDescription>
                  One per line, or separated by commas or semicolons.
                </FieldDescription>
              </Field>

              {bulkResults && bulkResults.length > 0 ? (
                <div className="space-y-1.5">
                  <p role="status" className="text-xs text-muted">
                    {bulkRunning
                      ? `Enrolling… ${bulkResults.length} done`
                      : `${bulkSucceeded} enrolled · ${bulkFailed} failed`}
                  </p>
                  <ul className="max-h-40 space-y-1 overflow-y-auto text-xs">
                    {bulkResults.map((result) => (
                      <li key={result.email} className="flex items-start gap-2">
                        {result.ok ? (
                          <CheckCircle2
                            className="mt-0.5 size-3.5 shrink-0 text-success"
                            aria-label="Enrolled"
                          />
                        ) : (
                          <XCircle
                            className="mt-0.5 size-3.5 shrink-0 text-danger"
                            aria-label="Failed"
                          />
                        )}
                        <span className="font-mono text-foreground/85">{result.email}</span>
                        {result.ok ? null : <span className="text-danger">{result.message}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <DialogClose className={CANCEL_CLASS}>
                  {bulkResults && !bulkRunning ? 'Done' : 'Cancel'}
                </DialogClose>
                <Button type="submit" disabled={bulkRunning || bulkCount === 0}>
                  {bulkRunning
                    ? 'Enrolling…'
                    : `Enroll ${bulkCount} ${bulkCount === 1 ? 'student' : 'students'}`}
                </Button>
              </div>
            </form>
          </TabsPanel>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
