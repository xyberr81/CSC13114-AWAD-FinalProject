import { describe, expect, it } from 'vitest';
import { devSeedDatabaseUrl } from '../../src/seed-dev-guard.js';

const url = (host: string) => `postgres://leetkob:pw@${host}:5432/leetkob`;

describe('devSeedDatabaseUrl()', () => {
  it.each(['localhost', '127.0.0.1', '[::1]', 'LOCALHOST'])('allows the local host %s', (host) => {
    expect(devSeedDatabaseUrl({ DATABASE_URL: url(host) })).toBe(url(host));
  });

  it('refuses a database on another host', () => {
    expect(() => devSeedDatabaseUrl({ DATABASE_URL: url('db.example.com') })).toThrow(
      /db\.example\.com.*ALLOW_DEV_SEED=1/,
    );
  });

  it('refuses a host that only starts like a local one', () => {
    expect(() => devSeedDatabaseUrl({ DATABASE_URL: url('localhost.example.com') })).toThrow(
      /localhost\.example\.com/,
    );
    expect(() => devSeedDatabaseUrl({ DATABASE_URL: url('127.0.0.1.nip.io') })).toThrow(
      /127\.0\.0\.1\.nip\.io/,
    );
  });

  it('reads the host query parameter, which pg prefers over the host of the URL', () => {
    const DATABASE_URL = `${url('localhost')}?host=db.example.com`;
    expect(() => devSeedDatabaseUrl({ DATABASE_URL })).toThrow(/db\.example\.com/);
  });

  it('allows another host with ALLOW_DEV_SEED=1, and only with 1', () => {
    const DATABASE_URL = url('db.example.com');
    expect(devSeedDatabaseUrl({ DATABASE_URL, ALLOW_DEV_SEED: '1' })).toBe(DATABASE_URL);
    expect(() => devSeedDatabaseUrl({ DATABASE_URL, ALLOW_DEV_SEED: 'true' })).toThrow(
      /ALLOW_DEV_SEED/,
    );
  });

  it('refuses NODE_ENV=production even on localhost and with ALLOW_DEV_SEED=1', () => {
    expect(() =>
      devSeedDatabaseUrl({
        DATABASE_URL: url('localhost'),
        NODE_ENV: 'production',
        ALLOW_DEV_SEED: '1',
      }),
    ).toThrow(/NODE_ENV=production/);
  });

  it('refuses a missing or unparsable DATABASE_URL', () => {
    expect(() => devSeedDatabaseUrl({})).toThrow(/DATABASE_URL is required/);
    expect(() => devSeedDatabaseUrl({ DATABASE_URL: 'not a url' })).toThrow(/not a valid URL/);
  });
});
