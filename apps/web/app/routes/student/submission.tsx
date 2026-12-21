import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Clock, Loader2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError, type ApiProblemError } from '~/api/problem';
import type { paths } from '~/api/schema';
import { Badge } from '~/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { PageHeader } from '~/components/ui/page-header';
import { ProblemAlert } from '~/components/ui/problem-alert';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '~/components/ui/table';
import { AppealDialog } from './_components/appeal-dialog';
import type { Appeal } from './_components/appeals';
import { formatDateTime, formatRelative, isOpen } from './_components/deadline';
import { RichText } from './_components/rich-text';
import { isPending, StatusBadge, statusLabel } from './_components/status';

export const POLL_MS = 1500;
// A TA answers appeals by hand: check now and then while one is waiting.
export const APPEAL_POLL_MS = 30_000;

type Submission =
  paths['/v1/submissions/{submissionId}']['get']['responses'][200]['content']['application/json'];
type Marks = NonNullable<Submission['marks']>;

type Publication = 'published' | 'unpublished' | 'loading' | 'unknown';

// Whether marks are out is on the lab, which may still be loading or may have failed to load.
function publicationOf(
  lab: { publishedAt?: string | null } | undefined,
  failed: boolean,
): Publication {
  if (lab) return lab.publishedAt ? 'published' : 'unpublished';
  return failed ? 'unknown' : 'loading';
}

const NO_MARKS: Record<Publication, string> = {
  published: 'This is not your counted submission. Only your latest submission is marked.',
  unpublished: 'Not published yet. Your TA reviews every deduction before marks are published.',
  loading: 'Checking whether marks are published…',
  unknown: 'Could not check whether marks are published. Reload the page to try again.',
};

