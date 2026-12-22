// What load.js and setup.js share: settings, accounts and requests.
export const STUDENTS = 80;
export const CLASS_CODE = 'LOADTEST';
export const TA_EMAIL = 'loadtest-ta@load.test';
export const studentEmail = (n) => `loadtest-${String(n).padStart(2, '0')}@load.test`;

process.on('uncaughtException', (/** @type {any} */ error) => {
  console.error(error.message, error.cause?.message ?? '');
  process.exit(1);
});

export function setting(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`${name} is not set. See load/README.md.`);
    process.exit(2);
  }
  return value;
}

export const BASE_URL = setting('BASE_URL').replace(/\/+$/, '');
const { protocol, hostname } = new URL(BASE_URL);
if (
  protocol !== 'https:' &&
  !['localhost', '127.0.0.1', 'host.docker.internal'].includes(hostname)
) {
  console.error('BASE_URL must start with https://, because passwords are sent to it.');
  process.exit(2);
}

/**
 * One request. Resolves for every HTTP status; rejects when there is no answer.
 * @param {string} method
 * @param {string} path
 * @param {{ token?: string, body?: unknown, headers?: Record<string, string> }} [options]
 */
export async function request(method, path, { token, body, headers } = {}) {
  const response = await fetch(BASE_URL + path, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: response.status, headers: response.headers, json };
}

/** A request of the preparation, where anything but the expected status ends the run. */
export async function must(method, path, options, ...expected) {
  const response = await request(method, path, options);
  if (!expected.includes(response.status)) {
    const why = response.json?.detail ?? 'no details';
    throw new Error(`${method} ${path} answered ${response.status}: ${why}`);
  }
  return response.json;
}

export async function login(email, password) {
  const { status, json } = await request('POST', '/v1/auth/login', { body: { email, password } });
  if (status !== 200) throw new Error(`${email} could not log in (${status}). Run setup first?`);
  return json.token;
}

/** Runs `work` on every item, `limit` at a time, and keeps the order of the results. */
export async function inParallel(items, limit, work) {
  const results = new Array(items.length);
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await work(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: limit }, lane));
  return results;
}
