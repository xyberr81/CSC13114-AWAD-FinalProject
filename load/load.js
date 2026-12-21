// The load test: 80 students submit to one lab within 10 seconds, and every submission is followed to
// its last verdict. It talks to the public API only, so it runs from anywhere.
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  BASE_URL,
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
const NOT_FINAL = new Set(['queued', 'judging']);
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

/**
 * Accepted, and it breaks C1 on purpose. A violation puts the submission in the review queue of the TA,
 * which is where the API shows the submission of every student.
 */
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

/** Sends until there is a 201 or a refusal that a retry cannot change, always with the same key. */
async function submit(student, labId) {
  const options = {
    token: student.token,
    headers: { 'idempotency-key': student.key },
    body: { language: 'cpp', code: student.code },
  };
  student.sentAt = performance.now();
  for (let attempt = 0; performance.now() - student.sentAt < GIVE_UP_AFTER_MS; attempt++) {
    let response;
    try {
      response = await request('POST', `/v1/labs/${labId}/submissions`, options);
    } catch {
      count(answers, 'no answer');
    }
    if (response) {
      count(answers, String(response.status));
      if (response.status === 201) {
        student.acceptedAt = performance.now();
        student.id = response.json.id;
        return;
      }
      if (response.status < 500 && response.status !== 429) return;
    }
    const asked = Number(response?.headers.get('retry-after'));
    await sleep(asked > 0 ? asked * 1000 : Math.min(500 * 2 ** attempt, 10_000));
  }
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
    ({ status }) => !NOT_FINAL.has(status),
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

/** The API shows one submission per student, the latest. Sending again must not make a newer one. */
async function duplicates(students, labId, taToken) {
  const resent = await inParallel(students, 8, async (student) => {
    const { status, headers, json } = await request('POST', `/v1/labs/${labId}/submissions`, {
      token: student.token,
      headers: { 'idempotency-key': student.key },
      body: { language: 'cpp', code: student.code },
    });
    return (
      status === 201 && headers.get('idempotent-replayed') === 'true' && json.id === student.id
    );
  });
  const shown = new Map();
  for (let page = 1; ; page++) {
    const path = `/v1/labs/${labId}/review-queue?pageSize=100&page=${page}`;
    const { items, total, pageSize } = await must('GET', path, { token: taToken }, 200);
    for (const item of items) shown.set(item.student.email, item.submissionId);
    if (page * pageSize >= total) break;
  }
  const doubled = students.filter(
    (student, i) =>
      !resent[i] || (shown.has(student.email) && shown.get(student.email) !== student.id),
  );
  return { doubled: doubled.length, shown: students.filter((s) => shown.has(s.email)).length };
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
const lab = await must(
  'POST',
  `/v1/classes/${classes[0].id}/labs`,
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
    await submit(student, lab.id);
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
const { doubled, shown } = await duplicates(accepted, lab.id, taToken);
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
line('duplicate submissions', `${doubled} (${shown} students seen in the review queue)`);
const judgeTimes = judged.map((student) => student.judgedAt - student.sentAt);
const finalTimes = final.map((student) => student.finalAt - student.sentAt);
line(
  'submission to judge result, p50 / p95',
  `${percentile(judgeTimes, 50)} / ${percentile(judgeTimes, 95)}`,
);
line(
  'submission to last verdict, p50 / p95',
  `${percentile(finalTimes, 50)} / ${percentile(finalTimes, 95)}`,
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
  doubled === 0 &&
  shown === STUDENTS &&
  ![...errors.keys(), ...readErrors.keys()].some((status) => status.startsWith('5'));
console.log(passed ? '\nPASSED' : '\nFAILED');
process.exitCode = passed ? 0 : 1;
