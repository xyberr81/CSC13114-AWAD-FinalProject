// The load test: 80 students submit to one lab within 10 seconds, and every submission is followed to
// its last verdict. It talks to the public API only, so it runs from anywhere.
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  BASE_URL,
  CLASS_CODE,
  inParallel,
  login,
  must,
  request,
  setting,
  STUDENTS,
  studentEmail,
  TA_EMAIL,
} from './api.js';

const SEND_WITHIN_MS = 9_000;
const GIVE_UP_AFTER_MS = 15 * 60_000;
const POLL_MS = 2_000;
const CHECK_WITHIN_MS = 2 * 60_000;
// Any other status, also one that this list does not know, means that the judge is not done yet
// (docs/contract/post-lab-submissions.md §3).
const JUDGED = new Set([
  'accepted',
  'wrong_answer',
  'compile_error',
  'time_limit',
  'memory_limit',
  'runtime_error',
]);
// These verdicts come from the review worker, without a call to the model.
const WITHOUT_MODEL = new Set(['model_off', 'cost_limit']);

const LAB = {
  title: `Load test ${new Date().toISOString()}`,
  statement: 'Read n, then n integers. Print their sum.',
  timeLimitMs: 1000,
  memoryLimitMb: 256,
  constraints: [
    { code: 'C1', text: 'Do not use `std::accumulate`.', deduction: 2 },
    { code: 'C2', text: 'Read the numbers in a function of its own, not in main.', deduction: 3 },
  ],
  tests: [
    { input: '3\n1 2 3\n', expectedOutput: '6\n' },
    { input: '1\n-5\n', expectedOutput: '-5\n' },
    { input: '5\n1000000 2 3 4 5\n', expectedOutput: '1000014\n' },
  ],
};

/** Accepted. A hard rule decides C1, which it breaks, and the model decides C2. */
const program = (n) => `#include <iostream>
#include <numeric>
#include <vector>

std::vector<long long> readNumbers${n}() {
  int n;
  std::cin >> n;
  std::vector<long long> numbers(n);
  for (auto& number : numbers) std::cin >> number;
  return numbers;
}

int main() {
  const auto numbers = readNumbers${n}();
  std::cout << std::accumulate(numbers.begin(), numbers.end(), 0LL) << "\\n";
}
`;

const answers = new Map();
const count = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);

/** Waits as long as the server asks for, or longer each time. Students do not all come back at once. */
function pause(response, attempt, deadline) {
  // A date is allowed there too. It gives NaN, and our own time.
  const asked = Number(response?.headers.get('retry-after'));
  const ms =
    (asked > 0 ? asked * 1000 : Math.min(500 * 2 ** attempt, 10_000)) * (1 + Math.random() / 4);
  return sleep(Math.max(0, Math.min(ms, deadline - performance.now())));
}

/**
 * Asks until there is an answer that asking again cannot change, and counts every answer in `tally`.
 * `null` when the time is over.
 */
async function persist(tally, deadline, method, path, options) {
  for (let attempt = 0; performance.now() < deadline; attempt++) {
    let response = null;
    try {
      response = await request(method, path, options);
    } catch {
      // Counted below.
    }
    count(tally, response ? String(response.status) : 'no answer');
    if (response && response.status < 500 && response.status !== 429) return response;
    await pause(response, attempt, deadline);
  }
  return null;
}

/** Always the same request with the same key, so a second one must not make a second submission. */
const send = (tally, deadline, student, labId) =>
  persist(tally, deadline, 'POST', `/v1/labs/${labId}/submissions`, {
    token: student.token,
    headers: { 'idempotency-key': student.key },
    body: { language: 'cpp', code: student.code },
  });

async function submit(student, labId, deadline) {
  student.sentAt = performance.now();
  const response = await send(answers, deadline, student, labId);
  if (response?.status !== 201) return;
  student.acceptedAt = performance.now();
  student.id = response.json.id;
}

const readErrors = new Map();
/** Reads until `done` accepts the answer. A failed read is counted and tried again. */
async function readUntil(path, token, deadline, done) {
  while (performance.now() < deadline) {
    try {
      const { status, json } = await request('GET', path, { token });
      if (status !== 200) count(readErrors, String(status));
      else if (done(json)) return json;
    } catch {
      count(readErrors, 'no answer');
    }
    await sleep(POLL_MS);
  }
  return null;
}

