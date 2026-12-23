import { describe, expect, it } from 'vitest';
import {
  appendMarkdownBlock,
  defaultDeadlineLocal,
  expectedOutputWarnings,
  formatBytes,
  formatTestAsExample,
  jsonByteSize,
  moveItem,
  nextConstraintCode,
  pairTestFiles,
  parseStoredLabDraft,
  sumDeductions,
  textStats,
  validateLabDraft,
  type LabDraftValues,
} from '~/routes/ta/_components/lab-new/lab-authoring';

describe('pairTestFiles', () => {
  it('pairs .in and .out files by stem in natural numeric order and flags unmatched files', () => {
    const result = pairTestFiles([
      { name: '10.out', content: '10\n' },
      { name: '2.in', content: '2\n' },
      { name: '10.in', content: '10\n' },
      { name: '2.out', content: '2\n' },
      { name: '3.in', content: '3\n' },
      { name: 'notes.txt', content: 'ignore' },
    ]);

    expect(result.paired).toEqual([
      { label: '2', input: '2\n', expectedOutput: '2\n' },
      { label: '10', input: '10\n', expectedOutput: '10\n' },
    ]);
    expect(result.unmatched).toEqual(['notes.txt', '3.in']);
  });

  it('pairs input/output .txt, in/out .txt, DOMjudge .ans and Polygon 01 / 01.a layouts', () => {
    const result = pairTestFiles([
      { name: 'tests/input00.txt', content: 'a' },
      { name: 'tests/output00.txt', content: 'A' },
      { name: 'in01.txt', content: 'b' },
      { name: 'out01.txt', content: 'B' },
      { name: '02.in', content: 'c' },
      { name: '02.ans', content: 'C' },
      { name: '03', content: 'd' },
      { name: '03.a', content: 'D' },
    ]);

    expect(result.paired).toEqual([
      { label: '00', input: 'a', expectedOutput: 'A' },
      { label: '01', input: 'b', expectedOutput: 'B' },
      { label: '02', input: 'c', expectedOutput: 'C' },
      { label: '03', input: 'd', expectedOutput: 'D' },
    ]);
    expect(result.unmatched).toEqual([]);
    expect(result.duplicates).toEqual([]);
  });

  it('keeps the first file for a stem and reports later ones as duplicates', () => {
    const result = pairTestFiles([
      { name: 'a/01.in', content: 'first' },
      { name: 'b/01.in', content: 'second' },
      { name: '01.out', content: 'out' },
      { name: '01.ans', content: 'other out' },
    ]);

    expect(result.paired).toEqual([{ label: '01', input: 'first', expectedOutput: 'out' }]);
    expect(result.duplicates).toEqual(['b/01.in', '01.ans']);
  });
});

function draft(overrides: Partial<LabDraftValues> = {}): LabDraftValues {
  return {
    title: 'Lab 1',
    statement: 'Sort.',
    deadline: '2099-12-20T23:59',
    timeLimitMs: 1000,
    memoryLimitMb: 256,
    constraints: [{ code: 'C1', text: 'No std::sort.', deduction: '2' }],
    tests: [{ input: '', expectedOutput: '' }],
    ...overrides,
  };
}

describe('validateLabDraft', () => {
  it('accepts a draft that meets contract §4.1', () => {
    expect(validateLabDraft(draft())).toEqual({});
  });

  it('rejects a deadline in the past', () => {
    const errors = validateLabDraft(
      draft({ deadline: '2026-12-20T23:59' }),
      new Date(2026, 11, 21, 9, 0).getTime(),
    );
    expect(errors).toEqual({ deadline: 'Pick a deadline in the future.' });
  });

  it('reports every broken field at once, keyed like server pointers', () => {
    const errors = validateLabDraft(
      draft({
        title: '   ',
        statement: '',
        deadline: '2026-02-30T10:00',
        timeLimitMs: 6000,
        constraints: [
          { code: 'dup', text: 'x', deduction: '11' },
          { code: 'DUP', text: ' ', deduction: '1.5' },
          { code: 'X'.repeat(21), text: 'y'.repeat(4001), deduction: '' },
        ],
        tests: [],
      }),
    );

    expect(Object.keys(errors).sort()).toEqual(
      [
        'title',
        'statement',
        'deadline',
        'timeLimitMs',
        'constraints/0/deduction',
        'constraints/1/code',
        'constraints/1/text',
        'constraints/1/deduction',
        'constraints/2/code',
        'constraints/2/text',
        'constraints/2/deduction',
        'tests',
      ].sort(),
    );
    expect(errors['constraints/1/code']).toBe('Duplicate constraint code.');
  });

  it('limits titles to 200 characters, constraints to 50 and tests to 100', () => {
    const errors = validateLabDraft(
      draft({
        title: 'T'.repeat(201),
        constraints: Array.from({ length: 51 }, (_, i) => ({
          code: `C${i}`,
          text: 't',
          deduction: '0',
        })),
        tests: Array.from({ length: 101 }, () => ({ input: '', expectedOutput: '' })),
      }),
    );
    expect(Object.keys(errors).sort()).toEqual(['constraints', 'tests', 'title']);
  });
});

