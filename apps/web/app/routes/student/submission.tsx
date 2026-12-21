import { ArrowLeft, Clock, Loader2 } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError } from '~/api/problem';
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
import { formatDateTime } from './_components/deadline';
import { RichText } from './_components/rich-text';
import { isPending, StatusBadge, statusLabel } from './_components/status';

export const POLL_MS = 1500;

interface Marks {
  score?: number;
  deductions?: {
    constraint?: { code?: string; text?: string; deduction?: number };
    evidence?: { line?: number; text?: string }[];
  }[];
}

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

  // Until the API pushes results (SSE), ask again while the judge is still working. TanStack Query
  // does not stop an interval on an error, so a submission that cannot be read must stop it here.
  const submission = $api.useQuery(
    'get',
    '/v1/submissions/{submissionId}',
    { params: { path: { submissionId } } },
    {
      refetchInterval: ({ state }) =>
        state.status === 'success' && isPending(state.data?.status) ? POLL_MS : false,
    },
  );
  const labId = submission.data?.labId;
  const lab = $api.useQuery(
    'get',
    '/v1/labs/{labId}',
    { params: { path: { labId: String(labId ?? '') } } },
    { enabled: labId !== undefined },
  );

  if (submission.isPending) {
    return <div className="h-64 animate-pulse rounded-[6px] border border-border bg-surface" />;
  }
  if (submission.isError) {
    return <ProblemAlert error={toApiProblemError(submission.error)} />;
  }

  const data = submission.data;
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

      <Card>
        <CardHeader>
          <CardTitle>Judge result</CardTitle>
          <CardDescription aria-live="polite">
            {pending ? (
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

      {pending ? null : (
        <MarksCard
          marks={data.marks ?? null}
          publication={publicationOf(lab.data, lab.isError)}
          accepted={data.status === 'accepted'}
        />
      )}
    </div>
  );
}

function MarksCard({
  marks,
  publication,
  accepted,
}: {
  marks: Marks | null;
  publication: Publication;
  accepted: boolean;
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
      </CardHeader>
      {deductions.length > 0 ? (
        <CardContent className="space-y-4">
          {deductions.map((d) => (
            <section key={d.constraint?.code} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-mono text-sm font-semibold">{d.constraint?.code}</h3>
                <span className="font-mono text-sm text-danger tabular-nums">
                  −{d.constraint?.deduction}
                </span>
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
            </section>
          ))}
        </CardContent>
      ) : null}
    </Card>
  );
}