async function follow(student, taToken, deadline) {
  const result = await readUntil(
    `/v1/submissions/${student.id}`,
    student.token,
    deadline,
    ({ status }) => JUDGED.has(status),
  );
  if (!result) return;
  student.judgedAt = performance.now();
  student.status = result.status;
  if (result.status !== 'accepted') {
    student.finalAt = student.judgedAt;
    return;
  }
  const review = await readUntil(
    `/v1/submissions/${student.id}/review`,
    taToken,
    deadline,
    ({ verdicts }) => verdicts.length === LAB.constraints.length,
  );
  if (!review) return;
  student.finalAt = performance.now();
  student.reachedModel = review.verdicts.some(
    ({ source, unsureReason }) => source === 'model' && !WITHOUT_MODEL.has(unsureReason),
  );
  student.unsure = review.verdicts.some(({ verdict }) => verdict === 'unsure');
}

const checkErrors = new Map();
/**
 * Every student sends the same request again. Then the TA reads every submission of the lab, one id after
 * the other: the lists of the API show only the latest one of a student, and a duplicate can be older.
 */
async function duplicates(students, labId, taToken) {
  if (students.length === 0) throw new Error('no submission was accepted');
  const deadline = performance.now() + CHECK_WITHIN_MS;
  const tally = new Map();
  try {
    const same = await inParallel(students, 8, async (student) => {
      const response = await send(tally, deadline, student, labId);
      const replayed = response?.headers.get('idempotent-replayed') === 'true';
      return response?.status === 201 && replayed && response.json.id === student.id;
    });

    // Ids are given out in order. The margin is for a duplicate just before the first or after the last.
    const ids = students.map(({ id }) => id);
    const first = Math.max(1, Math.min(...ids) - STUDENTS);
    const range = Array.from(
      { length: Math.max(...ids) + STUDENTS - first + 1 },
      (_, i) => first + i,
    );
    const owners = await inParallel(range, 8, async (id) => {
      const path = `/v1/submissions/${id}/review`;
      const response = await persist(tally, deadline, 'GET', path, { token: taToken });
      // 404: no such submission, or one of another class.
      if (response?.status !== 200 && response?.status !== 404) {
        throw new Error(`submission ${id} could not be read (${response?.status ?? 'no answer'})`);
      }
      return response.json?.labId === labId ? response.json.student.email : null;
    });
    const found = owners.filter((email) => email !== null);
    return {
      failed: null,
      found: found.length,
      students: new Set(found).size,
      same: same.filter(Boolean).length,
    };
  } finally {
    for (const [answer, n] of tally) {
      if (!['200', '201', '404'].includes(answer)) checkErrors.set(answer, n);
    }
  }
}

/** Totals of the whole server, from the dashboard. `null` without a password or an answer. */
async function serverTotals() {
  const password = process.env.GRAFANA_PASSWORD;
  if (!password) return null;
  const query = (refId, expr) => ({
    refId,
    datasource: { uid: 'prometheus' },
    expr: `${expr} or vector(0)`,
    instant: true,
  });
  try {
    const { status, json } = await request('POST', '/grafana/api/ds/query', {
      headers: { authorization: `Basic ${Buffer.from(`viewer:${password}`).toString('base64')}` },
      body: {
        from: 'now-5m',
        to: 'now',
        queries: [
          query('usd', 'sum(leetkob_model_cost_USD_total)'),
          query('calls', 'sum(leetkob_model_call_duration_seconds_count)'),
          query('judged', 'sum(leetkob_submission_time_to_result_seconds_count)'),
        ],
      },
    });
    if (status !== 200) return null;
    const value = (refId) => json.results[refId].frames[0].data.values[1][0];
    return { usd: value('usd'), calls: value('calls'), judged: value('judged') };
  } catch {
    return null;
  }
}

const seconds = (ms) => (ms / 1000).toFixed(1);
/** Nearest rank: the smallest value that is not below `p` percent of them. */
function percentile(values, p) {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted.length === 0
    ? 'none'
    : `${seconds(sorted[Math.ceil((p / 100) * sorted.length) - 1])} s`;
}
const line = (name, value) => console.log(`${name.padEnd(42)} ${value}`);

const password = setting('LOADTEST_PASSWORD');
const taToken = await login(TA_EMAIL, password);
const { items: classes } = await must('GET', '/v1/classes', { token: taToken }, 200);
const loadTestClass = classes.find(({ code }) => code === CLASS_CODE);
if (!loadTestClass)
  throw new Error(`${TA_EMAIL} is not in the class ${CLASS_CODE}. Run setup first?`);
