export interface PairedTestCase {
  label: string;
  input: string;
  expectedOutput: string;
}

export interface PairTestFilesResult {
  paired: PairedTestCase[];
  unmatched: string[];
}

export function pairTestFiles(
  files: ReadonlyArray<{ name: string; content: string }>,
): PairTestFilesResult {
  const byStem = new Map<
    string,
    { inContent?: string; outContent?: string; inName?: string; outName?: string }
  >();
  const unmatched: string[] = [];

  for (const file of files) {
    const baseName = file.name.split('/').pop() ?? file.name;
    const match = /^(.+)\.(in|out)$/i.exec(baseName);
    if (!match) {
      unmatched.push(baseName);
      continue;
    }
    const stem = match[1]!;
    const ext = match[2]!.toLowerCase();
    const bucket = byStem.get(stem) ?? {};
    if (ext === 'in') {
      bucket.inContent = file.content;
      bucket.inName = baseName;
    } else {
      bucket.outContent = file.content;
      bucket.outName = baseName;
    }
    byStem.set(stem, bucket);
  }

  const stems = [...byStem.keys()].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }),
  );

  const paired: PairedTestCase[] = [];
  for (const stem of stems) {
    const bucket = byStem.get(stem)!;
    if (bucket.inContent !== undefined && bucket.outContent !== undefined) {
      paired.push({
        label: stem,
        input: bucket.inContent,
        expectedOutput: bucket.outContent,
      });
    } else {
      if (bucket.inName) unmatched.push(bucket.inName);
      if (bucket.outName) unmatched.push(bucket.outName);
    }
  }

  return { paired, unmatched };
}

export function defaultDeadlineLocal(daysFromNow: number, now: Date = new Date()): string {
  const target = new Date(now.getTime());
  target.setDate(target.getDate() + daysFromNow);
  target.setHours(23, 59, 0, 0);

  const year = String(target.getFullYear());
  const month = String(target.getMonth() + 1).padStart(2, '0');
  const day = String(target.getDate()).padStart(2, '0');
  const hour = String(target.getHours()).padStart(2, '0');
  const minute = String(target.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

export function nextConstraintCode(existingCodes: readonly string[]): string {
  const used = new Set(existingCodes.map((c) => c.trim().toUpperCase()));
  let index = 1;
  while (used.has(`C${index}`)) {
    index += 1;
  }
  return `C${index}`;
}

export function sumDeductions(constraints: ReadonlyArray<{ deduction: string }>): {
  total: number;
  exceedsTen: boolean;
} {
  let total = 0;
  for (const item of constraints) {
    const value = Number(item.deduction);
    if (Number.isFinite(value) && value > 0) {
      total += value;
    }
  }
  return { total, exceedsTen: total > 10 };
}
