import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import type { Db } from '../../src/db/client.js';

const SECRET = 'unit-test-secret-unit-test-secret';
const unusedDb = {} as Db;

async function getVersion(commit?: string) {
  const app = buildApp({ db: unusedDb, jwtSecret: SECRET, commit });
  const res = await app.inject({ method: 'GET', url: '/v1/version' });
  await app.close();
  return res;
}

describe('GET /v1/version', () => {
  it('answers the commit the server was built from, without a token', async () => {
    const commit = '6a421fa0c1d2e3f405162738495a6b7c8d9e0f11';
    const res = await getVersion(commit);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ commit });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('says unknown when the build did not set a commit', async () => {
    expect((await getVersion()).json()).toEqual({ commit: 'unknown' });
    expect((await getVersion('')).json()).toEqual({ commit: 'unknown' });
  });
});