const lab = await must(
  'POST',
  `/v1/classes/${loadTestClass.id}/labs`,
  {
    token: taToken,
    body: { ...LAB, deadline: new Date(Date.now() + 2 * 3_600_000).toISOString() },
  },
  201,
);
const version = await request('GET', '/v1/version').then(
  ({ json }) => json?.commit ?? 'unknown',
  () => 'unknown',
);
const students = await inParallel(
  Array.from({ length: STUDENTS }, (_, i) => studentEmail(i + 1)),
  8,
  async (email, i) => ({
    email,
    token: await login(email, password),
    key: randomUUID(),
    code: program(i + 1),
  }),
);
const before = await serverTotals();

console.log(`Load test of ${BASE_URL}`);
line('commit', version);
line('started', new Date().toISOString());
line('lab', lab.id);
console.log(`${STUDENTS} students are logged in. Sending ...`);

const start = performance.now();
const deadline = start + GIVE_UP_AFTER_MS;
let reported = 0;
const progress = setInterval(() => {
  const done = students.filter((student) => student.finalAt).length;
  if (done === reported) return;
  reported = done;
  console.log(
    `  ${seconds(performance.now() - start).padStart(6)} s  ${done}/${STUDENTS} finished`,
  );
}, 10_000);
await Promise.all(
  students.map(async (student, i) => {
    await sleep((i * SEND_WITHIN_MS) / STUDENTS);
    await submit(student, lab.id, deadline);
    if (student.id !== undefined) await follow(student, taToken, deadline);
  }),
);
clearInterval(progress);

const accepted = students.filter((student) => student.id !== undefined);
const judged = accepted.filter((student) => student.judgedAt);
const final = accepted.filter((student) => student.finalAt);
const statuses = new Map();
for (const { status } of judged) count(statuses, status);
const list = (map) => [...map].map(([key, n]) => `${key}: ${n}`).join(', ') || 'none';
const errors = new Map([...answers].filter(([status]) => status !== '201'));
const last = Math.max(...final.map((student) => student.finalAt)) - start;
// The report below is printed whatever happens here.
const check = await duplicates(accepted, lab.id, taToken).catch((error) => ({
  failed: error.message,
  found: 0,
  students: 0,
  same: 0,
}));
// The server sends its numbers every 15 seconds.
if (before) await sleep(20_000);
const after = before && (await serverTotals());

console.log('\nResult');
line('sent within', `${seconds(Math.max(...students.map((s) => s.sentAt)) - start)} s`);
line('accepted by the API', `${accepted.length} of ${STUDENTS}`);
line('with a final result', `${final.length} of ${STUDENTS}`);
line('judge results', list(statuses));
line('errors while submitting', list(errors));
line('errors while reading results', list(readErrors));
line('errors while looking for duplicates', list(checkErrors));
line(
  'duplicate submissions',
  check.failed
    ? `not checked: ${check.failed}`
    : `${check.found - check.students} (${check.found} submissions of ${check.students} students in the lab)`,
);
line(
  'sent again, the same submission back',
  check.failed ? 'not checked' : `${check.same} of ${accepted.length}`,
);
const judgeTimes = judged.map((student) => student.judgedAt - student.sentAt);
const finalTimes = final.map((student) => student.finalAt - student.sentAt);
line(
  'submission to judge result, p50 / p95',
  `${percentile(judgeTimes, 50)} / ${percentile(judgeTimes, 95)} (n = ${judgeTimes.length})`,
);
line(
  'submission to last verdict, p50 / p95',
  `${percentile(finalTimes, 50)} / ${percentile(finalTimes, 95)} (n = ${finalTimes.length})`,
);
line('judged within 60 s', `${judgeTimes.filter((ms) => ms <= 60_000).length} of ${STUDENTS}`);
line('queue empty after', final.length === STUDENTS ? `${seconds(last)} s` : 'not empty');
line('submissions that reached the model', final.filter((student) => student.reachedModel).length);
line('submissions with an unsure verdict', final.filter((student) => student.unsure).length);
const totals = before && after;
line('model calls', totals ? after.calls - before.calls : 'not measured');
line('model cost', totals ? `$${(after.usd - before.usd).toFixed(4)}` : 'not measured');
line('submissions judged by the server', totals ? after.judged - before.judged : 'not measured');

const passed =
  final.length === STUDENTS &&
  check.found === STUDENTS &&
  check.students === STUDENTS &&
  check.same === STUDENTS &&
  ![...errors.keys(), ...readErrors.keys(), ...checkErrors.keys()].some((status) =>
    status.startsWith('5'),
  );
console.log(passed ? '\nPASSED' : '\nFAILED');
process.exitCode = passed ? 0 : 1;
