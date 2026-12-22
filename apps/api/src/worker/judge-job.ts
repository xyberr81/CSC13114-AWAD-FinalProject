import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { labs, labTests, submissions, submissionTestResults } from '../db/schema.js';
import type { Logger } from '../log.js';
import { measureJudged } from '../metrics.js';
import type { JobQueue, Tx } from '../queue/queue.js';
import type { Judge } from '../sandbox/judge.js';
import { inSpan } from '../trace.js';

export interface JudgeDeps {
  db: Db;
  queue: JobQueue;
  judge: Judge;
  log?: Logger;
}

const OPEN = ['queued', 'judging'] as const;

/** Safe to run any number of times, also at once: the first run to finish is the one stored. */
export async function handleJudge(
  { db, queue, judge, log: workerLog }: JudgeDeps,
  submissionId: number,
): Promise<void> {
  const log = workerLog?.child({ job: 'judge', submissionId });
  const open = and(eq(submissions.id, submissionId), inArray(submissions.status, [...OPEN]));

  // A submission left in `judging` by a worker that died is picked up again here.
  const [submission] = await db
    .update(submissions)
    .set({ status: 'judging' })
    .where(open)
    .returning({ labId: submissions.labId, code: submissions.code });
  if (!submission) {
    log?.info('already judged, nothing to do');
    return;
  }

  const [lab] = await db
    .select({ timeLimitMs: labs.timeLimitMs, memoryLimitMb: labs.memoryLimitMb })
    .from(labs)
    .where(eq(labs.id, submission.labId));
  if (!lab) throw new Error(`Submission ${submissionId} has no lab`);
  const tests = await db
    .select({
      id: labTests.id,
      input: labTests.input,
      expectedOutput: labTests.expectedOutput,
    })
    .from(labTests)
    .where(eq(labTests.labId, submission.labId))
    .orderBy(asc(labTests.position));

  log?.info({ labId: submission.labId, tests: tests.length }, 'judging started');
  const started = Date.now();
  const result = await inSpan('judge', {}, async (span) => {
    const judged = await judge(submission.code, tests, lab);
    span.setAttribute('leetkob.status', judged.status);
    return judged;
  });
  const durationMs = Date.now() - started;

  const store = async (tx: Tx) => {
    const [stored] = await tx
      .update(submissions)
      .set({ status: result.status })
      .where(open)
      // Both times from the clock of the database: the worker's may differ.
      .returning({
        secondsToResult: sql<number>`extract(epoch FROM clock_timestamp() - ${submissions.createdAt})::float8`,
      });
    if (!stored) return null;
    if (result.tests.length > 0) {
      await tx
        .insert(submissionTestResults)
        .values(result.tests.map((test) => ({ submissionId, ...test })));
    }
    if (result.status === 'accepted') await queue.sendReview(tx, submissionId);
    return stored;
  };
  const kept = await inSpan('store result', {}, () => db.transaction(store));
  if (kept) measureJudged(result.status, durationMs, kept.secondsToResult);
  log?.info(
    { status: result.status, durationMs },
    kept ? 'judged' : 'another run finished first, result dropped',
  );
}
