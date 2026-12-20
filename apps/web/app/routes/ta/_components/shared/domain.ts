import type { BadgeTone } from '~/components/ui/badge';

export type LabPhase = 'open' | 'closed' | 'published';

export const LAB_PHASE_META: Record<LabPhase, { label: string; tone: BadgeTone }> = {
  open: { label: 'Open', tone: 'primary' },
  closed: { label: 'Closed', tone: 'warning' },
  published: { label: 'Published', tone: 'success' },
};

export function deriveLabPhase(
  deadline?: string,
  publishedAt?: string | null,
  now: number = Date.now(),
): LabPhase {
  if (publishedAt) return 'published';
  if (deadline) {
    const parsed = Date.parse(deadline);
    if (!Number.isNaN(parsed) && parsed <= now) return 'closed';
  }
  return 'open';
}

export type PublishGateState =
  | { status: 'published'; publishedAt: string }
  | { status: 'open'; deadline: string }
  | { status: 'pending'; count: number }
  | { status: 'ready' };

export function derivePublishGate(
  lab: { deadline?: string; publishedAt?: string | null } | undefined,
  queue: { provisional?: boolean; pending?: number } | undefined,
  now: number = Date.now(),
): PublishGateState {
  if (lab?.publishedAt) {
    return { status: 'published', publishedAt: lab.publishedAt };
  }
  const deadlineMs = lab?.deadline ? Date.parse(lab.deadline) : Number.NaN;
  const isBeforeDeadline = !Number.isNaN(deadlineMs) && deadlineMs > now;
  if (queue?.provisional || isBeforeDeadline) {
    return { status: 'open', deadline: lab?.deadline ?? '' };
  }
  const pending = queue?.pending ?? 0;
  if (pending > 0) {
    return { status: 'pending', count: pending };
  }
  return { status: 'ready' };
}

export type VerdictKind = 'pass' | 'violation' | 'unsure';

export const VERDICT_META: Record<
  VerdictKind,
  { label: string; tone: BadgeTone; gutterClass: string }
> = {
  pass: {
    label: 'Pass',
    tone: 'success',
    gutterClass: 'border-l-success bg-success-surface',
  },
  violation: {
    label: 'Violation',
    tone: 'danger',
    gutterClass: 'border-l-danger bg-danger-surface',
  },
  unsure: {
    label: 'Unsure',
    tone: 'warning',
    gutterClass: 'border-l-warning bg-warning-surface',
  },
};

export function normalizeVerdict(raw?: string | null): VerdictKind {
  if (raw === 'pass' || raw === 'violation' || raw === 'unsure') return raw;
  return 'unsure';
}

export const UNSURE_REASON_LABEL: Record<string, string> = {
  model_unsure: 'Model uncertain',
  bad_schema: 'Invalid model output',
  evidence_mismatch: 'Evidence mismatch',
  timeout: 'Checker timed out',
  cost_limit: 'Cost limit reached',
  model_off: 'Model checker disabled',
};

export interface EvidenceLine {
  line?: number;
  text?: string;
}

export interface VerdictLike {
  verdict?: string;
  evidence?: EvidenceLine[];
  decision?: {
    verdict?: string;
    evidence?: EvidenceLine[];
  } | null;
}

function extractLines(evidence?: EvidenceLine[]): number[] {
  if (!evidence) return [];
  const seen = new Set<number>();
  const out: number[] = [];
  for (const entry of evidence) {
    if (typeof entry.line === 'number' && Number.isInteger(entry.line) && entry.line > 0) {
      if (!seen.has(entry.line)) {
        seen.add(entry.line);
        out.push(entry.line);
      }
    }
  }
  return out;
}

export function effectiveVerdict(item: VerdictLike): {
  kind: VerdictKind;
  lines: number[];
  decidedByTa: boolean;
} {
  if (item.decision) {
    return {
      kind: normalizeVerdict(item.decision.verdict),
      lines: extractLines(item.decision.evidence),
      decidedByTa: true,
    };
  }
  return {
    kind: normalizeVerdict(item.verdict),
    lines: extractLines(item.evidence),
    decidedByTa: false,
  };
}

