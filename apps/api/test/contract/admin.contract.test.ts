// Written from docs/contract/admin.md. HTTP only; rows are arranged directly in the database.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { users } from '../../src/db/schema.js';
import { expectProblem, makeUser, startEnv, type TestEnv } from './helpers.js';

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
