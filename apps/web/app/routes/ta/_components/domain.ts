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
