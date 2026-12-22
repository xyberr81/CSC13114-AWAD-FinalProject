// docs/contract/admin.md §1.2, the log line. A client cannot see it, so this file starts a server of
// its own, always in-process, and reads what that server logs.
import { randomUUID } from 'node:crypto';
import { Writable } from 'node:stream';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { users } from '../../src/db/schema.js';
import { hashPassword } from '../../src/password.js';
import { issueToken } from '../../src/auth.js';
import { makeUser, startEnv, type TestEnv } from './helpers.js';

const lines: string[] = [];
let env: TestEnv;
let app: ReturnType<typeof buildApp>;
let baseUrl: string;

beforeAll(async () => {
  env = await startEnv();
  const stream = new Writable({
    write(chunk: Buffer, _encoding, done) {
      lines.push(chunk.toString());
      done();
    },
  });
  // The level the server has when LOG_LEVEL is not set (config.ts).
  app = buildApp({ db: env.db, jwtSecret: env.secret }, { logger: { level: 'info', stream } });
  baseUrl = await app.listen({ port: 0, host: '127.0.0.1' });
});
afterAll(async () => {
  await app.close();
  await env.close();
});

describe('Admin §1.2 the log of a password an admin sets', () => {
  it('§1.2 has the admin, the account and the time, and no password; a refusal logs no change', async () => {
    const adminPassword = `admin-${randomUUID()}`;
    const newPassword = `new-${randomUUID()}`;
    const [admin] = await env.db
      .insert(users)
      .values({
        email: `${randomUUID()}@test.local`,
        passwordHash: await hashPassword(adminPassword),
        role: 'admin',
      })
      .returning({ id: users.id });
    const target = await makeUser(env, 'student');
    const token = await issueToken(admin!.id, env.secret);
    const set = async (confirm: string) =>
      (
        await fetch(`${baseUrl}/v1/users/${target.id}/password`, {
          method: 'PUT',
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
          body: JSON.stringify({ adminPassword: confirm, newPassword }),
        })
      ).status;
    const changes = () =>
      lines
        .map((line) => JSON.parse(line) as Record<string, unknown>)
        .filter((entry) => 'accountId' in entry);

    const wrong = `wrong-${randomUUID()}`;
    expect(await set(wrong)).toBe(422);
    expect(changes()).toEqual([]);

    const before = Date.now();
    expect(await set(adminPassword)).toBe(204);
    expect(changes()).toEqual([
      expect.objectContaining({ adminId: admin!.id, accountId: target.id }),
    ]);
    // The contract asks for the time, not for its format: milliseconds and ISO 8601 both do.
    const time = new Date(changes()[0]!.time as number | string).getTime();
    expect(time).toBeGreaterThanOrEqual(before);

    const all = lines.join('');
    for (const secret of [wrong, adminPassword, newPassword, token, 'scrypt$']) {
      expect(all).not.toContain(secret);
    }
  });
});
