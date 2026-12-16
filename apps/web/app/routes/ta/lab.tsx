import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { $api } from '~/api/client';
import { toApiProblemError } from '~/api/problem';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { EmptyState } from '~/components/ui/empty-state';
import { Input } from '~/components/ui/field';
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
import { Tabs, TabsList, TabsPanel, TabsTab } from '~/components/ui/tabs';
import {
  LAB_PHASE_META,
  UNSURE_REASON_LABEL,
  deriveLabPhase,
  derivePublishGate,
  formatDateTime,
} from './_components/domain';
import { MarkdownPreview } from './_components/markdown-preview';
import { PublishDialog } from './_components/publish-dialog';
import { VerdictBadge } from './_components/verdict-badge';

const PAGE_SIZE = 20;

function StatCard({
  label,
  value,
  note,
  valueClassName = '',
}: {
  label: string;
  value: string;
  note?: string;
  valueClassName?: string;
}) {
  return (
    <div className="rounded-[6px] border border-border bg-surface px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p
        className={['mt-1 font-mono text-lg font-semibold tabular-nums', valueClassName].join(' ')}
      >
        {value}
      </p>
      {note ? <p className="mt-0.5 text-xs text-muted">{note}</p> : null}
    </div>
  );
}

export default function TaLabPage() {
  const { labId = '' } = useParams();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [lookupId, setLookupId] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);

  const labQuery = $api.useQuery(
    'get',
    '/v1/labs/{labId}',
    { params: { path: { labId } } },
    { enabled: Boolean(labId) },
  );

  const queueQuery = $api.useQuery(
    'get',
    '/v1/labs/{labId}/review-queue',
    {
      params: {
        path: { labId },
        query: { page: String(page), pageSize: String(PAGE_SIZE) },
      },
    },
    { enabled: Boolean(labId) },
  );

  const lab = labQuery.data;
  const queue = queueQuery.data;
  const phase = deriveLabPhase(lab?.deadline, lab?.publishedAt);
  const phaseMeta = LAB_PHASE_META[phase];
  const publishGate = derivePublishGate(lab, queue);

  const total = queue?.total ?? 0;
  const pending = queue?.pending ?? 0;
  const decided = Math.max(0, total - pending);
  const pageSize = queue?.pageSize ?? PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const items = queue?.items ?? [];

  async function handleOpenSubmission(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = lookupId.trim().replace(/^#/, '');
    if (!/^\d+$/.test(trimmed) || Number(trimmed) < 1) {
      setLookupError('Enter a numeric submission ID.');
      return;
    }
    setLookupError(null);
    await navigate(`/ta/submissions/${trimmed}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={lab?.classId ? `/ta/classes/${lab.classId}` : '/'}
          className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          {lab?.classId ? `Class #${lab.classId}` : 'Classes'}
        </Link>
        <Badge tone={phaseMeta.tone}>{phaseMeta.label}</Badge>
      </div>

      {labQuery.isError ? <ProblemAlert error={toApiProblemError(labQuery.error)} /> : null}

      <PageHeader
        title={lab?.title ?? `Lab #${labId}`}
        description={
          lab
            ? `Due ${formatDateTime(lab.deadline)} · ${lab.constraints?.length ?? 0} constraints`
            : 'Loading lab details…'
        }
        actions={
          lab ? (
            <PublishDialog
              labId={labId}
              labTitle={lab.title ?? `Lab #${labId}`}
              gate={publishGate}
            />
          ) : null
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Queued verdicts" value={String(total)} />
        <StatCard
          label="Pending decisions"
          value={String(pending)}
          valueClassName={pending > 0 ? 'text-warning' : 'text-success'}
        />
        <StatCard label="Decided" value={String(decided)} />
        <StatCard
          label="Status"
          value={phaseMeta.label}
          note={queue?.provisional ? 'Provisional (before deadline)' : undefined}
        />
      </div>

      <Tabs defaultValue="queue">
        <TabsList aria-label="Lab sections">
          <TabsTab value="queue">
            Review queue{' '}
            <span className="ml-1 font-mono text-xs text-muted tabular-nums">{total}</span>
          </TabsTab>
          <TabsTab value="details">Lab details</TabsTab>
        </TabsList>

        <TabsPanel value="queue" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted">
              Violations, unsure verdicts, and 10% sampled passes require a TA decision before
              publish.
            </p>
            <form
              onSubmit={(e) => void handleOpenSubmission(e)}
              className="flex items-center gap-2"
              noValidate
            >
              <label htmlFor="open-submission-id" className="sr-only">
                Open submission by ID
              </label>
              <Input
                id="open-submission-id"
                aria-label="Open submission by ID"
                placeholder="Submission ID (e.g. 42)"
                value={lookupId}
                onValueChange={(value) => {
                  setLookupId(value);
                  setLookupError(null);
                }}
                className="h-8 w-44 font-mono text-xs"
              />
              <Button type="submit" variant="secondary" size="sm">
                <Search className="size-3.5" aria-hidden="true" />
                Open
              </Button>
            </form>
          </div>

          {lookupError ? (
            <p className="text-right text-xs font-medium text-danger">{lookupError}</p>
          ) : null}

          {queueQuery.isError ? <ProblemAlert error={toApiProblemError(queueQuery.error)} /> : null}

          {queueQuery.isPending ? (
            <div className="space-y-2">
              {[0, 1, 2].map((key) => (
                <div
                  key={key}
                  className="h-12 animate-pulse rounded-[6px] border border-border bg-surface"
                />
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="size-7" aria-hidden="true" />}
              title="Review queue is empty"
              description="No verdicts are waiting in the review queue for this lab."
            />
          ) : (
            <>
              <Table>
                <TableHead>
                  <TableRow className="hover:bg-transparent">
                    <TableHeaderCell>Submission</TableHeaderCell>
                    <TableHeaderCell>Student</TableHeaderCell>
                    <TableHeaderCell>Constraint</TableHeaderCell>
                    <TableHeaderCell>Checker</TableHeaderCell>
                    <TableHeaderCell>TA decision</TableHeaderCell>
                    <TableHeaderCell className="text-right">Submitted</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.map((item) => {
                    const unsureLabel = item.unsureReason
                      ? (UNSURE_REASON_LABEL[item.unsureReason] ?? item.unsureReason)
                      : null;
                    return (
                      <TableRow key={`${item.submissionId}-${item.constraint?.code}`}>
                        <TableCell>
                          <Link
                            to={`/ta/submissions/${item.submissionId}`}
                            className="font-mono font-medium text-foreground underline-offset-4 hover:underline"
                          >
                            #{item.submissionId}
                          </Link>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted">
                          {item.student?.email ?? '—'}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <code className="font-mono text-xs font-semibold text-foreground">
                              {item.constraint?.code}
                            </code>
                            {typeof item.constraint?.deduction === 'number' ? (
                              <span className="font-mono text-xs text-muted">
                                -{item.constraint.deduction}
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-2">
                            <VerdictBadge verdict={item.verdict} />
                            <span className="font-mono text-[11px] text-muted">
                              {item.source}
                              {unsureLabel ? ` · ${unsureLabel}` : ''}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          {item.decision ? (
                            <VerdictBadge verdict={item.decision.verdict} />
                          ) : (
                            <Badge tone="warning">Pending</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-muted">
                          {formatDateTime(item.submittedAt)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              {total > pageSize ? (
                <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted">
                  <span className="font-mono tabular-nums">
                    Page {page} of {totalPages} ({total} total)
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="size-3.5" aria-hidden="true" />
                      Previous
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      Next
                      <ChevronRight className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </TabsPanel>

        <TabsPanel value="details" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Problem statement</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {lab?.statement ? (
                <MarkdownPreview source={lab.statement} />
              ) : (
                <p className="text-sm text-muted">—</p>
              )}
              <div className="flex flex-wrap gap-4 border-t border-border pt-3 font-mono text-xs text-muted">
                <span>Time limit: {lab?.timeLimitMs ?? '—'} ms</span>
                <span>Memory limit: {lab?.memoryLimitMb ?? '—'} MB</span>
              </div>
              {lab?.reviewNotice ? (
                <div className="rounded-[5px] border border-border bg-surface-muted/50 px-3.5 py-2.5 text-xs text-muted">
                  {lab.reviewNotice}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Constraints</CardTitle>
            </CardHeader>
            <CardContent>
              {lab?.constraints && lab.constraints.length > 0 ? (
                <ul className="divide-y divide-border">
                  {lab.constraints.map((c) => (
                    <li
                      key={c.code}
                      className="flex flex-wrap items-baseline justify-between gap-3 py-3 first:pt-0 last:pb-0 text-sm"
                    >
                      <div className="space-y-0.5">
                        <code className="font-mono text-xs font-semibold text-foreground">
                          {c.code}
                        </code>
                        <p className="text-xs text-muted">{c.text}</p>
                      </div>
                      <span className="font-mono text-xs font-medium text-danger tabular-nums">
                        -{c.deduction} pts
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">No constraints configured.</p>
              )}
            </CardContent>
          </Card>
        </TabsPanel>
      </Tabs>
    </div>
  );
}
