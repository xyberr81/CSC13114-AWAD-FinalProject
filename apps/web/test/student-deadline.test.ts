import { describe, expect, it } from 'vitest';
import { formatDateTime, isOpen } from '~/routes/student/_components/deadline';

describe('deadlines', () => {
  it('are open up to and including the deadline itself (post-lab-submissions.md §4.1)', () => {
    const deadline = '2026-12-23T15:00:00.000Z';
    const at = Date.parse(deadline);
    expect(isOpen(deadline, at)).toBe(true);
    expect(isOpen(deadline, at + 1)).toBe(false);
  });

  it('name the time zone they are shown in', () => {
    const iso = '2026-12-23T15:00:00.000Z';
    const zone = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' })
      .formatToParts(new Date(iso))
      .find((part) => part.type === 'timeZoneName')?.value;
    expect(zone).toBeTruthy();
    expect(formatDateTime(iso)).toContain(zone);
  });
});
