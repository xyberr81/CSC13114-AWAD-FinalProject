// What the logs may hold. A student's email, code or number in a log line is a leak, and a failed
// database query carries all three in its parameters.
import { Writable } from 'node:stream';
import { DrizzleQueryError } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { createDb } from '../../src/db/client.js';
import { createLogger } from '../../src/log.js';

const EMAIL = '23120999@student.test';

function capture() {
  let text = '';
  const stream = new Writable({
    write(chunk, _encoding, done) {
      text += String(chunk);
      done();
    },
  });
  const lines = () =>
    text
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Record<string, unknown>);
  return { stream, text: () => text, lines };
}

const failedQuery = () =>
  new DrizzleQueryError(
    'insert into "users" ("email") values ($1)',
    [EMAIL],
    Object.assign(
      new Error('duplicate key value violates unique constraint "users_email_unique"'),
      {
        code: '23505',
        detail: `Key (email)=(${EMAIL}) already exists.`,
      },
    ),
  );

describe('createLogger()', () => {
  it('writes one JSON object per line, with time, level and service', () => {
    const { stream, lines } = capture();
    createLogger('judge-worker', 'info', stream).info({ submissionId: 7 }, 'judged');
    expect(lines()).toEqual([
      {
        time: expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/) as string,
        level: 'info',
        service: 'judge-worker',
        submissionId: 7,
        msg: 'judged',
      },
    ]);
  });

  it('keeps the query and the cause of a failed query, not its parameters', () => {
    const { stream, text, lines } = capture();
    createLogger('api', 'info', stream).error({ err: failedQuery() }, 'unhandled error');
    expect(text()).not.toContain(EMAIL);
    expect(lines()[0]).toMatchObject({
      msg: 'unhandled error',
      err: {
        type: 'DrizzleQueryError',
        message: 'Failed query: insert into "users" ("email") values ($1)',
        stack: expect.stringContaining('log.test.ts') as string,
        cause: { code: '23505', message: expect.stringContaining('users_email_unique') as string },
      },
    });
  });

  it.each([
    ['the error alone', (log: ReturnType<typeof createLogger>) => log.error(failedQuery())],
    [
      'an error without a message of ours',
      (log: ReturnType<typeof createLogger>) => log.error({ err: failedQuery() }),
    ],
    [
      'a child logger',
      (log: ReturnType<typeof createLogger>) =>
        log.child({ submissionId: 7 }).error({ err: failedQuery() }, 'job failed'),
    ],
  ])('does not leak the parameters through %s', (_name, write) => {
    const { stream, text, lines } = capture();
    write(createLogger('api', 'info', stream));
    expect(lines()).toHaveLength(1);
    expect(text()).not.toContain(EMAIL);
  });

  it('does not take a line of the parameters for a stack frame', () => {
    const { stream, text, lines } = capture();
    const error = new DrizzleQueryError(
      'insert into "submissions" ("code") values ($1)',
      ['int main() {\n    at = 0;\n}'],
      new Error('connection lost'),
    );
    createLogger('api', 'info', stream).error({ err: error }, 'unhandled error');
    expect(text()).not.toContain('at = 0;');
    expect(lines()[0]).toMatchObject({
      err: { stack: expect.stringContaining('log.test.ts') as string },
    });
  });

  it('writes no stack when the message was changed after the error was made', () => {
    const { stream, text } = capture();
    const error = new Error('int main() {\n    at = 0;\n}');
    // Read once, the stack is fixed and keeps the first message.
    expect(error.stack).toContain('at = 0;');
    error.message = 'rewritten';
    createLogger('api', 'info', stream).error({ err: error }, 'unhandled error');
    expect(text()).toContain('rewritten');
    expect(text()).not.toContain('at = 0;');
  });

  it('does not write what was thrown when it is not an Error', () => {
    const { stream, text } = capture();
    createLogger('api', 'info', stream).error({ err: { email: EMAIL } }, 'unhandled error');
    expect(text()).not.toContain(EMAIL);
  });
});

describe('the API', () => {
  it('logs a request and a database that is down without the email, password or query string', async () => {
    const { stream, text, lines } = capture();
    const { db, pool } = createDb('postgres://nobody:nothing@127.0.0.1:1/none');
    const app = buildApp(
      { db, jwtSecret: 'unit-test-secret-unit-test-secret' },
      { logger: { level: 'info', stream } },
    );
    const res = await app.inject({
      method: 'POST',
      url: `/v1/auth/login?email=${EMAIL}`,
      payload: { email: EMAIL, password: 'correct horse battery' },
    });
    await app.close();
    await pool.end();

    expect(res.statusCode).toBe(500);
    expect(text()).not.toContain('23120999');
    expect(text()).not.toContain('correct horse');
    expect(lines().every((line) => line.service === 'api')).toBe(true);
    expect(lines()).toContainEqual(
      expect.objectContaining({ req: { method: 'POST', url: '/v1/auth/login' } }),
    );
    expect(lines().find((line) => line.level === 'error')).toMatchObject({
      msg: 'unhandled error',
      err: { cause: { code: 'ECONNREFUSED' } },
    });
  });
});
