import type * as ChildProcess from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import { attack, judgeOne } from './helpers.js';

// Longer than the wall clock of a test (3 s), shorter than the one for compiling (10 s).
const LATE_MS = 3_500;

// Everything is real, but the worker hears late that a container has ended, as on a busy machine.
vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof ChildProcess>();
  const spawn = (...args: Parameters<typeof real.spawn>) => {
    const child = real.spawn(...args);
    const emit = child.emit.bind(child) as (event: string, ...rest: unknown[]) => boolean;
    child.emit = (event: string, ...rest: unknown[]) => {
      if (event !== 'close') return emit(event, ...rest);
      setTimeout(() => emit(event, ...rest), LATE_MS);
      return true;
    };
    return child;
  };
  return { ...real, spawn };
});

describe('Docker reports the end of a container after the wall clock ran out', () => {
  it('a program that had finished in time keeps its result', async () => {
    const code = '#include <cstdio>\nint main() { std::puts("5"); }\n';
    expect((await judgeOne(code, '5')).status).toBe('accepted');
    expect((await judgeOne(code, '6')).status).toBe('wrong_answer');
  });

  it('a program that was still running is over the limit', async () => {
    expect((await judgeOne(attack('03-sleep'), '')).status).toBe('time_limit');
  });
});
