// Written from docs/contract/pa4-human-gate.md. HTTP only; rows are arranged directly in the database.
import { createHash } from 'node:crypto';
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
type Json = Record<string, unknown>;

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
async function json<T = Json>(res: Response, status: number): Promise<T> {
  expect(res.status).toBe(status);
  return (await res.json()) as T;
}

async function emailOf(id: number) {
  const [row] = await env.db.select({ email: users.email }).from(users).where(eq(users.id, id));
  return row!.email;
}

const HOUR = 60 * 60 * 1000;
const CODE = 'int main() {\n  std::sort(a, b);\n  return 0;\n}\n';

/** Two classes, each with a TA, a student and a lab whose deadline has passed; and an admin. */
async function world(deadline = new Date(Date.now() - HOUR)) {
  const make = async () => {
    const classId = await makeClass(env);
    const labId = await makeLab(env, classId, deadline);
    const ta = await makeUser(env, 'ta');
    const student = await makeUser(env, 'student');
    await enrol(env, classId, ta.id, 'ta');
    await enrol(env, classId, student.id, 'student');
    return { classId, labId, ta, student };
  };
  const [a, b] = [await make(), await make()];
  return { a, b, admin: await makeUser(env, 'admin') };
}

async function student(classId: number) {
  const s = await makeUser(env, 'student');
  await enrol(env, classId, s.id, 'student');
  return s;
}

async function submission(
  labId: number,
  studentId: number,
  status: 'queued' | 'judging' | 'accepted' | 'wrong_answer' = 'accepted',
  createdAt = new Date(),
) {
  const [row] = await env.db
    .insert(submissions)
    .values({ labId, studentId, language: 'cpp', code: CODE, status, createdAt })
    .returning({ id: submissions.id });
  return row!.id;
}
async function constraint(labId: number, code: string, deduction = 3) {
  const [row] = await env.db
    .insert(labConstraints)
    .values({ labId, code, text: `Rule ${code}`, deduction })
    .returning({ id: labConstraints.id });
  return row!.id;
}
async function verdict(
  submissionId: number,
  constraintId: number,
  value: 'pass' | 'violation' | 'unsure',
) {
  await env.db.insert(verdicts).values({
    submissionId,
    constraintId,
    verdict: value,
    evidence: value === 'violation' ? [{ line: 2, text: '  std::sort(a, b);' }] : [],
    source: 'model',
    unsureReason: value === 'unsure' ? 'timeout' : null,
  });
}

const decide = (submissionId: number, code: string, who: Who, body: unknown) =>
  call('PUT', `/v1/submissions/${submissionId}/verdicts/${code}/decision`, who, body);
const publish = (labId: number, who: Who) => call('POST', `/v1/labs/${labId}/publish`, who);

interface QueueItem {
  submissionId: number;
  verdict: string;
  constraint: { code: string };
  decision: Json | null;
}
interface Queue {
  items: QueueItem[];
  total: number;
  pending: number;
}
const queue = async (labId: number, ta: Who) =>
  json<Queue>(await call('GET', `/v1/labs/${labId}/review-queue?pageSize=100`, ta), 200);

async function publishedAt(labId: number, who: Who) {
  return (
    await json<{ publishedAt: string | null }>(await call('GET', `/v1/labs/${labId}`, who), 200)
  ).publishedAt;
}

