import { Lock } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '~/components/ui/badge';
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
import { PageHeader } from '~/components/ui/page-header';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '~/components/ui/table';
import { Tabs, TabsList, TabsPanel, TabsTab } from '~/components/ui/tabs';
import { LAB, SUBMISSIONS, type SubmissionRow } from './_data';
import { VerdictBadge } from './_verdict';

const needsReview = (s: SubmissionRow) =>
  !s.decided && Object.values(s.verdicts).some((v) => v !== 'pass');

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-[6px] border border-border bg-surface px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className={['mt-1 font-mono text-lg font-semibold tabular-nums', tone].join(' ')}>
        {value}
      </p>
    </div>
  );
}

function SubmissionTable({ rows }: { rows: SubmissionRow[] }) {
  return (
    <Table>
      <TableHead>
        <TableRow className="hover:bg-transparent">
          <TableHeaderCell>Submission</TableHeaderCell>
          <TableHeaderCell>Student</TableHeaderCell>
          {LAB.constraints.map((c) => (
            <TableHeaderCell key={c.code} className="font-mono">
              {c.code}
            </TableHeaderCell>
          ))}
          <TableHeaderCell>TA</TableHeaderCell>
          <TableHeaderCell className="text-right">Submitted</TableHeaderCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((s) => (
          <TableRow key={s.id}>
            <TableCell>
              <Link
                to="/mock/review"
                className="font-mono text-foreground underline-offset-4 hover:underline"
              >
                #{s.id}
              </Link>
            </TableCell>
            <TableCell className="font-mono text-muted">{s.student}</TableCell>
            {LAB.constraints.map((c) => (
              <TableCell key={c.code}>
                <VerdictBadge verdict={s.verdicts[c.code] ?? 'unsure'} />
              </TableCell>
            ))}
            <TableCell>
              {s.decided ? (
                <Badge tone="neutral">Decided</Badge>
              ) : (
                <span className="text-xs text-muted">—</span>
              )}
            </TableCell>
            <TableCell className="text-right font-mono text-xs text-muted">
              {s.submittedAt}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default function MockLab() {
  const pending = SUBMISSIONS.filter(needsReview);
  const decided = SUBMISSIONS.filter((s) => s.decided).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs text-muted">
        <Badge tone="primary" className="font-mono">
          {LAB.classCode}
        </Badge>
        <span>{LAB.className}</span>
      </div>

      <PageHeader
        title={LAB.title}
        description={`Due ${LAB.dueAt} · ${LAB.constraints.length} constraints`}
        actions={
          <>
            <Button variant="secondary">Export CSV</Button>
            <Dialog>
              <DialogTrigger className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-[5px] bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:opacity-90">
                <Lock className="size-3.5" aria-hidden="true" />
                Publish marks
              </DialogTrigger>
              <DialogBackdrop />
              <DialogContent>
                <DialogTitle>Publish is blocked</DialogTitle>
                <DialogDescription>
                  {pending.length} submissions still have a queued verdict without a TA decision.
                  Students see marks only after every one is decided.
                </DialogDescription>
                <ul className="mt-4 space-y-1.5 border-l-2 border-l-warning pl-3 font-mono text-xs text-muted">
                  {pending.map((s) => (
                    <li key={s.id}>
                      #{s.id} · {s.student}
                    </li>
                  ))}
                </ul>
                <div className="mt-6 flex justify-end gap-2">
                  <DialogClose className="h-9 cursor-pointer rounded-[5px] border border-border-strong px-4 text-sm font-medium hover:bg-surface-muted">
                    Close
                  </DialogClose>
                </div>
              </DialogContent>
            </Dialog>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Accepted submissions" value={String(SUBMISSIONS.length)} />
        <Stat label="Need review" value={String(pending.length)} tone="text-warning" />
        <Stat label="Decided" value={`${decided}/${SUBMISSIONS.length}`} />
        <Stat label="Violations" value="4" tone="text-danger" />
      </div>

      <Tabs defaultValue="queue">
        <TabsList aria-label="Submissions">
          <TabsTab value="queue">
            Review queue{' '}
            <span className="ml-1 font-mono text-xs text-warning">{pending.length}</span>
          </TabsTab>
          <TabsTab value="all">
            All <span className="ml-1 font-mono text-xs text-muted">{SUBMISSIONS.length}</span>
          </TabsTab>
          <TabsTab value="constraints">Constraints</TabsTab>
        </TabsList>
        <TabsPanel value="queue">
          <SubmissionTable rows={pending} />
        </TabsPanel>
        <TabsPanel value="all">
          <SubmissionTable rows={SUBMISSIONS} />
        </TabsPanel>
        <TabsPanel value="constraints">
          <ul className="divide-y divide-border rounded-[6px] border border-border bg-surface">
            {LAB.constraints.map((c) => (
              <li key={c.code} className="flex flex-wrap items-baseline gap-3 px-4 py-3 text-sm">
                <code className="font-mono text-xs font-semibold">{c.code}</code>
                <span className="text-muted">{c.text}</span>
              </li>
            ))}
          </ul>
        </TabsPanel>
      </Tabs>
    </div>
  );
}
