export interface PairedTestCase {
  label: string;
  input: string;
  expectedOutput: string;
}

export interface PairTestFilesResult {
  paired: PairedTestCase[];
  unmatched: string[];
  /** Files skipped because an earlier file already filled the same stem and side. */
  duplicates: string[];
}

type TestFileSide = 'input' | 'output';

/**
 * Recognised layouts: `01.in` / `01.out` (or `.ans`, DOMjudge), `input01.txt` / `output01.txt`,
 * `in01.txt` / `out01.txt`, and Polygon's extensionless `01` / `01.a`.
 */
function classifyTestFile(baseName: string): { stem: string; side: TestFileSide } | null {
  const extMatch = /^(.+)\.(in|out|ans)$/i.exec(baseName);
  if (extMatch) {
    return { stem: extMatch[1]!, side: extMatch[2]!.toLowerCase() === 'in' ? 'input' : 'output' };
  }
  const txtMatch = /^(input|output|in|out)[_.-]?(\d[\w-]*)\.txt$/i.exec(baseName);
  if (txtMatch) {
    const prefix = txtMatch[1]!.toLowerCase();
    return { stem: txtMatch[2]!, side: prefix.startsWith('in') ? 'input' : 'output' };
  }
  const polygonMatch = /^(\d+)(\.a)?$/i.exec(baseName);
  if (polygonMatch) {
    return { stem: polygonMatch[1]!, side: polygonMatch[2] ? 'output' : 'input' };
  }
  return null;
}

