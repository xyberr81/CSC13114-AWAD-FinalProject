import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, Info, Send } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { $api, fetchClient } from '~/api/client';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import type { paths } from '~/api/schema';
import { readSession } from '~/auth/session';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Field, FieldDescription, FieldError, FieldLabel, Textarea } from '~/components/ui/field';
import { PageHeader } from '~/components/ui/page-header';
import { ProblemAlert } from '~/components/ui/problem-alert';
import { formatDateTime, formatRelative, isOpen, OpenBadge } from './_components/deadline';
import { newIdempotencyKey } from './_components/idempotency';
import { RichText } from './_components/rich-text';
import { readRecentSubmissions, rememberSubmission } from './_components/recent-submissions';

export const MAX_CODE_LENGTH = 65_536;
// A character is at most 4 bytes in UTF-8, so a larger file is always over the limit.
const MAX_FILE_BYTES = 4 * MAX_CODE_LENGTH;

type LabDetail = paths['/v1/labs/{labId}']['get']['responses'][200]['content']['application/json'];

interface CreatedSubmission {
  id: number;
  createdAt: string;
}

function validateCode(code: string): string | null {
  if (code.trim() === '') return 'Paste or load your C++ code first.';
  if (code.length > MAX_CODE_LENGTH)
    return `Your code is ${code.length.toLocaleString()} characters; the limit is ${MAX_CODE_LENGTH.toLocaleString()}.`;
  return null;
}

export default function StudentLabPage() {
  const labId = useParams().labId ?? '';
  const lab = $api.useQuery('get', '/v1/labs/{labId}', { params: { path: { labId } } });

  // A failed re-read keeps the lab on screen: replacing it would throw away the typed code.
  if (lab.data) return <LabView key={labId} labId={labId} data={lab.data} />;
  if (lab.isError) return <ProblemAlert error={toApiProblemError(lab.error)} />;
  return <div className="h-64 animate-pulse rounded-[6px] border border-border bg-surface" />;
}

