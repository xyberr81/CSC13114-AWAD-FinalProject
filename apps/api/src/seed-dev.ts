// Idempotent local-dev seed: ensures a TA account, a student account, and a starter class exist.
// Never runs in production, and only against a local database unless ALLOW_DEV_SEED=1
// (seed-dev-guard.ts). Existing rows are left untouched.
import { eq } from 'drizzle-orm';
import { createDb, type Db } from './db/client.js';
import { classes, classMembers, users } from './db/schema.js';
import { hashPassword } from './password.js';
import { devSeedDatabaseUrl } from './seed-dev-guard.js';

const DEV_TA_EMAIL = 'ta@leetkob.local';
const DEV_STUDENT_EMAIL = 'student@leetkob.local';
const DEV_PASSWORD = 'dev-pass-1234';
const DEV_CLASS_CODE = 'CSC13114';
const DEV_CLASS_NAME = 'Advanced Web Application Development';

async function ensureUser(
  db: Db,
  email: string,
  password: string,
  role: 'ta' | 'student',
): Promise<number> {
  const [created] = await db
    .insert(users)
    .values({ email, passwordHash: await hashPassword(password), role })
    .onConflictDoNothing()
    .returning({ id: users.id });
  if (created) {
    console.log(`Created dev ${role} ${email} (id ${created.id}).`);
    return created.id;
  }

  const [existing] = await db
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(eq(users.email, email));
  if (!existing) {
    throw new Error(`Could not find or create dev ${role} ${email}.`);
  }
  if (existing.role !== role) {
    throw new Error(
      `An account ${email} exists and its role is ${existing.role}, not ${role}. Nothing was changed.`,
    );
  }
  console.log(`Dev ${role} ${email} exists already (id ${existing.id}).`);
  return existing.id;
}

async function ensureClass(db: Db, code: string, name: string): Promise<number> {
  const [created] = await db
    .insert(classes)
    .values({ code, name })
    .onConflictDoNothing()
    .returning({ id: classes.id });
  if (created) {
    console.log(`Created dev class ${code} (id ${created.id}).`);
    return created.id;
  }

  const [existing] = await db
    .select({ id: classes.id })
    .from(classes)
    .where(eq(classes.code, code));
  if (!existing) {
    throw new Error(`Could not find or create dev class ${code}.`);
  }
  console.log(`Dev class ${code} exists already (id ${existing.id}).`);
  return existing.id;
}

async function main(): Promise<void> {
  const databaseUrl = devSeedDatabaseUrl(process.env);

  const { db, pool } = createDb(databaseUrl);
  try {
    const taId = await ensureUser(db, DEV_TA_EMAIL, DEV_PASSWORD, 'ta');
    const studentId = await ensureUser(db, DEV_STUDENT_EMAIL, DEV_PASSWORD, 'student');
    const classId = await ensureClass(db, DEV_CLASS_CODE, DEV_CLASS_NAME);
    await db
      .insert(classMembers)
      .values([
        { classId, userId: taId, role: 'ta' },
        { classId, userId: studentId, role: 'student' },
      ])
      .onConflictDoNothing();
    console.log(`Dev accounts ready: ${DEV_TA_EMAIL} (TA), ${DEV_STUDENT_EMAIL} (student).`);
  } finally {
    await pool.end();
  }
}

try {
  await main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
