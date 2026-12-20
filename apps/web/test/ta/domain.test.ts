import { describe, expect, it } from 'vitest';
import {
  codeLines,
  deriveLabPhase,
  derivePublishGate,
  effectiveVerdict,
  parseLineNumbers,
  toRfc3339Local,
} from '~/routes/ta/_components/shared/domain';

describe('deriveLabPhase', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');

  it('returns published when publishedAt is set regardless of deadline', () => {
    expect(deriveLabPhase('2026-12-20T12:00:00Z', '2026-12-16T10:00:00Z', now)).toBe('published');
  });

  it('returns closed when deadline is in the past or equal to now', () => {
    expect(deriveLabPhase('2026-12-16T11:59:59Z', null, now)).toBe('closed');
    expect(deriveLabPhase('2026-12-16T12:00:00Z', null, now)).toBe('closed');
  });

  it('returns open when deadline is in the future and not published', () => {
    expect(deriveLabPhase('2026-12-16T12:00:01Z', null, now)).toBe('open');
  });
});

describe('derivePublishGate', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');

  it('returns published when lab has publishedAt', () => {
    expect(
      derivePublishGate(
        { deadline: '2026-12-10T00:00:00Z', publishedAt: '2026-12-11T00:00:00Z' },
        { provisional: false, pending: 0 },
        now,
      ),
    ).toEqual({ status: 'published', publishedAt: '2026-12-11T00:00:00Z' });
  });

  it('returns open when queue is provisional or deadline is in the future', () => {
    expect(
      derivePublishGate(
        { deadline: '2026-12-20T00:00:00Z', publishedAt: null },
        { provisional: true, pending: 0 },
        now,
      ),
    ).toEqual({ status: 'open', deadline: '2026-12-20T00:00:00Z' });
  });

  it('returns pending when closed and pending verdicts remain', () => {
    expect(
      derivePublishGate(
        { deadline: '2026-12-10T00:00:00Z', publishedAt: null },
        { provisional: false, pending: 3 },
        now,
      ),
    ).toEqual({ status: 'pending', count: 3 });
  });

  it('returns ready when closed and pending is zero', () => {
    expect(
      derivePublishGate(
        { deadline: '2026-12-10T00:00:00Z', publishedAt: null },
        { provisional: false, pending: 0 },
        now,
      ),
    ).toEqual({ status: 'ready' });
  });
});

describe('effectiveVerdict', () => {
  it('uses checker verdict and evidence when no TA decision exists', () => {
    expect(
      effectiveVerdict({
        verdict: 'violation',
        evidence: [
          { line: 12, text: 'std::sort(a.begin(), a.end());' },
          { line: 12, text: 'duplicate line' },
          { line: 18, text: 'std::sort(b.begin(), b.end());' },
        ],
        decision: null,
      }),
    ).toEqual({ kind: 'violation', lines: [12, 18], decidedByTa: false });
  });

  it('prefers TA decision over checker verdict', () => {
    expect(
      effectiveVerdict({
        verdict: 'unsure',
        evidence: [{ line: 5, text: 'maybe' }],
        decision: {
          verdict: 'pass',
          evidence: [],
        },
      }),
    ).toEqual({ kind: 'pass', lines: [], decidedByTa: true });
  });
});

describe('parseLineNumbers', () => {
  it('parses comma- and space-separated positive integers', () => {
    expect(parseLineNumbers('5, 12 20', 30)).toEqual({ ok: true, lines: [5, 12, 20] });
  });

  it('rejects empty input', () => {
    const res = parseLineNumbers('   ,  ', 30);
    expect(res.ok).toBe(false);
  });

  it('rejects out-of-range, non-integer, and duplicate line numbers', () => {
    expect(parseLineNumbers('0, 5', 30).ok).toBe(false);
    expect(parseLineNumbers('31', 30).ok).toBe(false);
    expect(parseLineNumbers('4.5', 30).ok).toBe(false);
    expect(parseLineNumbers('abc', 30).ok).toBe(false);
    expect(parseLineNumbers('7, 7', 30).ok).toBe(false);
  });
});

describe('toRfc3339Local', () => {
  it('formats datetime-local strings as RFC 3339 with a timezone offset', () => {
    const formatted = toRfc3339Local('2026-12-20T23:59');
    expect(formatted).toMatch(/^2026-12-20T23:59:00[+-]\d{2}:\d{2}$/);
  });

  it('preserves seconds when provided', () => {
    const formatted = toRfc3339Local('2026-12-20T23:59:45');
    expect(formatted).toMatch(/^2026-12-20T23:59:45[+-]\d{2}:\d{2}$/);
  });
});

describe('codeLines', () => {
  it('counts lines the way the API does: a final newline does not start another line', () => {
    expect(codeLines('a\nb')).toEqual(['a', 'b']);
    expect(codeLines('a\nb\n')).toEqual(['a', 'b']);
    expect(codeLines('a\r\nb\r\n')).toEqual(['a', 'b']);
    expect(codeLines('a\n\n')).toEqual(['a', '']);
    expect(codeLines('')).toEqual(['']);
  });
});
