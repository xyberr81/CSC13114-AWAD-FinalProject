// Bootstraps local Postgres (start, migrate, create-admin, dev seed), then starts @leetkob/api and @leetkob/web.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const skipBootstrap = process.argv.includes('--skip-bootstrap');
// create-admin needs both values; without them, skip it instead of failing a fresh clone.
const hasAdminCredentials = Boolean(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD);

const bootstrapSteps = [
  { name: 'db', cmd: 'docker', args: ['compose', 'up', '-d', '--wait'] },
  { name: 'migrate', cmd: 'npm', args: ['run', 'db:migrate'] },
  hasAdminCredentials && { name: 'admin', cmd: 'npm', args: ['run', 'create-admin'] },
  { name: 'seed', cmd: 'npm', args: ['run', 'seed:dev'] },
].filter(Boolean);

const services = [
  { name: 'api', args: ['run', 'dev', '-w', '@leetkob/api'] },
  { name: 'web', args: ['run', 'dev', '-w', '@leetkob/web'] },
];

function pipePrefixed(stream, prefix, target) {
  createInterface({ input: stream }).on('line', (line) => {
    target.write(`${prefix}${line}\n`);
  });
}

function runStep({ name, cmd, args }) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    });
    const prefix = `[bootstrap:${name}] `;
    pipePrefixed(child.stdout, prefix, process.stdout);
    pipePrefixed(child.stderr, prefix, process.stderr);
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`bootstrap step "${name}" failed with exit code ${code ?? 1}`));
      }
    });
  });
}

if (!skipBootstrap) {
  if (!hasAdminCredentials) {
    process.stdout.write(
      '[bootstrap:admin] skipped: ADMIN_EMAIL and ADMIN_PASSWORD are not both set in .env\n',
    );
  }
  try {
    for (const step of bootstrapSteps) {
      await runStep(step);
    }
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
}

const children = [];
let shuttingDown = false;

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM');
  }
  process.exitCode = code;
}

for (const svc of services) {
  const child = spawn('npm', svc.args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: process.env,
  });
  children.push(child);

  const prefix = `[${svc.name}] `;
  pipePrefixed(child.stdout, prefix, process.stdout);
  pipePrefixed(child.stderr, prefix, process.stderr);

  child.on('exit', (code) => {
    if (!shuttingDown) shutdown(code ?? 0);
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