/**
 * The lines of submitted code as the API counts them (`codeLines` in apps/api/src/routes/gate.ts):
 * split on LF or CRLF, and a final newline does not start another line.
 */
export function codeLines(code: string): string[] {
  const lines = code.split(/\r?\n/);
  if (lines.length > 1 && lines.at(-1) === '') lines.pop();
  return lines;
}

export function parseLineNumbers(
  raw: string,
  maxLine: number,
): { ok: true; lines: number[] } | { ok: false; error: string } {
  const tokens = raw
    .split(/[\s,]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    return { ok: false, error: 'Enter at least one line number.' };
  }

  const lines: number[] = [];
  const seen = new Set<number>();

  for (const token of tokens) {
    if (!/^\d+$/.test(token)) {
      return { ok: false, error: `Invalid line number: "${token}".` };
    }
    const line = Number.parseInt(token, 10);
    if (line < 1 || line > maxLine) {
      return { ok: false, error: `Line ${line} is out of range (1–${maxLine}).` };
    }
    if (seen.has(line)) {
      return { ok: false, error: `Duplicate line number: ${line}.` };
    }
    seen.add(line);
    lines.push(line);
  }

  return { ok: true, lines };
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function getLocalTimeZoneLabel(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' }).formatToParts(date);
    const tz = parts.find((part) => part.type === 'timeZoneName')?.value;
    if (tz) return tz;
  } catch {
    // Fallback to numeric offset below
  }
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return mins === 0 ? `GMT${sign}${hours}` : `GMT${sign}${hours}:${String(mins).padStart(2, '0')}`;
}

function formatDurationShort(absMs: number): string {
  const minutes = Math.round(absMs / 60_000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(absMs / 3_600_000);
  if (hours < 24) return `${hours}h`;
  const days = Math.max(1, Math.floor(absMs / 86_400_000));
  if (days < 30) return `${days}d`;
  const months = Math.round(days / 30);
  return `${months}mo`;
}

export function formatRelativeTime(iso?: string, now: number = Date.now()): string {
  if (!iso) return '—';
  const target = Date.parse(iso);
  if (Number.isNaN(target)) return '';
  const diff = target - now;
  const short = formatDurationShort(Math.abs(diff));
  if (short === 'now') return 'just now';
  return diff >= 0 ? `in ${short}` : `${short} ago`;
}

export function formatDeadlineRelative(iso?: string, now: number = Date.now()): string {
  if (!iso) return '';
  const target = Date.parse(iso);
  if (Number.isNaN(target)) return '';
  const diff = target - now;
  const short = formatDurationShort(Math.abs(diff));
  if (short === 'now') return diff >= 0 ? 'due now' : 'just closed';
  return diff >= 0 ? `due in ${short}` : `closed ${short} ago`;
}

export function formatLineRanges(lines: number[]): string {
  const sorted = [...new Set(lines.filter((n) => Number.isInteger(n) && n > 0))].sort(
    (a, b) => a - b,
  );
  if (sorted.length === 0) return '';
  const parts: string[] = [];
  let start = sorted[0]!;
  let prev = sorted[0]!;
  for (let i = 1; i < sorted.length; i++) {
    const curr = sorted[i]!;
    if (curr === prev + 1) {
      prev = curr;
    } else {
      parts.push(start === prev ? String(start) : `${start}–${prev}`);
      start = curr;
      prev = curr;
    }
  }
  parts.push(start === prev ? String(start) : `${start}–${prev}`);
  return parts.join(', ');
}

export function toRfc3339Local(localDateTime: string): string {
  const trimmed = localDateTime.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return trimmed;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  const date = new Date(year, month - 1, day, hour, minute, second);
  if (Number.isNaN(date.getTime())) return trimmed;

  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const absOffset = Math.abs(offsetMinutes);
  const offHours = String(Math.floor(absOffset / 60)).padStart(2, '0');
  const offMins = String(absOffset % 60).padStart(2, '0');
  const secStr = String(second).padStart(2, '0');

  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${secStr}${sign}${offHours}:${offMins}`;
}