function formatMemory(kb: number | null | undefined): string {
  if (kb === null || kb === undefined) return '—';
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

export default function StudentSubmissionPage() {
  const submissionId = useParams().submissionId ?? '';

  const queryClient = useQueryClient();
  const [refused, setRefused] = useState<ApiProblemError | null>(null);
  const submissionQuery = $api.queryOptions('get', '/v1/submissions/{submissionId}', {
    params: { path: { submissionId } },
  });
  // Until the API pushes results (SSE), ask again while the judge is still working. TanStack Query
  // does not stop an interval on an error, so a submission that cannot be read must stop it here.
  const submission = $api.useQuery(
    'get',
    '/v1/submissions/{submissionId}',
    { params: { path: { submissionId } } },
    {
      refetchInterval: ({ state }) => {
        if (state.status !== 'success') return false;
        if (isPending(state.data?.status)) return POLL_MS;
        return state.data?.appeals?.some((a) => a.status === 'pending') ? APPEAL_POLL_MS : false;
      },
    },
  );
  const labId = submission.data?.labId;
  const lab = $api.useQuery(
    'get',
    '/v1/labs/{labId}',
    { params: { path: { labId: String(labId ?? '') } } },
    { enabled: labId !== undefined },
  );

  // A failed re-read keeps the page: replacing it would throw away an appeal being typed.
  const data = submission.data;
  if (!data) {
    if (submission.isError) return <ProblemAlert error={toApiProblemError(submission.error)} />;
    return <div className="h-64 animate-pulse rounded-[6px] border border-border bg-surface" />;
  }

  const pending = isPending(data.status);
  const tests = data.tests ?? [];

  return (
    <div className="space-y-6">
      <Link
        to={`/student/labs/${data.labId}`}
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        {lab.data?.title ?? 'Lab'}
      </Link>

      <PageHeader
        title={`Submission #${data.id}`}
        description={`Submitted ${formatDateTime(data.createdAt)} · C++`}
        actions={<StatusBadge status={data.status} />}
      />

      {submission.isError ? <ProblemAlert error={toApiProblemError(submission.error)} /> : null}

      <Card>
        <CardHeader>
          <CardTitle>Judge result</CardTitle>
          <CardDescription aria-live="polite">
            {pending && submission.isError ? (
              `${statusLabel(data.status)}. Reload the page to ask again.`
            ) : pending ? (
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                {statusLabel(data.status)}… this page updates by itself.
              </span>
            ) : data.status === 'compile_error' ? (
              'Your code did not compile, so no test was run.'
            ) : (
              `${statusLabel(data.status)}. Test inputs and expected outputs are not shown.`
            )}
          </CardDescription>
        </CardHeader>
        {tests.length > 0 ? (
          <CardContent>
            <Table>
              <TableHead>
                <tr>
                  <TableHeaderCell>Test</TableHeaderCell>
                  <TableHeaderCell>Result</TableHeaderCell>
                  <TableHeaderCell className="text-right">Time</TableHeaderCell>
                  <TableHeaderCell className="text-right">Memory</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {tests.map((t) => (
                  <TableRow key={t.position}>
                    <TableCell className="font-mono">#{t.position}</TableCell>
                    <TableCell>
                      <StatusBadge status={t.status} short />
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {t.timeMs === null || t.timeMs === undefined ? '—' : `${t.timeMs} ms`}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {formatMemory(t.memoryKb)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        ) : null}
      </Card>

      <ProblemAlert error={refused} />
      {pending ? null : (
        <MarksCard
          submissionId={submissionId}
          marks={data.marks ?? null}
          appeals={data.appeals ?? []}
          publication={publicationOf(lab.data, lab.isError)}
          accepted={data.status === 'accepted'}
          onAppealed={() => {
            setRefused(null);
            void queryClient.invalidateQueries(submissionQuery);
          }}
          onOutdated={(problem) => {
            // The appeal made from another tab shows on the page; the other refusals need a reason.
            setRefused(problem.slug === 'appeal-exists' ? null : problem);
            void queryClient.invalidateQueries(submissionQuery);
          }}
        />
      )}
    </div>
  );
}

function MarksCard({
  submissionId,
  marks,
  appeals,
  publication,
  accepted,
  onAppealed,
  onOutdated,
}: {
  submissionId: string;
  marks: Marks | null;
  appeals: Appeal[];
  publication: Publication;
  accepted: boolean;
  onAppealed: () => void;
  onOutdated: (problem: ApiProblemError) => void;
}) {
  if (!marks) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Mark</CardTitle>
          <CardDescription className="inline-flex items-center gap-1.5">
            <Clock className="size-3.5" aria-hidden="true" />
            {NO_MARKS[publication]}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const deductions = marks.deductions ?? [];
  const appealOpen = isOpen(marks.appealsUntil);
  const byCode = new Map(appeals.map((a) => [a.constraint?.code, a]));
  const removed = appeals.filter((a) => a.status === 'accepted');

  return (
    <Card>
      <CardHeader>
        <CardTitle>Mark</CardTitle>
        <p className="font-mono text-4xl font-semibold tabular-nums">
          {marks.score}
          <span className="text-xl text-muted">/10</span>
        </p>
        <CardDescription>
          {!accepted
            ? 'Only an Accepted submission earns marks.'
            : deductions.length === 0
              ? 'No deductions.'
              : `${deductions.length} deduction${deductions.length > 1 ? 's' : ''}, each confirmed by your TA.`}
        </CardDescription>
        {deductions.length > 0 && marks.appealsUntil ? (
          <p className="text-xs text-muted">
            {appealOpen
              ? `You can appeal a deduction until ${formatDateTime(marks.appealsUntil)} (${formatRelative(marks.appealsUntil)}).`
              : `Appeals closed on ${formatDateTime(marks.appealsUntil)}.`}
          </p>
        ) : null}
      </CardHeader>
      {deductions.length > 0 || removed.length > 0 ? (
        <CardContent className="space-y-5">
          {deductions.map((d) => {
            const code = d.constraint?.code ?? '';
            const appeal = byCode.get(code);
            return (
              <section key={code} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-mono text-sm font-semibold">{code}</h3>
                  <div className="flex items-center gap-3">
                    {appeal ? (
                      <AppealBadge status={appeal.status} />
                    ) : appealOpen && accepted ? (
                      <AppealDialog
                        submissionId={submissionId}
                        constraint={{
                          code,
                          text: d.constraint?.text ?? '',
                          deduction: d.constraint?.deduction ?? 0,
                        }}
                        onAppealed={onAppealed}
                        onOutdated={onOutdated}
                      />
                    ) : null}
                    <span className="font-mono text-sm text-danger tabular-nums">
                      −{d.constraint?.deduction}
                    </span>
                  </div>
                </div>
                <p className="text-sm text-muted">
                  <RichText text={d.constraint?.text} />
                </p>
                {(d.evidence ?? []).map((e) => (
                  <pre
                    key={e.line}
                    className="flex overflow-x-auto rounded-[5px] border border-border border-l-2 border-l-danger bg-background py-1.5 font-mono text-[13px] [font-variant-ligatures:none]"
                  >
                    <span className="w-10 shrink-0 pr-3 text-right text-muted select-none">
                      {e.line}
                    </span>
                    <code className="pr-3">{e.text}</code>
                  </pre>
                ))}
                {appeal ? <AppealThread appeal={appeal} /> : null}
              </section>
            );
          })}

          {removed.length > 0 ? (
            <section className="space-y-3 border-t border-border pt-4">
              <h3 className="text-sm font-semibold">Removed after appeal</h3>
              {removed.map((a) => (
                <div key={a.id} className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold">
                      <Undo2 className="size-3.5 text-success" aria-hidden="true" />
                      {a.constraint?.code}
                    </span>
                    <span className="font-mono text-sm text-success tabular-nums">
                      −{a.constraint?.deduction} removed
                    </span>
                  </div>
                  <AppealThread appeal={a} />
                </div>
              ))}
            </section>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );
}

const APPEAL_BADGE = {
  pending: { tone: 'warning', label: 'Appeal pending' },
  accepted: { tone: 'success', label: 'Appeal accepted' },
  rejected: { tone: 'neutral', label: 'Appeal rejected' },
} as const;

function AppealBadge({ status = 'pending' }: { status?: Appeal['status'] }) {
  const b = APPEAL_BADGE[status];
  return <Badge tone={b.tone}>{b.label}</Badge>;
}

function AppealThread({ appeal }: { appeal: Appeal }) {
  return (
    <dl className="space-y-2 rounded-[5px] border border-border bg-surface-muted/40 px-3.5 py-3 text-sm">
      <div>
        <dt className="text-xs text-muted">Your appeal · {formatDateTime(appeal.createdAt)}</dt>
        <dd className="whitespace-pre-wrap">{appeal.reason}</dd>
      </div>
      {appeal.response ? (
        <div>
          <dt className="text-xs text-muted">
            Your TA · {appeal.status} · {formatDateTime(appeal.decidedAt ?? undefined)}
          </dt>
          <dd className="whitespace-pre-wrap">{appeal.response}</dd>
        </div>
      ) : (
        <p className="text-xs text-muted">Waiting for your TA. This page checks for an answer.</p>
      )}
    </dl>
  );
}