describe('PA4 §1 the sample of passes', () => {
  it('§1 with a fixed seed, the sample is exactly the passes that md5(seed:submission:constraint) puts first', async () => {
    const w = await world();
    const codes = ['C1', 'C2', 'C3', 'C4', 'C5'];
    const ids: Record<string, number> = {};
    for (const code of codes) ids[code] = await constraint(w.a.labId, code);
    const pairs: { submissionId: number; constraintId: number; code: string }[] = [];
    for (let s = 0; s < 5; s++) {
      const who = await student(w.a.classId);
      const id = await submission(w.a.labId, who.id);
      for (const code of codes) {
        await verdict(id, ids[code]!, 'pass');
        pairs.push({ submissionId: id, constraintId: ids[code]!, code });
      }
    }
    const seed = 'fixed-seed-for-the-sample-test';
    await env.db.execute(sql`update ${labs} set sample_seed = ${seed} where id = ${w.a.labId}`);

    const rank = (p: (typeof pairs)[number]) =>
      createHash('md5').update(`${seed}:${p.submissionId}:${p.constraintId}`).digest('hex');
    const expected = [...pairs]
      .sort((x, y) => rank(x).localeCompare(rank(y)))
      .slice(0, 3) // 10% of 25, rounded up
      .map((p) => `${p.submissionId}/${p.code}`)
      .sort();
    // The seed was picked so that the sample is not simply the first passes.
    expect(expected).not.toEqual(pairs.slice(0, 3).map((p) => `${p.submissionId}/${p.code}`));

    const body = await queue(w.a.labId, w.a.ta);
    expect(body.items.map((i) => `${i.submissionId}/${i.constraint.code}`).sort()).toEqual(
      expected,
    );
    expect(body.items.every((i) => i.verdict === 'pass')).toBe(true);
    expect(await queue(w.a.labId, w.a.ta)).toEqual(body);
  });

  it('§1 the server draws a seed of its own for every new lab, and never returns it', async () => {
    const w = await world();
    const make = async () =>
      (
        await json<{ id: number }>(
          await call('POST', `/v1/classes/${w.a.classId}/labs`, w.a.ta, {
            title: 'Sorting',
            statement: 'Sort.',
            deadline: '2030-01-01T00:00:00Z',
            constraints: [{ code: 'C1', text: 'Do not use `std::sort`.', deduction: 3 }],
            tests: [{ input: '1\n', expectedOutput: '1\n' }],
          }),
          201,
        )
      ).id;
    const [x, y] = [await make(), await make()];
    const { rows } = await env.db.execute<{ id: number; sample_seed: string }>(
      sql`select id, sample_seed from ${labs} where id in (${x}, ${y})`,
    );
    const seeds = rows.map((r) => r.sample_seed);
    expect(seeds).toHaveLength(2);
    for (const s of seeds) expect(s).toMatch(/^[0-9a-f-]{32,}$/);
    expect(seeds[0]).not.toBe(seeds[1]);
    const text = await (await call('GET', `/v1/labs/${x}`, w.a.ta)).text();
    for (const s of seeds) expect(text).not.toContain(s);
  });
});

