import { Badge } from '~/components/ui/badge';

const DATE_TIME = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZoneName: 'short',
});

const RELATIVE = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
];

export function formatDateTime(iso: string | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : DATE_TIME.format(date);
}

export function formatRelative(iso: string | undefined, now = Date.now()): string {
  if (!iso) return '';
  const diff = Date.parse(iso) - now;
  if (Number.isNaN(diff)) return '';
  for (const [unit, ms] of UNITS) {
    if (Math.abs(diff) >= ms) return RELATIVE.format(Math.round(diff / ms), unit);
  }
  return RELATIVE.format(0, 'minute');
}

// Still open at the deadline itself, as on the server (post-lab-submissions.md §4.1), which has the
// last word: it answers 409 lab-closed after the deadline.
export function isOpen(deadline: string | undefined, now = Date.now()): boolean {
  if (!deadline) return false;
  return Date.parse(deadline) >= now;
}

export function OpenBadge({ deadline }: { deadline?: string }) {
  return isOpen(deadline) ? <Badge tone="success">Open</Badge> : <Badge>Closed</Badge>;
}
