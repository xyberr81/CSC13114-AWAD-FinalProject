// Starts @leetkob/api and @leetkob/web together and forwards Ctrl+C to both.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const services = [
  { name: 'api', args: ['run', 'dev', '-w', '@leetkob/api'] },
  { name: 'web', args: ['run', 'dev', '-w', '@leetkob/web'] },
];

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
  createInterface({ input: child.stdout }).on('line', (line) => {
    process.stdout.write(`${prefix}${line}\n`);
  });
  createInterface({ input: child.stderr }).on('line', (line) => {
    process.stderr.write(`${prefix}${line}\n`);
  });

  child.on('exit', (code) => {
    if (!shuttingDown) shutdown(code ?? 0);
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
