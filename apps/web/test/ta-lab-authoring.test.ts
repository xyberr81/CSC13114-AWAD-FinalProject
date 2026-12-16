import { describe, expect, it } from 'vitest';
import {
  defaultDeadlineLocal,
  nextConstraintCode,
  pairTestFiles,
  sumDeductions,
} from '~/routes/ta/_components/lab-authoring';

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