describe('PA4 §2 TA decisions', () => {
  it('§2.1 §2.2 a TA decides an unsure; the checker verdict stays, the decision is shown and pending drops', async () => {
    const w = await world();
    const c1 = await constraint(w.a.labId, 'C1', 3);
    const c2 = await constraint(w.a.labId, 'C2', 4);
    const id = await submission(w.a.labId, w.a.student.id);
    await verdict(id, c1, 'unsure');
    await verdict(id, c2, 'violation');
    expect((await queue(w.a.labId, w.a.ta)).pending).toBe(2);

    const body = await json(
      await decide(id, 'C1', w.a.ta, { verdict: 'violation', lines: [2, 1] }),
      200,
    );
    expect(body).toEqual({
      constraint: { code: 'C1', text: 'Rule C1', deduction: 3 },
      verdict: 'unsure',
      evidence: [],
      source: 'model',
      unsureReason: 'timeout',
      decision: {
        verdict: 'violation',
        evidence: [
          { line: 2, text: '  std::sort(a, b);' },
          { line: 1, text: 'int main() {' },
        ],
        by: { id: w.a.ta.id, email: await emailOf(w.a.ta.id) },
        at: expect.stringMatching(/Z$/) as string,
      },
    });

    const q = await queue(w.a.labId, w.a.ta);
    expect(q.pending).toBe(1);
    expect(q.total).toBe(2);
    expect(q.items.map((i) => [i.constraint.code, i.decision === null])).toEqual([
      ['C1', false],
      ['C2', true],
    ]);
    const review = await json<{ verdicts: { decision: Json | null }[] }>(
      await call('GET', `/v1/submissions/${id}/review`, w.a.ta),
      200,
    );
    expect(review.verdicts[0]!.decision).toEqual(body.decision);
    expect(review.verdicts[1]!.decision).toBeNull();
  });

  it('§2.1 deciding again replaces the decision, and every decision is kept in the log', async () => {
    const w = await world();
    const c = await constraint(w.a.labId, 'C1');
    const id = await submission(w.a.labId, w.a.student.id);
    await verdict(id, c, 'violation');
    await json(await decide(id, 'C1', w.a.ta, { verdict: 'pass' }), 200);
    const second = await json<{ decision: { verdict: string; evidence: Json[] } }>(
      await decide(id, 'C1', w.a.ta, { verdict: 'violation', lines: [2] }),
      200,
    );
    expect(second.decision).toMatchObject({ verdict: 'violation', evidence: [{ line: 2 }] });
    const { rows } = await env.db.execute<{ n: number }>(
      sql`select count(*)::int as n from verdict_decisions d
          join ${verdicts} v on v.id = d.verdict_id where v.submission_id = ${id}`,
    );
    expect(rows[0]!.n).toBe(2);
  });

  it('§2.1 a TA may decide a pass that is not in the queue', async () => {
    const w = await world();
    const c = await constraint(w.a.labId, 'C1');
    const old = await submission(w.a.labId, w.a.student.id, 'accepted', new Date(0));
    await submission(w.a.labId, w.a.student.id);
    await verdict(old, c, 'pass');
    await json(await decide(old, 'C1', w.a.ta, { verdict: 'violation', lines: [3] }), 200);
  });

  it.each<[string, Json, string[]]>([
    ['unsure is not a decision', { verdict: 'unsure' }, ['/verdict']],
    ['a missing verdict', { lines: [1] }, ['/verdict']],
    ['a violation without lines', { verdict: 'violation' }, ['/lines']],
    ['a violation with no line', { verdict: 'violation', lines: [] }, ['/lines']],
    ['a pass with lines', { verdict: 'pass', lines: [1] }, ['/lines']],
    [
      'line 0 and a line past the end',
      { verdict: 'violation', lines: [0, 2, 5] },
      ['/lines/0', '/lines/2'],
    ],
    ['a line that is not an integer', { verdict: 'violation', lines: ['2'] }, ['/lines/0']],
    ['a repeated line', { verdict: 'violation', lines: [2, 2] }, ['/lines']],
  ])('§2.1 %s is a validation problem', async (_name, body, pointers) => {
    const w = await world();
    const c = await constraint(w.a.labId, 'C1');
    const id = await submission(w.a.labId, w.a.student.id);
    await verdict(id, c, 'unsure');
    const problem = await expectProblem(await decide(id, 'C1', w.a.ta, body), 'validation', 400);
    expect((problem.errors as { pointer: string }[]).map((e) => e.pointer).sort()).toEqual(
      pointers,
    );
    expect((await queue(w.a.labId, w.a.ta)).pending).toBe(1);
  });

  it('§2.1 a constraint the lab does not have, or one without a verdict, is not found', async () => {
    const w = await world();
    await constraint(w.a.labId, 'C1');
    const id = await submission(w.a.labId, w.a.student.id);
    await expectProblem(await decide(id, 'C1', w.a.ta, { verdict: 'pass' }), 'not-found', 404);
    await expectProblem(await decide(id, 'C9', w.a.ta, { verdict: 'pass' }), 'not-found', 404);
  });

  it('§2.1 a decision on a published lab is refused', async () => {
    const w = await world();
    const c = await constraint(w.a.labId, 'C1');
    const id = await submission(w.a.labId, w.a.student.id);
    await verdict(id, c, 'violation');
    await json(await decide(id, 'C1', w.a.ta, { verdict: 'violation', lines: [2] }), 200);
    await json(await publish(w.a.labId, w.a.ta), 200);
    await expectProblem(await decide(id, 'C1', w.a.ta, { verdict: 'pass' }), 'lab-published', 409);
  });
});

