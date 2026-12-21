// Makes the accounts of the load test and their class, once per server. Safe to run again.
import {
  CLASS_CODE,
  inParallel,
  login,
  must,
  setting,
  STUDENTS,
  studentEmail,
  TA_EMAIL,
} from './api.js';

const password = setting('LOADTEST_PASSWORD');
const admin = await login(setting('ADMIN_EMAIL'), setting('ADMIN_PASSWORD'));

// 409: the account exists.
const account = (email, role) =>
  must('POST', '/v1/users', { token: admin, body: { email, password, role } }, 201, 409);
await account(TA_EMAIL, 'ta');
const emails = Array.from({ length: STUDENTS }, (_, i) => studentEmail(i + 1));
await inParallel(emails, 4, (email) => account(email, 'student'));

const body = { code: CLASS_CODE, name: 'Load test' };
await must('POST', '/v1/classes', { token: admin, body }, 201, 409);
const { items } = await must('GET', '/v1/classes', { token: admin }, 200);
const members = `/v1/classes/${items.find((item) => item.code === CLASS_CODE).id}/members`;
await must('POST', members, { token: admin, body: { email: TA_EMAIL, role: 'ta' } }, 200);

const ta = await login(TA_EMAIL, password);
await inParallel(emails, 4, (email) =>
  must('POST', members, { token: ta, body: { email, role: 'student' } }, 200),
);
// An account that was there before may have another password.
await inParallel(emails, 8, (email) => login(email, password));
console.log(`Ready: class ${CLASS_CODE}, ${TA_EMAIL} and ${STUDENTS} students.`);
