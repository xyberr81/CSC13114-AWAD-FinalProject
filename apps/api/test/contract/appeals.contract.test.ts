// Written from docs/contract/appeals.md. HTTP only; rows are arranged directly in the database.
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { labConstraints, labs, submissions, users, verdicts } from '../../src/db/schema.js';
import {
  enrol,
  expectProblem,
  makeClass,
  makeLab,
  makeUser,
  startEnv,
  type TestEnv,
} from './helpers.js';

let env: TestEnv;
beforeAll(async () => {
  env = await startEnv();
});
afterAll(() => env.close());

interface Who {
  id: number;
  token: string;
}
interface Appeal {
  id: number;
  submissionId: number;
  constraint: { code: string; text: string; deduction: number };
  reason: string;
  status: string;
  createdAt: string;
  response: string | null;
  decidedAt: string | null;
}
interface Item extends Appeal {
  student: { id: number; email: string };
  decidedBy: { id: number; email: string } | null;
}
interface Result {
  marks: {
    score: number;
    deductions: { constraint: { code: string } }[];
    appealsUntil: string;
  } | null;
  appeals: Appeal[];
}
interface List {
  items: Item[];
  page: number;
  pageSize: number;
  total: number;
  pending: number;
}

function call(method: string, path: string, who?: { token: string }, body?: unknown) {
  return fetch(env.baseUrl + path, {
    method,
    headers: {
      ...(who ? { authorization: `Bearer ${who.token}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
async function json<T>(res: Response, status: number): Promise<T> {
  expect(res.status).toBe(status);
  return (await res.json()) as T;
}
async function pointers(res: Response) {
  const problem = await expectProblem(res, 'validation', 400);
  return (problem.errors as { pointer?: string; parameter?: string }[])
    .map((e) => e.pointer ?? e.parameter)
    .sort();
}
async function emailOf(id: number) {
  const [row] = await env.db.select({ email: users.email }).from(users).where(eq(users.id, id));
  return row!.email;
}

const HOUR = 60 * 60 * 1000;
const WINDOW = 7 * 24 * HOUR;
const REASON = 'Line 2 is in a comment block that the compiler never sees.';
const RESPONSE = 'Line 2 is real code.';

/** A counted submission of `student` with a violation of every constraint named. */
async function submit(
  labId: number,
  studentId: number,
  constraintIds: number[],
  verdict: 'violation' | 'pass' = 'violation',
  status: 'accepted' | 'wrong_answer' = 'accepted',
  createdAt = new Date(),
) {
  const code = 'int main() {\n  std::sort(a, b);\n}\n';
  const [row] = await env.db
    .insert(submissions)
    .values({ labId, studentId, language: 'cpp', code, status, createdAt })
    .returning({ id: submissions.id });
  for (const constraintId of constraintIds) {
    await env.db.insert(verdicts).values({
      submissionId: row!.id,
      constraintId,
      verdict,
      evidence: verdict === 'violation' ? [{ line: 2, text: '  std::sort(a, b);' }] : [],
      source: 'hard_rule',
    });
  }
  return row!.id;
}

async function setPublished(labId: number, ta: Who, at: Date | null) {
  await env.db
    .update(labs)
    .set({ publishedAt: at, publishedBy: at ? ta.id : null })
    .where(eq(labs.id, labId));
}

/** A published lab with C1 (−3) and C2 (−4), both deducted from the student's submission: 3 / 10. */
async function world(deductions = [3, 4]) {
  const classId = await makeClass(env);
  const labId = await makeLab(env, classId, new Date(Date.now() - HOUR));
  const ta = await makeUser(env, 'ta');
  const student = await makeUser(env, 'student');
  await enrol(env, classId, ta.id, 'ta');
  await enrol(env, classId, student.id, 'student');
  const constraints = await env.db
    .insert(labConstraints)
    .values(
      deductions.map((deduction, i) => ({ labId, code: `C${i + 1}`, text: 'Rule', deduction })),
    )
    .returning({ id: labConstraints.id });
  const constraintIds = constraints.map((c) => c.id);
  const submissionId = await submit(labId, student.id, constraintIds);
  await setPublished(labId, ta, new Date());
  return { classId, labId, ta, student, constraintIds, submissionId };
}

/** Another class, with its own TA and student. */
async function outsiders() {
  const classId = await makeClass(env);
  const ta = await makeUser(env, 'ta');
  const student = await makeUser(env, 'student');
  await enrol(env, classId, ta.id, 'ta');
  await enrol(env, classId, student.id, 'student');
  return { ta, student, admin: await makeUser(env, 'admin') };
}

const appeal = (submissionId: number | string, who: Who | undefined, body: unknown) =>
  call('POST', `/v1/submissions/${submissionId}/appeals`, who, body);
const appealed = async (submissionId: number, who: Who, constraintCode: string) =>
  json<Appeal>(await appeal(submissionId, who, { constraintCode, reason: REASON }), 201);
const decide = (id: number | string, who: Who | undefined, body: unknown) =>
  call('PUT', `/v1/appeals/${id}/decision`, who, body);
const result = async (id: number, who: Who) =>
  json<Result>(await call('GET', `/v1/submissions/${id}`, who), 200);
const list = async (labId: number, who: Who, query = '') =>
  json<List>(await call('GET', `/v1/labs/${labId}/appeals${query}`, who), 200);

const accept = { status: 'accepted', response: 'You are right.' };
const reject = { status: 'rejected', response: RESPONSE };
const TIMESTAMP = expect.stringMatching(/^\d{4}-.*Z$/) as string;

describe('Appeals §2.1 a student appeals a deduction', () => {
  it('§2.1 §2.2 an appeal is 201, pending, and shown in the submission; the marks stay', async () => {
    const w = await world();
    const before = await result(w.submissionId, w.student);
    expect(before.appeals).toEqual([]);
    expect(before.marks?.score).toBe(3);

    const body = await appealed(w.submissionId, w.student, 'C1');
    expect(body).toEqual({
      id: expect.any(Number) as number,
      submissionId: w.submissionId,
      constraint: { code: 'C1', text: 'Rule', deduction: 3 },
      reason: REASON,
      status: 'pending',
      createdAt: TIMESTAMP,
      response: null,
      decidedAt: null,
    });
    const second = await appealed(w.submissionId, w.student, 'C2');
    const after = await result(w.submissionId, w.student);
    expect(after.appeals).toEqual([body, second]);
    expect(after.marks).toEqual(before.marks);
  });

  it('§2.1 rule 1: before Publish it is refused, whatever the code, and nothing is stored', async () => {
    const w = await world();
    await setPublished(w.labId, w.ta, null);
    for (const constraintCode of ['C1', 'C9']) {
      const res = await appeal(w.submissionId, w.student, { constraintCode, reason: REASON });
      await expectProblem(res, 'lab-not-published', 409);
    }
    expect(await result(w.submissionId, w.student)).toMatchObject({ marks: null, appeals: [] });
  });

  it('§2.1 rule 2: it is accepted until 7 days after Publish, and refused after', async () => {
    const w = await world();
    const body = { constraintCode: 'C1', reason: REASON };
    await setPublished(w.labId, w.ta, new Date(Date.now() - WINDOW - 1000));
    await expectProblem(await appeal(w.submissionId, w.student, body), 'appeal-window-closed', 409);
    await setPublished(w.labId, w.ta, new Date(Date.now() - WINDOW + 60_000));
    await json(await appeal(w.submissionId, w.student, body), 201);
  });

  it('§2.2 appealsUntil is publishedAt plus 7 days', async () => {
    const w = await world();
    const at = new Date('2026-12-02T10:00:00.000Z');
    await setPublished(w.labId, w.ta, at);
    const { marks } = await result(w.submissionId, w.student);
    expect(marks?.appealsUntil).toBe('2026-12-09T10:00:00.000Z');
  });

  it.each(['pending', 'rejected', 'accepted'])(
    '§2.1 rule 3: a second appeal on the same deduction is appeal-exists when the first is %s',
    async (status) => {
      const w = await world();
      const first = await appealed(w.submissionId, w.student, 'C1');
      if (status !== 'pending') {
        await json(await decide(first.id, w.ta, { status, response: RESPONSE }), 200);
      }
      const again = { constraintCode: 'C1', reason: `${REASON} Again.` };
      await expectProblem(await appeal(w.submissionId, w.student, again), 'appeal-exists', 409);
      expect((await result(w.submissionId, w.student)).appeals).toHaveLength(1);
    },
  );

  it('§2.1 rule 4: a code that is not a deduction of these marks is not-deducted', async () => {
    const w = await world();
    const refused = async (submissionId: number, who: Who, constraintCode: string) =>
      expectProblem(
        await appeal(submissionId, who, { constraintCode, reason: REASON }),
        'not-deducted',
        409,
      );
    // Not a constraint of the lab.
    await refused(w.submissionId, w.student, 'C9');
    // Not the counted submission.
    const old = await submit(
      w.labId,
      w.student.id,
      w.constraintIds,
      'violation',
      'accepted',
      new Date(Date.now() - HOUR),
    );
    await refused(old, w.student, 'C1');
    // A final verdict of pass, and a counted submission that is not accepted.
    for (const [verdict, status] of [
      ['pass', 'accepted'],
      ['violation', 'wrong_answer'],
    ] as const) {
      const peer = await makeUser(env, 'student');
      await enrol(env, w.classId, peer.id, 'student');
      await refused(await submit(w.labId, peer.id, w.constraintIds, verdict, status), peer, 'C1');
    }
  });

  it('§2.1 of several appeals at the same time on one deduction, exactly one is stored', async () => {
    const w = await world();
    const responses = await Promise.all(
      Array.from({ length: 6 }, () =>
        appeal(w.submissionId, w.student, { constraintCode: 'C1', reason: REASON }),
      ),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409, 409]);
    for (const res of responses.filter((r) => r.status === 409)) {
      await expectProblem(res, 'appeal-exists', 409);
    }
    expect((await result(w.submissionId, w.student)).appeals).toHaveLength(1);
  });

  it.each<[string, unknown, string[]]>([
    ['both fields missing', {}, ['/constraintCode', '/reason']],
    [
      'an empty code and a reason of 9',
      { constraintCode: '', reason: '123456789' },
      ['/constraintCode', '/reason'],
    ],
    ['a code of 21', { constraintCode: 'C'.repeat(21), reason: REASON }, ['/constraintCode']],
    ['"ok" and 8 spaces', { constraintCode: 'C1', reason: 'ok        ' }, ['/reason']],
    ['5 emoji, 10 UTF-16 units', { constraintCode: 'C1', reason: '😀'.repeat(5) }, ['/reason']],
    ['a reason of 2001', { constraintCode: 'C1', reason: 'x'.repeat(2001) }, ['/reason']],
    ['U+0000 in the reason', { constraintCode: 'C1', reason: `${REASON}\u0000` }, ['/reason']],
    ['a reason that is a number', { constraintCode: 'C1', reason: 1234567890 }, ['/reason']],
  ])('§2.1 %s is a validation problem', async (_name, body, expected) => {
    const w = await world();
    expect(await pointers(await appeal(w.submissionId, w.student, body))).toEqual(expected);
    expect((await result(w.submissionId, w.student)).appeals).toEqual([]);
  });

  it('§1 the reason is trimmed, and its length counted in code points after that', async () => {
    const w = await world();
    const send = async (constraintCode: string, reason: string) =>
      (await json<Appeal>(await appeal(w.submissionId, w.student, { constraintCode, reason }), 201))
        .reason;
    expect(await send('C1', `\n  ${'😀'.repeat(10)} \t`)).toBe('😀'.repeat(10));
    expect(await send('C2', `  ${'😀'.repeat(2000)}  `)).toBe('😀'.repeat(2000));
  });

  it('§4 the body is checked before the rules of §2.1', async () => {
    const w = await world();
    await setPublished(w.labId, w.ta, new Date(Date.now() - WINDOW - 24 * HOUR));
    const res = await appeal(w.submissionId, w.student, { constraintCode: 'C1', reason: '' });
    expect(await pointers(res)).toEqual(['/reason']);
  });

  it('§2.1 only the student who made the submission: 404 for another student, 403 for a role', async () => {
    const w = await world();
    const o = await outsiders();
    const classmate = await makeUser(env, 'student');
    await enrol(env, w.classId, classmate.id, 'student');
    const body = { constraintCode: 'C1', reason: REASON };
    for (const who of [classmate, o.student]) {
      await expectProblem(await appeal(w.submissionId, who, body), 'not-found', 404);
    }
    for (const who of [w.ta, o.admin]) {
      await expectProblem(await appeal(w.submissionId, who, body), 'forbidden', 403);
    }
    await expectProblem(await appeal(w.submissionId, undefined, body), 'unauthenticated', 401);
    await expectProblem(await appeal('x', w.student, body), 'not-found', 404);
    expect((await result(w.submissionId, w.student)).appeals).toEqual([]);
  });
});

describe('Appeals §3.1 the list of a lab', () => {
  it('§3.1 is oldest first with the student and who decided; pending counts whatever status asks', async () => {
    const w = await world();
    const first = await appealed(w.submissionId, w.student, 'C2');
    const second = await appealed(w.submissionId, w.student, 'C1');
    const student = { id: w.student.id, email: await emailOf(w.student.id) };
    const pending = { student, decidedBy: null };
    expect(await list(w.labId, w.ta)).toEqual({
      items: [
        { ...first, ...pending },
        { ...second, ...pending },
      ],
      page: 1,
      pageSize: 20,
      total: 2,
      pending: 2,
    });

    const decided = await json<Item>(await decide(first.id, w.ta, reject), 200);
    expect(decided).toEqual({
      ...first,
      student,
      status: 'rejected',
      response: RESPONSE,
      decidedAt: TIMESTAMP,
      decidedBy: { id: w.ta.id, email: await emailOf(w.ta.id) },
    });
    expect(await list(w.labId, w.ta, '?status=rejected')).toMatchObject({
      items: [decided],
      total: 1,
      pending: 1,
    });
    expect(await list(w.labId, w.ta, '?status=accepted')).toMatchObject({
      items: [],
      total: 0,
      pending: 1,
    });
  });

  it('§3.1 pages, and holds only the appeals of this lab', async () => {
    const w = await world();
    const other = await world();
    await appealed(other.submissionId, other.student, 'C1');
    const first = await appealed(w.submissionId, w.student, 'C1');
    const second = await appealed(w.submissionId, w.student, 'C2');
    const ids = async (query: string) => {
      const body = await list(w.labId, w.ta, query);
      expect(body.total).toBe(2);
      return body.items.map((i) => i.id);
    };
    expect(await ids('?pageSize=1')).toEqual([first.id]);
    expect(await ids('?pageSize=1&page=2')).toEqual([second.id]);
    expect(await ids('?page=2147483647&pageSize=100')).toEqual([]);
  });

  it('§3.1 every bad query value is listed', async () => {
    const w = await world();
    const bad = async (query: string) =>
      pointers(await call('GET', `/v1/labs/${w.labId}/appeals${query}`, w.ta));
    expect(await bad('?status=open&page=0&pageSize=101')).toEqual(['page', 'pageSize', 'status']);
    expect(await bad('?status=')).toEqual(['status']);
    expect(await bad('?status=pending&status=accepted')).toEqual(['status']);
  });

  it('§3.1 a TA of the class only', async () => {
    const w = await world();
    const o = await outsiders();
    const get = (who: Who) => call('GET', `/v1/labs/${w.labId}/appeals`, who);
    await expectProblem(await get(o.ta), 'not-found', 404);
    for (const who of [w.student, o.admin]) await expectProblem(await get(who), 'forbidden', 403);
  });
});

describe('Appeals §3.2 a TA decides', () => {
  it('§2.3 accepted: the deduction goes and the score changes at once; the student sees the response', async () => {
    const w = await world();
    const { id } = await appealed(w.submissionId, w.student, 'C1');
    await json(await decide(id, w.ta, accept), 200);
    const { marks, appeals } = await result(w.submissionId, w.student);
    expect(marks?.score).toBe(6);
    expect(marks?.deductions.map((d) => d.constraint.code)).toEqual(['C2']);
    expect(appeals).toMatchObject([{ status: 'accepted', response: accept.response }]);
    // §6.2: the student is not told who decided.
    expect(appeals[0]).not.toHaveProperty('decidedBy');
  });

  it('§2.3 rejected: the marks stay; the student sees the response', async () => {
    const w = await world();
    const before = await result(w.submissionId, w.student);
    const { id } = await appealed(w.submissionId, w.student, 'C1');
    await json(await decide(id, w.ta, reject), 200);
    const after = await result(w.submissionId, w.student);
    expect(after.marks).toEqual(before.marks);
    expect(after.appeals).toMatchObject([{ status: 'rejected', response: RESPONSE }]);
  });

  it('§2.3 the score keeps its floor of 0: accepting −6 of −6 and −7 gives 3', async () => {
    const w = await world([6, 7]);
    expect((await result(w.submissionId, w.student)).marks?.score).toBe(0);
    const { id } = await appealed(w.submissionId, w.student, 'C1');
    await json(await decide(id, w.ta, accept), 200);
    expect((await result(w.submissionId, w.student)).marks?.score).toBe(3);
  });

  it('§2.3 two appeals of one submission accepted at the same time log a chain of scores', async () => {
    const w = await world();
    const ids = [
      (await appealed(w.submissionId, w.student, 'C1')).id,
      (await appealed(w.submissionId, w.student, 'C2')).id,
    ];
    for (const res of await Promise.all(ids.map((id) => decide(id, w.ta, accept)))) {
      await json(res, 200);
    }
    expect((await result(w.submissionId, w.student)).marks?.score).toBe(10);
    // No endpoint returns the log (§2.3).
    const { rows } = await env.db.execute<{ before: number; after: number; by: number }>(
      sql`select score_before as before, score_after as after, decided_by as by from appeals
          where submission_id = ${w.submissionId} order by score_before`,
    );
    expect(rows[0]!.before).toBe(3);
    expect(rows[0]!.after).toBe(rows[1]!.before);
    expect(rows[1]!.after).toBe(10);
    expect(rows.map((r) => r.by)).toEqual([w.ta.id, w.ta.id]);
  });

  it('§3.2 an identical repeat, by any TA of the class, is 200 and changes nothing', async () => {
    const w = await world();
    const colleague = await makeUser(env, 'ta');
    await enrol(env, w.classId, colleague.id, 'ta');
    const { id } = await appealed(w.submissionId, w.student, 'C1');
    const first = await json<Item>(await decide(id, w.ta, accept), 200);
    const spaced = { ...accept, response: `  ${accept.response}\n` };
    expect(await json(await decide(id, w.ta, spaced), 200)).toEqual(first);
    expect(await json(await decide(id, colleague, accept), 200)).toEqual(first);
    expect((await result(w.submissionId, w.student)).marks?.score).toBe(6);
  });

  it('§3.2 a different decision on a decided appeal is appeal-decided, and changes nothing', async () => {
    const w = await world();
    const { id } = await appealed(w.submissionId, w.student, 'C1');
    const first = await json<Item>(await decide(id, w.ta, reject), 200);
    for (const body of [
      { ...reject, status: 'accepted' },
      { ...reject, response: 'Another reason.' },
    ]) {
      await expectProblem(await decide(id, w.ta, body), 'appeal-decided', 409);
    }
    expect((await list(w.labId, w.ta)).items).toEqual([first]);
    expect((await result(w.submissionId, w.student)).marks?.score).toBe(3);
  });

  it('§3.2 of two different decisions at the same time, one is 200 and the marks follow it', async () => {
    const w = await world();
    const { id } = await appealed(w.submissionId, w.student, 'C1');
    const responses = await Promise.all([decide(id, w.ta, accept), decide(id, w.ta, reject)]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    const won = await json<Item>(
      responses.find((r) => r.status === 200)!,
      200,
    );
    await expectProblem(
      responses.find((r) => r.status === 409)!,
      'appeal-decided',
      409,
    );
    const { marks, appeals } = await result(w.submissionId, w.student);
    expect(appeals[0]!.status).toBe(won.status);
    expect(marks?.score).toBe(won.status === 'accepted' ? 6 : 3);
  });

  it.each<[string, unknown, string[]]>([
    ['both fields missing', {}, ['/response', '/status']],
    ['pending is not a decision', { ...reject, status: 'pending' }, ['/status']],
    ['a verdict in place of the status', { verdict: 'pass', response: RESPONSE }, ['/status']],
    ['a blank response', { status: 'rejected', response: ' \n ' }, ['/response']],
    ['a response of 2001', { status: 'accepted', response: 'x'.repeat(2001) }, ['/response']],
  ])('§3.2 %s is a validation problem', async (_name, body, expected) => {
    const w = await world();
    const { id } = await appealed(w.submissionId, w.student, 'C1');
    expect(await pointers(await decide(id, w.ta, body))).toEqual(expected);
    expect((await list(w.labId, w.ta)).pending).toBe(1);
  });

  it('§3.2 a TA of the class only; a missing appeal answers like one of another class', async () => {
    const w = await world();
    const o = await outsiders();
    const { id } = await appealed(w.submissionId, w.student, 'C1');
    const foreign = await expectProblem(await decide(id, o.ta, accept), 'not-found', 404);
    for (const missing of [2147483647, 'x', 0]) {
      const body = await expectProblem(await decide(missing, w.ta, accept), 'not-found', 404);
      expect(body).toEqual(foreign);
    }
    for (const who of [w.student, o.admin]) {
      await expectProblem(await decide(id, who, accept), 'forbidden', 403);
    }
    await expectProblem(await decide(id, undefined, accept), 'unauthenticated', 401);
    expect((await list(w.labId, w.ta)).pending).toBe(1);
  });
});