describe('PA4 §3 Publish', () => {
  async function pendingLab(deadline?: Date) {
    const w = await world(deadline);
    const c = await constraint(w.a.labId, 'C1');
    const id = await submission(w.a.labId, w.a.student.id);
    await verdict(id, c, 'unsure');
    return { w, id };
  }

  it('§3.1 is refused while a queued verdict has no decision: as the TA, another TA and a student', async () => {
    const { w } = await pendingLab();
    const res = await publish(w.a.labId, w.a.ta);
    const problem = await expectProblem(res, 'review-pending', 409);
    expect(problem.detail).toMatch(/\b1\b/);
    await expectProblem(await publish(w.a.labId, w.b.ta), 'not-found', 404);
    await expectProblem(await publish(w.a.labId, w.a.student), 'forbidden', 403);
    await expectProblem(await publish(w.a.labId, w.admin), 'forbidden', 403);
    expect(await publishedAt(w.a.labId, w.a.ta)).toBeNull();
  });

  it('§3.1 is refused before the deadline, even with nothing to review', async () => {
    const w = await world(new Date(Date.now() + HOUR));
    await expectProblem(await publish(w.a.labId, w.a.ta), 'lab-open', 409);
    expect(await publishedAt(w.a.labId, w.a.ta)).toBeNull();
  });

  it.each(['queued', 'judging'] as const)(
    '§3.1 is refused while a counted submission is %s',
    async (status) => {
      const w = await world();
      await constraint(w.a.labId, 'C1');
      await submission(w.a.labId, w.a.student.id, status);
      await expectProblem(await publish(w.a.labId, w.a.ta), 'review-pending', 409);
    },
  );

  it('§3.1 is refused while an accepted counted submission lacks a verdict', async () => {
    const w = await world();
    const c1 = await constraint(w.a.labId, 'C1');
    await constraint(w.a.labId, 'C2');
    const id = await submission(w.a.labId, w.a.student.id);
    await verdict(id, c1, 'pass');
    await json(await decide(id, 'C1', w.a.ta, { verdict: 'pass' }), 200);
    await expectProblem(await publish(w.a.labId, w.a.ta), 'review-pending', 409);
  });

  it('§3.1 §3.2 publishes once every queued verdict is decided, and again changes nothing', async () => {
    const { w, id } = await pendingLab();
    await json(await decide(id, 'C1', w.a.ta, { verdict: 'pass' }), 200);
    const first = await json(await publish(w.a.labId, w.a.ta), 200);
    expect(first).toEqual({
      labId: w.a.labId,
      publishedAt: expect.stringMatching(/Z$/) as string,
      publishedBy: { id: w.a.ta.id, email: await emailOf(w.a.ta.id) },
    });
    const ta2 = await makeUser(env, 'ta');
    await enrol(env, w.a.classId, ta2.id, 'ta');
    expect(await json(await publish(w.a.labId, ta2), 200)).toEqual(first);
    expect(await publishedAt(w.a.labId, w.a.student)).toBe(first.publishedAt);
  });

  it('§3.1 passes outside the sample do not block Publish; the sampled ones do', async () => {
    const w = await world();
    const id = await submission(w.a.labId, w.a.student.id);
    for (let i = 0; i < 11; i++) await verdict(id, await constraint(w.a.labId, `C${i}`), 'pass');
    const q = await queue(w.a.labId, w.a.ta);
    expect(q.pending).toBe(2);
    await expectProblem(await publish(w.a.labId, w.a.ta), 'review-pending', 409);
    for (const item of q.items)
      await json(await decide(id, item.constraint.code, w.a.ta, { verdict: 'pass' }), 200);
    await json(await publish(w.a.labId, w.a.ta), 200);
  });

  it('§3.2 a lab is not published until Publish', async () => {
    const w = await world();
    expect(await publishedAt(w.a.labId, w.a.student)).toBeNull();
  });
});