describe('payload size helpers', () => {
  it('counts UTF-8 bytes of the JSON payload and formats KB / MiB', () => {
    expect(jsonByteSize({ s: 'é' })).toBe(10);
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(6.5 * 1024 * 1024)).toBe('6.50 MiB');
  });
});

describe('test case helpers', () => {
  it('counts lines and bytes, ignoring the final newline as a line', () => {
    expect(textStats('')).toEqual({ lines: 0, bytes: 0 });
    expect(textStats('1 2\n3\n')).toEqual({ lines: 2, bytes: 6 });
    expect(textStats('x')).toEqual({ lines: 1, bytes: 1 });
  });

  it('warns about trailing spaces in expected output without flagging a missing final newline', () => {
    expect(expectedOutputWarnings('')).toEqual([]);
    expect(expectedOutputWarnings('1 2 3')).toEqual([]);
    expect(expectedOutputWarnings('1 2 3\n')).toEqual([]);
    expect(expectedOutputWarnings('1 2 \n3')).toEqual(['trailing space on line 1']);
  });

  it('formats a test as a fenced Markdown example and appends it to a statement', () => {
    const block = formatTestAsExample(2, { input: '3\n3 1 2\n', expectedOutput: '1 2 3\n' });
    expect(block).toBe(
      '### Example 2\n\nInput\n\n```\n3\n3 1 2\n```\n\nExpected output\n\n```\n1 2 3\n```',
    );
    expect(appendMarkdownBlock('Intro\n\n', 'B')).toBe('Intro\n\nB\n');
    expect(appendMarkdownBlock('', 'B')).toBe('B\n');
  });

  it('uses a longer fence when the content contains backticks', () => {
    expect(formatTestAsExample(1, { input: '```', expectedOutput: '' })).toContain(
      '````\n```\n````',
    );
  });

  it('moves an item one step and ignores moves past either end', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });
});

describe('parseStoredLabDraft', () => {
  it('reads a saved draft and rejects malformed JSON or shapes', () => {
    const stored = { savedAt: 1, values: draft() };
    expect(parseStoredLabDraft(JSON.stringify(stored))).toEqual(stored);
    expect(parseStoredLabDraft('{not json')).toBeNull();
    expect(parseStoredLabDraft(JSON.stringify({ savedAt: 1, values: { title: 3 } }))).toBeNull();
    expect(parseStoredLabDraft(null)).toBeNull();
  });
});

describe('defaultDeadlineLocal', () => {
  it('returns YYYY-MM-DDT23:59 offset by the requested number of days', () => {
    const base = new Date(2026, 11, 16, 10, 15, 0);
    expect(defaultDeadlineLocal(7, base)).toBe('2026-12-23T23:59');
    expect(defaultDeadlineLocal(1, base)).toBe('2026-12-17T23:59');
  });
});

describe('nextConstraintCode', () => {
  it('picks the smallest unused C<n> code case-insensitively', () => {
    expect(nextConstraintCode([])).toBe('C1');
    expect(nextConstraintCode(['c1', 'C2', 'NO_STD_SORT'])).toBe('C3');
    expect(nextConstraintCode(['C1', 'C3'])).toBe('C2');
  });
});

describe('sumDeductions', () => {
  it('sums positive numeric deductions and flags totals above 10', () => {
    expect(sumDeductions([{ deduction: '3' }, { deduction: '4' }])).toEqual({
      total: 7,
      exceedsTen: false,
    });
    expect(sumDeductions([{ deduction: '6' }, { deduction: '5' }])).toEqual({
      total: 11,
      exceedsTen: true,
    });
  });
});
