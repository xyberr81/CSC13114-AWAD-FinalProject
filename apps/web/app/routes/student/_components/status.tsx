import { Badge, type BadgeTone } from '~/components/ui/badge';

// pa3-api.md §5.1
export type JudgeStatus =
  | 'queued'
  | 'judging'
  | 'accepted'
  | 'wrong_answer'
  | 'compile_error'
  | 'time_limit'
  | 'memory_limit'
  | 'runtime_error';

const STATUS: Record<JudgeStatus, { label: string; short: string; tone: BadgeTone }> = {
  queued: { label: 'Queued', short: 'Queued', tone: 'neutral' },
  judging: { label: 'Judging', short: 'Judging', tone: 'warning' },
  accepted: { label: 'Accepted', short: 'AC', tone: 'success' },
  wrong_answer: { label: 'Wrong answer', short: 'WA', tone: 'danger' },
  compile_error: { label: 'Compile error', short: 'CE', tone: 'danger' },
  time_limit: { label: 'Time limit exceeded', short: 'TLE', tone: 'danger' },
  memory_limit: { label: 'Memory limit exceeded', short: 'MLE', tone: 'danger' },
  runtime_error: { label: 'Runtime error', short: 'RE', tone: 'danger' },
};

function lookup(status: string | undefined) {
  return (
    STATUS[status as JudgeStatus] ?? { label: status ?? 'Unknown', short: '?', tone: 'neutral' }
  );
}

export function isPending(status: string | undefined): boolean {
  return status === undefined || status === 'queued' || status === 'judging';
}

export function StatusBadge({ status, short = false }: { status?: string; short?: boolean }) {
  const s = lookup(status);
  return (
    <Badge tone={s.tone} className={short ? 'font-mono' : undefined} title={s.label}>
      {short ? s.short : s.label}
    </Badge>
  );
}

export function statusLabel(status: string | undefined): string {
  return lookup(status).label;
}