describe('PA4 §4 what the student sees', () => {
  interface Marks {
    score: number;
    deductions: { constraint: Json; evidence: Json[] }[];
  }
  const marksOf = async (id: number, who: Who) =>
    (await json<{ marks: Marks | null }>(await call('GET', `/v1/submissions/${id}`, who), 200))
      .marks;

  it('§4 no deduction is visible before Publish; after it, the final verdicts give the marks', async () => {
    const w = await world();
    const c1 = await constraint(w.a.labId, 'C1', 3);
    const c2 = await constraint(w.a.labId, 'C2', 4);
    const c3 = await constraint(w.a.labId, 'C3', 2);
    const c4 = await constraint(w.a.labId, 'C4', 5);
    const id = await submission(w.a.labId, w.a.student.id);
    await verdict(id, c1, 'violation'); // the TA agrees: the checker's evidence is shown
    await verdict(id, c2, 'violation'); // the TA rejects it: no deduction
    await verdict(id, c3, 'unsure'); // the TA says violation, with lines of their own
    await verdict(id, c4, 'pass'); // sampled (1 of 1 pass): the TA agrees
    await json(await decide(id, 'C1', w.a.ta, { verdict: 'violation', lines: [2] }), 200);
    await json(await decide(id, 'C2', w.a.ta, { verdict: 'pass' }), 200);
    await json(await decide(id, 'C3', w.a.ta, { verdict: 'violation', lines: [3] }), 200);
    expect(await marksOf(id, w.a.student)).toBeNull();
    await json(await decide(id, 'C4', w.a.ta, { verdict: 'pass' }), 200);
    expect(await marksOf(id, w.a.student)).toBeNull();

    await json(await publish(w.a.labId, w.a.ta), 200);
    expect(await marksOf(id, w.a.student)).toEqual({
      score: 5,
      deductions: [
        {
          constraint: { code: 'C1', text: 'Rule C1', deduction: 3 },
          evidence: [{ line: 2, text: '  std::sort(a, b);' }],
        },
        {
          constraint: { code: 'C3', text: 'Rule C3', deduction: 2 },
          evidence: [{ line: 3, text: '  return 0;' }],
        },
      ],
    });
  });

  it('§4 the score is at least 0, an older submission has no marks, and one not accepted scores 0', async () => {
    const w = await world();
    const c1 = await constraint(w.a.labId, 'C1', 6);
    const c2 = await constraint(w.a.labId, 'C2', 6);
    const old = await submission(
      w.a.labId,
      w.a.student.id,
      'accepted',
      new Date(Date.now() - HOUR),
    );
    const id = await submission(w.a.labId, w.a.student.id);
    for (const c of [c1, c2]) await verdict(id, c, 'violation');
    for (const code of ['C1', 'C2'])
      await json(await decide(id, code, w.a.ta, { verdict: 'violation', lines: [2] }), 200);
    const peer = await student(w.a.classId);
    const wrong = await submission(w.a.labId, peer.id, 'wrong_answer');
    await json(await publish(w.a.labId, w.a.ta), 200);

    expect((await marksOf(id, w.a.student))?.score).toBe(0);
    expect(await marksOf(old, w.a.student)).toBeNull();
    expect(await marksOf(wrong, peer)).toEqual({ score: 0, deductions: [] });
  });
});

// ---- who may call what ----

describe('PA4 role × ownership', () => {
  it.each<[string, (w: Awaited<ReturnType<typeof world>>) => Who, number, string | null]>([
    ['admin', (w) => w.admin, 403, 'forbidden'],
    ['the TA of another class', (w) => w.b.ta, 404, 'not-found'],
    ['the student', (w) => w.a.student, 403, 'forbidden'],
    ['the TA of the class', (w) => w.a.ta, 200, null],
  ])('§2.1 a decision by %s gets %i', async (_name, who, status, slug) => {
    const w = await world();
    const c = await constraint(w.a.labId, 'C1');
    const id = await submission(w.a.labId, w.a.student.id);
    await verdict(id, c, 'unsure');
    const res = await decide(id, 'C1', who(w), { verdict: 'pass' });
    if (slug) await expectProblem(res, slug, status);
    else expect(res.status).toBe(status);
    expect((await queue(w.a.labId, w.a.ta)).pending).toBe(slug ? 1 : 0);
  });

  it.each([
    ['PUT', '/v1/submissions/1/verdicts/C1/decision'],
    ['POST', '/v1/labs/1/publish'],
  ])('%s %s: no token gets 401', async (method, path) => {
    await expectProblem(
      await call(method, path, undefined, method === 'PUT' ? {} : undefined),
      'unauthenticated',
      401,
    );
  });

  it('§3.1 another class and a missing lab get the same response', async () => {
    const w = await world();
    const a = await expectProblem(await publish(w.a.labId, w.b.ta), 'not-found', 404);
    const b = await expectProblem(await publish(2_147_483_647, w.b.ta), 'not-found', 404);
    expect(a).toEqual(b);
  });

  it('the documentation describes both endpoints', async () => {
    const spec = (await (await fetch(`${env.baseUrl}/docs/json`)).json()) as {
      paths: Record<string, Json>;
    };
    expect(Object.keys(spec.paths)).toEqual(
      expect.arrayContaining([
        '/v1/submissions/{submissionId}/verdicts/{constraintCode}/decision',
        '/v1/labs/{labId}/publish',
      ]),
    );
  });
});