function LabView({ labId, data }: { labId: string; data: LabDetail }) {
  const navigate = useNavigate();
  const userId = readSession()?.user.id;

  // Read once: when the deadline passes while the student is typing, the form must stay.
  const [closedAtLoad] = useState(() => !isOpen(data.deadline));
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [problem, setProblem] = useState<ApiProblemError | null>(null);
  const [closedByServer, setClosedByServer] = useState(false);
  // One key per attempt: a retry after a lost response must reuse it, or the server would
  // create a second submission. Editing the code makes it a new attempt.
  const attemptKey = useRef<string | null>(null);

  const submit = useMutation({
    mutationFn: async (body: string): Promise<CreatedSubmission> => {
      attemptKey.current ??= newIdempotencyKey();
      const { data, error, response } = await fetchClient.POST('/v1/labs/{labId}/submissions', {
        params: { path: { labId }, header: { 'idempotency-key': attemptKey.current } },
        body: { language: 'cpp', code: body },
      });
      if (error !== undefined || !response.ok) throw toApiProblemError(error, response.status);
      // The OpenAPI schema does not describe the 201 body yet (post-lab-submissions.md §4.1 does).
      return data as unknown as CreatedSubmission;
    },
    onSuccess: async (created) => {
      attemptKey.current = null;
      if (userId !== undefined) rememberSubmission(userId, Number(labId), created);
      await navigate(`/student/submissions/${created.id}`);
    },
    onError: (err) => {
      const apiError = toApiProblemError(err);
      if (apiError.slug === 'lab-closed') setClosedByServer(true);
      setProblem(apiError);
    },
  });

  function onCodeChange(value: string) {
    setCode(value);
    attemptKey.current = null;
    if (codeError) setCodeError(null);
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setCodeError(
        `${file.name} is too large; the limit is ${MAX_CODE_LENGTH.toLocaleString()} characters.`,
      );
      return;
    }
    onCodeChange(await file.text());
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem(null);
    const invalid = validateCode(code);
    setCodeError(invalid);
    if (!invalid) submit.mutate(code);
  }

  const open = isOpen(data.deadline) && !closedByServer;
  const recent = userId !== undefined ? readRecentSubmissions(userId, Number(labId)) : [];

  return (
    <div className="space-y-6">
      <Link
        to={`/student/classes/${data.classId}`}
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Labs
      </Link>

      <PageHeader
        title={data.title ?? 'Lab'}
        description={`Deadline ${formatDateTime(data.deadline)} · ${formatRelative(data.deadline)}`}
        actions={
          <>
            {data.publishedAt ? <Badge tone="success">Marks published</Badge> : null}
            <OpenBadge deadline={closedByServer ? undefined : data.deadline} />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Statement</CardTitle>
              <CardDescription className="font-mono text-xs">
                Time limit {data.timeLimitMs} ms · Memory limit {data.memoryLimitMb} MB · C++
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed whitespace-pre-wrap">
                <RichText text={data.statement} />
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Submit</CardTitle>
              <CardDescription>
                {open
                  ? 'You can submit as many times as you like before the deadline. Your latest submission is the one that counts.'
                  : 'This lab is closed. Submissions are no longer accepted.'}
              </CardDescription>
            </CardHeader>
            {/* Closed while the student was typing: keep the form so the code can still be copied. */}
            {closedAtLoad && !open ? null : (
              <CardContent>
                <form onSubmit={onSubmit} className="space-y-4" noValidate>
                  <ProblemAlert error={problem} />

                  <Field name="code" invalid={Boolean(codeError)}>
                    <FieldLabel>Your C++ code</FieldLabel>
                    <Textarea
                      value={code}
                      onValueChange={onCodeChange}
                      disabled={!open || submit.isPending}
                      spellCheck={false}
                      autoComplete="off"
                      placeholder={'#include <iostream>\n\nint main() {\n  return 0;\n}'}
                      className="min-h-80 font-mono text-[13px] [font-variant-ligatures:none]"
                    />
                    <FieldDescription>
                      {code.length.toLocaleString()} / {MAX_CODE_LENGTH.toLocaleString()} characters
                    </FieldDescription>
                    {codeError ? <FieldError>{codeError}</FieldError> : null}
                  </Field>

                  <div className="flex gap-2.5 rounded-[5px] border border-border bg-surface-muted/50 px-3.5 py-3 text-xs/relaxed text-muted">
                    <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    <p>{data.reviewNotice}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="text-xs text-muted">
                      <span className="sr-only">Load a .cpp file</span>
                      <input
                        type="file"
                        accept=".cpp,.cc,.cxx,.c++,.txt,text/plain"
                        onChange={(e) => void onFile(e)}
                        disabled={!open || submit.isPending}
                        className="text-xs file:mr-3 file:cursor-pointer file:rounded-[5px] file:border file:border-border-strong file:bg-transparent file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-surface-muted disabled:opacity-45"
                      />
                    </label>
                    <Button type="submit" disabled={!open || submit.isPending}>
                      <Send className="size-3.5" aria-hidden="true" />
                      {submit.isPending ? 'Submitting…' : 'Submit'}
                    </Button>
                  </div>
                </form>
              </CardContent>
            )}
          </Card>
        </div>

        <aside className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Constraints</CardTitle>
              <CardDescription>
                Checked after your code is Accepted. A TA confirms every deduction.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3">
                {(data.constraints ?? []).map((c) => (
                  <li key={c.code} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold">{c.code}</span>
                      <span className="font-mono text-xs text-muted tabular-nums">
                        −{c.deduction} pts
                      </span>
                    </div>
                    <p className="text-sm">
                      <RichText text={c.text} />
                    </p>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Your submissions</CardTitle>
              <CardDescription>Made from this browser. The latest one counts.</CardDescription>
            </CardHeader>
            <CardContent>
              {recent.length === 0 ? (
                <p className="text-sm text-muted">None yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {recent.map((s, i) => (
                    <li key={s.id} className="flex items-center justify-between gap-2 py-2">
                      <Link
                        to={`/student/submissions/${s.id}`}
                        className="font-mono text-sm underline-offset-4 hover:underline"
                      >
                        #{s.id}
                      </Link>
                      <span className="flex items-center gap-2 text-xs text-muted">
                        {formatRelative(s.createdAt)}
                        {i === 0 ? <Badge tone="primary">Latest</Badge> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
