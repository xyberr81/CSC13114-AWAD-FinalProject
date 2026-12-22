// An appeal as the student and the TA read it (appeals.md §1, §3.1).
import { asc, eq, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { appeals, labConstraints, submissions, users } from './db/schema.js';
import type { Reader } from './marks.js';

const appealFields = {
  id: { type: 'integer' },
  submissionId: { type: 'integer' },
  constraint: {
    type: 'object',
    properties: {
      code: { type: 'string' },
      text: { type: 'string' },
      deduction: { type: 'integer' },
    },
  },
  reason: { type: 'string' },
  status: { type: 'string', enum: ['pending', 'accepted', 'rejected'] },
  createdAt: { type: 'string' },
  response: { type: 'string', nullable: true },
  decidedAt: { type: 'string', nullable: true },
} as const;

/** What the student sees: not who decided (§6.2). */
export const appealSchema = { type: 'object', properties: appealFields } as const;

const personFields = { id: { type: 'integer' }, email: { type: 'string' } } as const;

/** What a TA sees (§3.1). */
export const appealItemSchema = {
  type: 'object',
  properties: {
    ...appealFields,
    student: { type: 'object', properties: personFields },
    decidedBy: { type: 'object', nullable: true, properties: personFields },
  },
} as const;

const students = alias(users, 'student');
const deciders = alias(users, 'decider');

/**
 * The appeals `where` selects, oldest first, each with every field of §3.1. A route's response
 * schema (`appealSchema`, `appealItemSchema`) decides which of them leave the server.
 */
export async function appealItems(
  db: Reader,
  where: SQL | undefined,
  page: { limit: number; offset: number } | null = null,
) {
  const query = db
    .select({
      id: appeals.id,
      submissionId: appeals.submissionId,
      code: labConstraints.code,
      text: labConstraints.text,
      deduction: labConstraints.deduction,
      reason: appeals.reason,
      status: appeals.status,
      createdAt: appeals.createdAt,
      response: appeals.response,
      decidedAt: appeals.decidedAt,
      studentId: students.id,
      studentEmail: students.email,
      deciderId: deciders.id,
      deciderEmail: deciders.email,
    })
    .from(appeals)
    .innerJoin(labConstraints, eq(labConstraints.id, appeals.constraintId))
    .innerJoin(submissions, eq(submissions.id, appeals.submissionId))
    .innerJoin(students, eq(students.id, submissions.studentId))
    .leftJoin(deciders, eq(deciders.id, appeals.decidedBy))
    .where(where)
    .orderBy(asc(appeals.createdAt), asc(appeals.id))
    .$dynamic();
  const rows = await (page ? query.limit(page.limit).offset(page.offset) : query);
  return rows.map((r) => ({
    id: r.id,
    submissionId: r.submissionId,
    constraint: { code: r.code, text: r.text, deduction: r.deduction },
    reason: r.reason,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    response: r.response,
    decidedAt: r.decidedAt?.toISOString() ?? null,
    student: { id: r.studentId, email: r.studentEmail },
    decidedBy: r.deciderId === null ? null : { id: r.deciderId, email: r.deciderEmail! },
  }));
}
