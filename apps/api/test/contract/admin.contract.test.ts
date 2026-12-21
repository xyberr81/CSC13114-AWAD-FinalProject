// Written from docs/contract/admin.md. HTTP only; rows are arranged directly in the database.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { users } from '../../src/db/schema.js';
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

type Role = 'admin' | 'ta' | 'student';
type Json = Record<string, unknown>;
interface Account {
  id: number;
  email: string;
  password: string;
  token: string;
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
async function json<T = Json>(res: Response, status: number): Promise<T> {
  expect(res.status).toBe(status);
  return (await res.json()) as T;
}
async function expectNoContent(res: Response) {
  expect(res.status).toBe(204);
  expect(await res.text()).toBe('');
}
const login = (email: string, password: string) =>
  call('POST', '/v1/auth/login', undefined, { email, password });

async function expectLogin({ email }: Account, password: string, works: boolean) {
  const res = await login(email, password);
  if (works) expect(res.status).toBe(200);
  else await expectProblem(res, 'invalid-credentials', 401);
}

/** An account that can log in: helpers.makeUser stores no usable password. */
async function account(role: Role): Promise<Account> {
  const maker = await makeUser(env, 'admin');
  const email = `${randomUUID()}@test.local`;
  const password = `old-${randomUUID()}`;
  const { id } = await json<{ id: number }>(
    await call('POST', '/v1/users', maker, { email, password, role }),
    201,
  );
  const { token } = await json<{ token: string }>(await login(email, password), 200);
  return { id, email, password, token };
}

interface UserPage {
  items: { id: number; email: string; role: Role; createdAt: string }[];
  page: number;
  pageSize: number;
  total: number;
}

describe('Admin §1.1 the list of accounts', () => {
  /** Accounts whose emails share a tag of their own, so other tests' accounts stay out of the list. */
  async function tagged(rows: [local: string, role: Role][]) {
    const tag = randomUUID();
    const made: { id: number; email: string; role: Role; createdAt: string }[] = [];
    for (const [local, role] of rows) {
      const [row] = await env.db
        .insert(users)
        .values({ email: `${local}.${tag}@test.local`, passwordHash: 'secret-hash', role })
        .returning();
      made.push({
        id: row!.id,
        email: row!.email,
        role: row!.role,
        createdAt: row!.createdAt.toISOString(),
      });
    }
    return { tag, made };
  }
  const list = async (query: Record<string, string>) =>
    json<UserPage>(
      await call(
        'GET',
        `/v1/users?${new URLSearchParams(query).toString()}`,
        await makeUser(env, 'admin'),
      ),
      200,
    );

  it('§1.1 newest first, with these fields and no others', async () => {
    const { tag, made } = await tagged([
      ['a', 'student'],
      ['b', 'ta'],
      ['c', 'admin'],
    ]);
    expect(await list({ q: tag })).toEqual({
      items: [...made].reverse(),
      page: 1,
      pageSize: 20,
      total: 3,
    });
  });

  it('§1.1 without a query, the newest account comes first', async () => {
    const admin = await makeUser(env, 'admin');
    const body = await json<UserPage>(await call('GET', '/v1/users', admin), 200);
    // Other test files add accounts meanwhile: only what holds whatever they add.
    expect(body.items[0]!.id).toBeGreaterThanOrEqual(admin.id);
    expect(body.items.map((u) => u.id)).toEqual(body.items.map((u) => u.id).sort((x, y) => y - x));
    expect(body).toMatchObject({ page: 1, pageSize: 20 });
    expect(body.total).toBeGreaterThanOrEqual(body.items.length);
  });

  it('§1.1 q matches inside the email, in any letter case', async () => {
    const { tag, made } = await tagged([
      ['anna', 'ta'],
      ['hoang', 'ta'],
    ]);
    const body = await list({ q: `ANNA.${tag.toUpperCase()}` });
    expect(body.items).toEqual([made[0]]);
    expect(body.total).toBe(1);
  });

  it('§1.1 % and _ in q match only themselves', async () => {
    const { tag, made } = await tagged([
      ['a_b', 'ta'],
      ['axb', 'ta'],
      ['a%b', 'ta'],
    ]);
    expect((await list({ q: `a_b.${tag}` })).items).toEqual([made[0]]);
    expect((await list({ q: `a%b.${tag}` })).items).toEqual([made[2]]);
  });

  it('§1.1 role filters, and with q an account must match both', async () => {
    const { tag, made } = await tagged([
      ['a', 'student'],
      ['b', 'ta'],
      ['c', 'student'],
    ]);
    const body = await list({ q: tag, role: 'student' });
    expect(body.items).toEqual([made[2], made[0]]);
    expect(body.total).toBe(2);

    const tas = await list({ role: 'ta', pageSize: '100' });
    expect(tas.items.length).toBeGreaterThan(0);
    expect(new Set(tas.items.map((u) => u.role))).toEqual(new Set(['ta']));
  });

  it('§1.1 pages; total counts all pages; past the end is an empty page', async () => {
    const { tag, made } = await tagged([
      ['a', 'ta'],
      ['b', 'ta'],
      ['c', 'ta'],
    ]);
    const page = (n: number) => list({ q: tag, page: String(n), pageSize: '2' });
    expect(await page(1)).toEqual({ items: [made[2], made[1]], page: 1, pageSize: 2, total: 3 });
    expect(await page(2)).toEqual({ items: [made[0]], page: 2, pageSize: 2, total: 3 });
    expect(await page(2_147_483_647)).toEqual({
      items: [],
      page: 2_147_483_647,
      pageSize: 2,
      total: 3,
    });
  });

  it.each<[name: string, query: string, parameters: string[]]>([
    ['all four', '?q=&role=root&page=0&pageSize=101', ['page', 'pageSize', 'q', 'role']],
    ['q of 255 characters', `?q=${'a'.repeat(255)}`, ['q']],
    ['U+0000 in q', '?q=a%00b', ['q']],
    ['q given twice, with a bad page', '?q=a&q=b&page=x', ['page', 'q']],
    ['a role in capitals', '?role=TA', ['role']],
    ['a fraction and an empty value', '?page=1.5&pageSize=', ['page', 'pageSize']],
    ['a page past the largest integer', '?page=2147483648', ['page']],
  ])('§1.1 lists every bad parameter: %s', async (_name, query, parameters) => {
    const res = await call('GET', `/v1/users${query}`, await makeUser(env, 'admin'));
    const { errors } = await expectProblem(res, 'validation', 400);
    const entries = errors as { parameter?: string; pointer?: string }[];
    expect([...new Set(entries.map((e) => e.parameter))].sort()).toEqual(parameters);
    expect(entries.filter((e) => 'pointer' in e)).toEqual([]);
  });

  it.each(['ta', 'student'] as const)('§1.1 a %s gets 403', async (role) => {
    await expectProblem(
      await call('GET', '/v1/users', await makeUser(env, role)),
      'forbidden',
      403,
    );
  });

  it('§1.1 no token gets 401', async () => {
    await expectProblem(await call('GET', '/v1/users'), 'unauthenticated', 401);
  });
});

describe('Admin §1.2 an admin sets a password', () => {
  const NEW = 'brand new password';
  const set = (admin: { token: string }, id: number | string, body: unknown) =>
    call('PUT', `/v1/users/${id}/password`, admin, body);

  it.each(['ta', 'student'] as const)(
    '§1.2 the new password of a %s works, the old one does not, an older token still does',
    async (role) => {
      const [admin, target] = [await account('admin'), await account(role)];
      await expectNoContent(
        await set(admin, target.id, { adminPassword: admin.password, newPassword: NEW }),
      );
      await expectLogin(target, NEW, true);
      await expectLogin(target, target.password, false);
      await expectLogin(admin, admin.password, true);
      expect((await call('GET', '/v1/me', target)).status).toBe(200);
    },
  );

  it("§1.2 a wrong adminPassword is 422 and changes nothing, even if it is the account's own", async () => {
    const [admin, target] = [await account('admin'), await account('ta')];
    for (const adminPassword of ['not it', target.password]) {
      const res = await set(admin, target.id, { adminPassword, newPassword: NEW });
      expect((await expectProblem(res, 'wrong-password', 422)).title).toBe('Wrong password');
    }
    await expectLogin(target, target.password, true);
    await expectLogin(target, NEW, false);
  });

  it("§1.2 an admin's account is 403, another's and one's own, before the password is checked", async () => {
    const [admin, other] = [await account('admin'), await account('admin')];
    for (const target of [admin, other]) {
      for (const adminPassword of [admin.password, 'not it']) {
        const res = await set(admin, target.id, { adminPassword, newPassword: NEW });
        await expectProblem(res, 'forbidden', 403);
      }
      await expectLogin(target, target.password, true);
    }
  });

  it('§1.2 lists every broken field, before it looks at whose account it is', async () => {
    const [admin, other] = [await makeUser(env, 'admin'), await makeUser(env, 'admin')];
    const pointers = async (body: unknown) => {
      const problem = await expectProblem(await set(admin, other.id, body), 'validation', 400);
      return (problem.errors as { pointer: string }[]).map((e) => e.pointer).sort();
    };
    expect(await pointers({})).toEqual(['/adminPassword', '/newPassword']);
    expect(await pointers({ adminPassword: '', newPassword: 'short12' })).toEqual([
      '/adminPassword',
      '/newPassword',
    ]);
    expect(
      await pointers({ adminPassword: 'a'.repeat(201), newPassword: 'a'.repeat(201) }),
    ).toEqual(['/adminPassword', '/newPassword']);
    expect(await pointers({ adminPassword: 'x', newPassword: 12345678 })).toEqual(['/newPassword']);
  });

  it.each(['0', 'abc', '2147483647', '99999999999'])(
    '§1.2 no account %s: 404, before the body is read',
    async (id) => {
      const admin = await makeUser(env, 'admin');
      await expectProblem(await set(admin, id, {}), 'not-found', 404);
      // The same request for an account that exists gets past this check, so the 404 is about the id.
      const { id: real } = await makeUser(env, 'student');
      await expectProblem(await set(admin, real, {}), 'validation', 400);
    },
  );

  it('§1.2 a TA and a student get 403, for a real account and a missing one', async () => {
    const target = await makeUser(env, 'student');
    for (const role of ['ta', 'student'] as const) {
      const caller = await makeUser(env, role);
      for (const id of [target.id, caller.id, 2_147_483_647]) {
        await expectProblem(await set(caller, id, {}), 'forbidden', 403);
      }
    }
  });

  it('§1.2 no token gets 401', async () => {
    const target = await makeUser(env, 'student');
    const res = await call('PUT', `/v1/users/${target.id}/password`, undefined, {});
    await expectProblem(res, 'unauthenticated', 401);
  });
});

describe('Admin §1.3 changing your own password', () => {
  const NEW = 'brand new password';
  const change = (who: { token: string }, body: unknown) =>
    call('PUT', '/v1/me/password', who, body);

  it.each(['admin', 'ta', 'student'] as const)(
    '§1.3 for a %s the new password works, the old one does not, and the caller stays signed in',
    async (role) => {
      const [me, other] = [await account(role), await account(role)];
      await expectNoContent(await change(me, { currentPassword: me.password, newPassword: NEW }));
      await expectLogin(me, NEW, true);
      await expectLogin(me, me.password, false);
      await expectLogin(other, other.password, true);
      expect((await call('GET', '/v1/me', me)).status).toBe(200);
    },
  );

  it('§1.3 a wrong currentPassword is 422 and changes nothing', async () => {
    const me = await account('student');
    const res = await change(me, { currentPassword: 'not it', newPassword: NEW });
    expect((await expectProblem(res, 'wrong-password', 422)).title).toBe('Wrong password');
    await expectLogin(me, me.password, true);
    await expectLogin(me, NEW, false);
  });

  it('§1.2 §1.3 the owner replaces a password an admin set', async () => {
    const [admin, me] = [await account('admin'), await account('student')];
    const temporary = 'set by the admin';
    await expectNoContent(
      await call('PUT', `/v1/users/${me.id}/password`, admin, {
        adminPassword: admin.password,
        newPassword: temporary,
      }),
    );
    await expectNoContent(await change(me, { currentPassword: temporary, newPassword: NEW }));
    await expectLogin(me, NEW, true);
    await expectLogin(me, temporary, false);
  });

  it('§1.3 lists every broken field', async () => {
    const me = await makeUser(env, 'ta');
    for (const body of [{}, { currentPassword: '', newPassword: 'short12' }]) {
      const problem = await expectProblem(await change(me, body), 'validation', 400);
      expect((problem.errors as { pointer: string }[]).map((e) => e.pointer).sort()).toEqual([
        '/currentPassword',
        '/newPassword',
      ]);
    }
  });

  it('§1.3 no token gets 401', async () => {
    const res = await call('PUT', '/v1/me/password', undefined, {});
    await expectProblem(res, 'unauthenticated', 401);
  });
});

/** Two classes, each with a TA, a student and a lab; and an admin. */
async function classroom() {
  const make = async () => {
    const classId = await makeClass(env);
    const labId = await makeLab(env, classId);
    const ta = await makeUser(env, 'ta');
    const student = await makeUser(env, 'student');
    await enrol(env, classId, ta.id, 'ta');
    await enrol(env, classId, student.id, 'student');
    return { classId, labId, ta, student };
  };
  return { a: await make(), b: await make(), admin: await makeUser(env, 'admin') };
}
const MISSING = 2_147_483_647;
const emailOf = async (who: { token: string }) =>
  (await json<{ email: string }>(await call('GET', '/v1/me', who), 200)).email;

interface ClassItem {
  id: number;
  code: string;
  name: string;
}
async function classesOf(who: { token: string }) {
  return (await json<{ items: ClassItem[] }>(await call('GET', '/v1/classes', who), 200)).items;
}
async function classOf(who: { token: string }, id: number) {
  return (await classesOf(who)).find((c) => c.id === id);
}
interface Member {
  id: number;
  email: string;
  role: 'ta' | 'student';
}
const members = async (who: { token: string }, classId: number) =>
  (await json<{ items: Member[] }>(await call('GET', `/v1/classes/${classId}/members`, who), 200))
    .items;

describe('Admin §2.1 renaming a class', () => {
  const rename = (who: { token: string } | undefined, id: number | string, body: unknown) =>
    call('PATCH', `/v1/classes/${id}`, who, body);

  it('§2.1 changes the name of that class only; a code in the body is ignored', async () => {
    const { a, b, admin } = await classroom();
    const [before, other] = [await classOf(admin, a.classId), await classOf(admin, b.classId)];
    const renamed = { id: a.classId, code: before!.code, name: 'Lập trình web' };
    const res = await rename(admin, a.classId, { name: 'Lập trình web', code: 'NEW', id: 1 });
    expect(await json(res, 200)).toEqual(renamed);
    expect(await classOf(a.student, a.classId)).toEqual(renamed);
    expect(await classOf(admin, b.classId)).toEqual(other);
  });

  it('§2.1 two classes may have the same name', async () => {
    const { a, b, admin } = await classroom();
    for (const { classId } of [a, b]) {
      expect((await rename(admin, classId, { name: 'Web' })).status).toBe(200);
    }
  });

  it.each<[string, unknown]>([
    ['no name', {}],
    ['only a code', { code: 'NEW' }],
    ['an empty name', { name: '' }],
    ['a blank name', { name: '   ' }],
    ['a name of 201 characters', { name: 'a'.repeat(201) }],
    ['a name that is a number', { name: 5 }],
    ['U+0000 in the name', { name: 'a\u0000b' }],
  ])('§2.1 rejects %s', async (_name, body) => {
    const { a, admin } = await classroom();
    const before = await classOf(admin, a.classId);
    const problem = await expectProblem(await rename(admin, a.classId, body), 'validation', 400);
    const pointers = (problem.errors as { pointer: string }[]).map((e) => e.pointer);
    expect([...new Set(pointers)]).toEqual(['/name']);
    expect(await classOf(admin, a.classId)).toEqual(before);
  });

  it('§2.1 no such class is 404, before the body is read', async () => {
    const { a, admin } = await classroom();
    for (const id of [MISSING, 0, 'abc']) {
      await expectProblem(await rename(admin, id, {}), 'not-found', 404);
    }
    // The same request for a class that exists gets past this check, so the 404 is about the id.
    await expectProblem(await rename(admin, a.classId, {}), 'validation', 400);
  });

  it('§2.1 a TA and a student get 403, even in their own class; no token gets 401', async () => {
    const { a } = await classroom();
    for (const who of [a.ta, a.student]) {
      for (const id of [a.classId, MISSING]) {
        await expectProblem(await rename(who, id, { name: 'Mine' }), 'forbidden', 403);
      }
    }
    const res = await rename(undefined, a.classId, { name: 'Mine' });
    await expectProblem(res, 'unauthenticated', 401);
  });
});

describe('Admin §2.2 the members of a class', () => {
  it('§2.2 an admin and a TA of the class see TAs first, then students, each by id', async () => {
    const { a, admin } = await classroom();
    // Made after the first student, so an order by id alone would put this TA last.
    const [ta2, student2] = [await makeUser(env, 'ta'), await makeUser(env, 'student')];
    await enrol(env, a.classId, student2.id, 'student');
    await enrol(env, a.classId, ta2.id, 'ta');
    const expected = [
      { id: a.ta.id, email: await emailOf(a.ta), role: 'ta' },
      { id: ta2.id, email: await emailOf(ta2), role: 'ta' },
      { id: a.student.id, email: await emailOf(a.student), role: 'student' },
      { id: student2.id, email: await emailOf(student2), role: 'student' },
    ];
    for (const who of [admin, a.ta]) {
      const res = await call('GET', `/v1/classes/${a.classId}/members`, who);
      expect(await json(res, 200)).toEqual({ items: expected });
    }
  });

  it('§2.2 a class without members has no items', async () => {
    const [classId, admin] = [await makeClass(env), await makeUser(env, 'admin')];
    expect(await members(admin, classId)).toEqual([]);
  });

  it('§2.2 every member is listed, however many', async () => {
    const { a, admin } = await classroom();
    const rows = await env.db
      .insert(users)
      .values(
        Array.from({ length: 120 }, () => ({
          email: `${randomUUID()}@test.local`,
          passwordHash: 'x',
          role: 'student' as const,
        })),
      )
      .returning({ id: users.id });
    for (const { id } of rows) await enrol(env, a.classId, id, 'student');
    expect(await members(admin, a.classId)).toHaveLength(122);
  });

  it("§2.2 another class's TA gets the same 404 as for a class that does not exist", async () => {
    const { a, b, admin } = await classroom();
    const get = (who: { token: string }, id: number | string) =>
      call('GET', `/v1/classes/${id}/members`, who);
    const notTheirs = await expectProblem(await get(b.ta, a.classId), 'not-found', 404);
    expect(await expectProblem(await get(b.ta, MISSING), 'not-found', 404)).toEqual(notTheirs);
    for (const id of [MISSING, 0, 'abc']) {
      expect(await expectProblem(await get(admin, id), 'not-found', 404)).toEqual(notTheirs);
    }
  });

  it('§2.2 a student gets 403, even in their own class; no token gets 401', async () => {
    const { a } = await classroom();
    const path = `/v1/classes/${a.classId}/members`;
    await expectProblem(await call('GET', path, a.student), 'forbidden', 403);
    await expectProblem(await call('GET', path), 'unauthenticated', 401);
  });
});

describe('Admin §2.3 removing a TA from a class', () => {
  const remove = (
    who: { token: string } | undefined,
    classId: number | string,
    userId: number | string,
  ) => call('DELETE', `/v1/classes/${classId}/members/${userId}`, who);

  it('§2.3 the TA loses the class, its labs and its queue at once, and keeps their other classes', async () => {
    const { a, b, admin } = await classroom();
    await enrol(env, b.classId, a.ta.id, 'ta');
    const paths = [
      `/v1/classes/${a.classId}/members`,
      `/v1/classes/${a.classId}/labs`,
      `/v1/labs/${a.labId}`,
      `/v1/labs/${a.labId}/review-queue`,
    ];
    for (const path of paths) expect((await call('GET', path, a.ta)).status).toBe(200);

    await expectNoContent(await remove(admin, a.classId, a.ta.id));
    for (const path of paths) {
      await expectProblem(await call('GET', path, a.ta), 'not-found', 404);
    }
    expect((await classesOf(a.ta)).map((c) => c.id)).toEqual([b.classId]);
    expect((await call('GET', `/v1/labs/${b.labId}/review-queue`, a.ta)).status).toBe(200);
    // They were the last TA. The student and the lab stay.
    expect((await members(admin, a.classId)).map((m) => m.id)).toEqual([a.student.id]);
    expect((await call('GET', `/v1/labs/${a.labId}`, a.student)).status).toBe(200);
  });

  it('§2.3 the other TAs of the class stay', async () => {
    const { a, admin } = await classroom();
    const ta2 = await makeUser(env, 'ta');
    await enrol(env, a.classId, ta2.id, 'ta');
    await expectNoContent(await remove(admin, a.classId, a.ta.id));
    expect((await members(admin, a.classId)).map((m) => m.id)).toEqual([ta2.id, a.student.id]);
  });

  it('§2.3 a second identical request is 404; adding the TA again gives the access back', async () => {
    const { a, admin } = await classroom();
    await expectNoContent(await remove(admin, a.classId, a.ta.id));
    await expectProblem(await remove(admin, a.classId, a.ta.id), 'not-found', 404);
    const body = { email: await emailOf(a.ta), role: 'ta' };
    await json(await call('POST', `/v1/classes/${a.classId}/members`, admin, body), 200);
    expect((await call('GET', `/v1/labs/${a.labId}/review-queue`, a.ta)).status).toBe(200);
  });

  it('§2.3 a student member is 403 and stays', async () => {
    const { a, admin } = await classroom();
    await expectProblem(await remove(admin, a.classId, a.student.id), 'forbidden', 403);
    expect((await members(admin, a.classId)).map((m) => m.id)).toEqual([a.ta.id, a.student.id]);
  });

  it('§2.3 no such class, and no member with this id, are 404 and remove nobody', async () => {
    const { a, b, admin } = await classroom();
    for (const [classId, userId] of [
      [MISSING, a.ta.id],
      ['abc', a.ta.id],
      [a.classId, b.ta.id],
      [a.classId, b.student.id],
      [a.classId, admin.id],
      [a.classId, MISSING],
      [a.classId, 'abc'],
      [a.classId, 0],
    ] as const) {
      await expectProblem(await remove(admin, classId, userId), 'not-found', 404);
    }
    expect(await members(admin, a.classId)).toHaveLength(2);
    expect(await members(admin, b.classId)).toHaveLength(2);
  });

  it.each([
    ['broken JSON', 'application/json', '{"role":'],
    ['text', 'text/plain', 'please'],
  ])('§2.3 a request body is not read: %s', async (_name, type, body) => {
    const { a, admin } = await classroom();
    const res = await fetch(`${env.baseUrl}/v1/classes/${a.classId}/members/${a.ta.id}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${admin.token}`, 'content-type': type },
      body,
    });
    await expectNoContent(res);
  });

  it('§2.3 a TA and a student get 403, even for themselves; no token gets 401', async () => {
    const { a, admin } = await classroom();
    for (const who of [a.ta, a.student]) {
      for (const userId of [a.ta.id, a.student.id, MISSING]) {
        await expectProblem(await remove(who, a.classId, userId), 'forbidden', 403);
      }
    }
    await expectProblem(await remove(undefined, a.classId, a.ta.id), 'unauthenticated', 401);
    expect(await members(admin, a.classId)).toHaveLength(2);
  });
});