export function pairTestFiles(
  files: ReadonlyArray<{ name: string; content: string }>,
): PairTestFilesResult {
  const byStem = new Map<
    string,
    { inContent?: string; outContent?: string; inName?: string; outName?: string }
  >();
  const unmatched: string[] = [];
  const duplicates: string[] = [];

  for (const file of files) {
    const baseName = file.name.split('/').pop() ?? file.name;
    const kind = classifyTestFile(baseName);
    if (!kind) {
      unmatched.push(baseName);
      continue;
    }
    const bucket = byStem.get(kind.stem) ?? {};
    if (kind.side === 'input') {
      if (bucket.inName !== undefined) {
        duplicates.push(file.name);
        continue;
      }
      bucket.inContent = file.content;
      bucket.inName = baseName;
    } else {
      if (bucket.outName !== undefined) {
        duplicates.push(file.name);
        continue;
      }
      bucket.outContent = file.content;
      bucket.outName = baseName;
    }
    byStem.set(kind.stem, bucket);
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

  return { paired, unmatched, duplicates };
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

/** A test counts as filled when both its input and expected output have non-blank text. */
export function testReadiness(tests: ReadonlyArray<{ input: string; expectedOutput: string }>): {
  filled: number;
  empty: number;
} {
  const filled = tests.filter((t) => t.input.trim() !== '' && t.expectedOutput.trim() !== '');
  return { filled: filled.length, empty: tests.length - filled.length };
}

// Limits from contract §4.1 (POST /v1/classes/{classId}/labs).
export const LAB_LIMITS = {
  titleMax: 200,
  statementMax: 65_536,
  constraintsMax: 50,
  codeMax: 20,
  textMax: 4000,
  deductionMax: 10,
  testsMax: 100,
  timeLimitMs: { min: 1000, max: 5000 },
  memoryLimitMb: { min: 64, max: 512 },
} as const;

export interface LabDraftValues {
  title: string;
  statement: string;
  /** Local `YYYY-MM-DDTHH:mm`, as the deadline picker produces it. */
  deadline: string;
  timeLimitMs: number | null;
  memoryLimitMb: number | null;
  constraints: ReadonlyArray<{ code: string; text: string; deduction: string }>;
  tests: ReadonlyArray<{ input: string; expectedOutput: string }>;
}

function parseLocalDateTime(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  if (hour >= 24 || minute >= 60) return null;
  const date = new Date(year, month - 1, day, hour, minute);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

function checkIntegerRange(
  value: number | null,
  range: { min: number; max: number },
): string | null {
  if (value === null) return null;
  if (!Number.isInteger(value) || value < range.min || value > range.max) {
    return `Use a whole number from ${range.min} to ${range.max}.`;
  }
  return null;
}

/**
 * Client-side mirror of contract §4.1. Keys match the server's problem+json pointers without the
 * leading slash (`title`, `constraints/1/code`), so one map drives both kinds of error.
 */
export function validateLabDraft(
  draft: LabDraftValues,
  now: number = Date.now(),
): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = draft.title.trim();
  if (!title) errors.title = 'Enter a title.';
  else if (title.length > LAB_LIMITS.titleMax)
    errors.title = `Use at most ${LAB_LIMITS.titleMax} characters.`;

  if (!draft.statement.trim()) errors.statement = 'Write a problem statement.';
  else if (draft.statement.length > LAB_LIMITS.statementMax)
    errors.statement = `Use at most ${LAB_LIMITS.statementMax.toLocaleString('en-US')} characters.`;

  const parsedDeadline = parseLocalDateTime(draft.deadline);
  if (!parsedDeadline) errors.deadline = 'Pick a valid date and time.';
  else if (parsedDeadline.getTime() <= now) errors.deadline = 'Pick a deadline in the future.';

  const timeErr = checkIntegerRange(draft.timeLimitMs, LAB_LIMITS.timeLimitMs);
  if (timeErr) errors.timeLimitMs = timeErr;
  const memoryErr = checkIntegerRange(draft.memoryLimitMb, LAB_LIMITS.memoryLimitMb);
  if (memoryErr) errors.memoryLimitMb = memoryErr;

  if (draft.constraints.length === 0) errors.constraints = 'Add at least one constraint.';
  else if (draft.constraints.length > LAB_LIMITS.constraintsMax)
    errors.constraints = `A lab has at most ${LAB_LIMITS.constraintsMax} constraints.`;

  const seenCodes = new Set<string>();
  draft.constraints.forEach((item, idx) => {
    const code = item.code.trim();
    const key = code.toUpperCase();
    if (!code) errors[`constraints/${idx}/code`] = 'Enter a code.';
    else if (code.length > LAB_LIMITS.codeMax)
      errors[`constraints/${idx}/code`] = `Use at most ${LAB_LIMITS.codeMax} characters.`;
    else if (seenCodes.has(key)) errors[`constraints/${idx}/code`] = 'Duplicate constraint code.';
    if (code) seenCodes.add(key);

    const text = item.text.trim();
    if (!text) errors[`constraints/${idx}/text`] = 'Describe the rule.';
    else if (text.length > LAB_LIMITS.textMax)
      errors[`constraints/${idx}/text`] = `Use at most ${LAB_LIMITS.textMax} characters.`;

    const deduction = item.deduction.trim() === '' ? Number.NaN : Number(item.deduction);
    if (!Number.isInteger(deduction) || deduction < 0 || deduction > LAB_LIMITS.deductionMax) {
      errors[`constraints/${idx}/deduction`] =
        `Use a whole number from 0 to ${LAB_LIMITS.deductionMax}.`;
    }
  });

  if (draft.tests.length === 0) errors.tests = 'Add at least one test case.';
  else if (draft.tests.length > LAB_LIMITS.testsMax)
    errors.tests = `A lab has at most ${LAB_LIMITS.testsMax} test cases.`;

  return errors;
}

export const PAYLOAD_LIMIT_BYTES = 8 * 1024 * 1024;
export const PAYLOAD_WARN_BYTES = 6 * 1024 * 1024;

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function jsonByteSize(value: unknown): number {
  return utf8ByteLength(JSON.stringify(value));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

export interface TextStats {
  lines: number;
  bytes: number;
}

export function textStats(text: string): TextStats {
  if (!text) return { lines: 0, bytes: 0 };
  const parts = text.split('\n');
  const lines = parts[parts.length - 1] === '' ? parts.length - 1 : parts.length;
  return { lines, bytes: utf8ByteLength(text) };
}

/** Whitespace problems in an expected output that make a strict diff surprising. */
export function expectedOutputWarnings(text: string): string[] {
  if (!text) return [];
  const warnings: string[] = [];
  const lines = text.split('\n');
  const trailingLine = lines.findIndex((line) => /[ \t]+\r?$/.test(line));
  if (trailingLine >= 0) warnings.push(`trailing space on line ${trailingLine + 1}`);
  return warnings;
}

function fence(content: string): string {
  const body = content.replace(/\n$/, '');
  const longestRun = Math.max(2, ...(body.match(/`+/g) ?? []).map((run) => run.length));
  const ticks = '`'.repeat(longestRun + 1);
  return `${ticks}\n${body}\n${ticks}`;
}

export function formatTestAsExample(
  exampleNumber: number,
  test: { input: string; expectedOutput: string },
): string {
  return [
    `### Example ${exampleNumber}`,
    '',
    'Input',
    '',
    fence(test.input),
    '',
    'Expected output',
    '',
    fence(test.expectedOutput),
  ].join('\n');
}

export function appendMarkdownBlock(markdown: string, block: string): string {
  const trimmed = markdown.replace(/\s+$/, '');
  return trimmed ? `${trimmed}\n\n${block}\n` : `${block}\n`;
}

export function moveItem<T>(items: readonly T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved!);
  return next;
}

export function labDraftStorageKey(classId: string): string {
  return `leetkob:ta-lab-draft:${classId}`;
}

export interface StoredLabDraft {
  savedAt: number;
  values: LabDraftValues;
}

export function parseStoredLabDraft(raw: string | null): StoredLabDraft | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { savedAt, values } = parsed as Partial<StoredLabDraft>;
    if (typeof savedAt !== 'number' || typeof values !== 'object' || values === null) return null;
    const v = values as Partial<LabDraftValues>;
    if (
      typeof v.title !== 'string' ||
      typeof v.statement !== 'string' ||
      typeof v.deadline !== 'string' ||
      !Array.isArray(v.constraints) ||
      !Array.isArray(v.tests)
    ) {
      return null;
    }
    return {
      savedAt,
      values: {
        title: v.title,
        statement: v.statement,
        deadline: v.deadline,
        timeLimitMs: typeof v.timeLimitMs === 'number' ? v.timeLimitMs : null,
        memoryLimitMb: typeof v.memoryLimitMb === 'number' ? v.memoryLimitMb : null,
        constraints: v.constraints.map((c: Partial<LabDraftValues['constraints'][number]>) => ({
          code: String(c?.code ?? ''),
          text: String(c?.text ?? ''),
          deduction: String(c?.deduction ?? ''),
        })),
        tests: v.tests.map((t: Partial<LabDraftValues['tests'][number]>) => ({
          input: String(t?.input ?? ''),
          expectedOutput: String(t?.expectedOutput ?? ''),
        })),
      },
    };
  } catch {
    return null;
  }
}

export function formatClockTime(timestamp: number): string {
  const date = new Date(timestamp);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** Reads every file from a drop, walking into dropped folders where the browser allows it. */
export async function readDroppedFiles(dataTransfer: DataTransfer): Promise<File[]> {
  const items = Array.from(dataTransfer.items ?? []);
  const entries = items
    .map((item) => (typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null))
    .filter((entry): entry is FileSystemEntry => entry !== null);
  if (entries.length === 0) return Array.from(dataTransfer.files ?? []);

  const files: File[] = [];
  async function walk(entry: FileSystemEntry): Promise<void> {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) =>
        (entry as FileSystemFileEntry).file(resolve, reject),
      );
      files.push(file);
      return;
    }
    if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
          reader.readEntries(resolve, reject),
        );
        if (batch.length === 0) break;
        for (const child of batch) await walk(child);
      }
    }
  }
  for (const entry of entries) await walk(entry);
  return files;
}
