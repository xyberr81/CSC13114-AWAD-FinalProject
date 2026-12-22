// The marks a student sees after Publish (pa4-human-gate.md §4), less the deductions an accepted
// appeal removed (appeals.md §2.3).
import { and, desc, eq } from 'drizzle-orm';
import type { Db } from './db/client.js';
import { appeals, labs, submissions } from './db/schema.js';
import { verdictsOf } from './gate.js';

const FULL_MARKS = 10;
const APPEAL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** The database or a transaction of it. */
export type Reader = Pick<Db, 'execute' | 'select'>;

export interface MarkedSubmission {
  id: number;
  labId: number;
  studentId: number;
  status: string;
}

/** The last moment an appeal is accepted (appeals.md §2.1, rule 2). */
export const appealsUntil = (publishedAt: Date) =>
  new Date(publishedAt.getTime() + APPEAL_WINDOW_MS);

/** FAQ-11: 10 minus the deductions, at least 0. */
export function scoreOf(deductions: { constraint: { deduction: number } }[]): number {
  const total = deductions.reduce((sum, d) => sum + d.constraint.deduction, 0);
  return Math.max(0, FULL_MARKS - total);
}

/**
 * The marks of a submission once its lab is published, for the student's counted submission only
 * (FAQ-02); null otherwise. The final verdict is the TA's decision if there is one, else the
 * checker's; an accepted appeal removes the deduction (FAQ-13). Not Accepted scores 0 (FAQ-04).
 */
export async function marksOf(db: Reader, submission: MarkedSubmission) {
  const [lab] = await db
    .select({ publishedAt: labs.publishedAt })
    .from(labs)
    .where(eq(labs.id, submission.labId));
  if (!lab?.publishedAt) return null;
  const [counted] = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(
      and(eq(submissions.labId, submission.labId), eq(submissions.studentId, submission.studentId)),
    )
    .orderBy(desc(submissions.createdAt), desc(submissions.id))
    .limit(1);
  if (counted?.id !== submission.id) return null;
  const until = appealsUntil(lab.publishedAt).toISOString();
  if (submission.status !== 'accepted') return { score: 0, deductions: [], appealsUntil: until };

  const accepted = await db
    .select({ constraintId: appeals.constraintId })
    .from(appeals)
    .where(and(eq(appeals.submissionId, submission.id), eq(appeals.status, 'accepted')));
  const removed = new Set(accepted.map((a) => a.constraintId));
  const deductions = (await verdictsOf(db, submission.id))
    .filter((r) => (r.decision_verdict ?? r.verdict) === 'violation')
    .filter((r) => !removed.has(r.constraint_id))
    .map((r) => ({
      constraintId: r.constraint_id,
      constraint: { code: r.code, text: r.text, deduction: r.deduction },
      evidence: r.decision_verdict === null ? r.evidence : (r.decision_evidence ?? []),
    }));
  return { score: scoreOf(deductions), deductions, appealsUntil: until };
}
