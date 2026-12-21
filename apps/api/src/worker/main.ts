// `npm run worker`: a process of its own that judges and reviews what the API puts on the queue.
import { createDb } from '../db/client.js';
import { createLogger } from '../log.js';
import { measureLabCost } from '../metrics.js';
import { createQueue } from '../queue/queue.js';
import { review } from '../review/review.js';
import { removeLeftoverContainers } from '../sandbox/docker.js';
import { judge } from '../sandbox/judge.js';
import { startTelemetry } from '../telemetry.js';
import { loadWorkerConfig } from './config.js';
import { workerModel } from './model.js';
import { mostExpensiveLabs } from './review-job.js';
import { startWorker } from './worker.js';

const config = loadWorkerConfig();
const [job, ...others] = config.jobs;
const service = job && others.length === 0 ? (`${job}-worker` as const) : 'worker';
const log = createLogger(service, config.logLevel);
const telemetry = startTelemetry(service);
const model = workerModel(config);
const { db, pool } = createDb(config.databaseUrl);
const queue = createQueue(config.databaseUrl, {
  supervise: true,
  onError: (err) => log.error({ err }, 'queue error'),
});

if (config.jobs.includes('judge')) {
  const removed = await removeLeftoverContainers();
  if (removed > 0) log.info({ removed }, 'removed containers of an earlier worker');
}
if (config.jobs.includes('review')) {
  measureLabCost(() => mostExpensiveLabs(db), config.labCostCapUsd);
}
await queue.start();
const worker = await startWorker({
  db,
  queue,
  judge,
  review,
  model,
  modelOff: config.modelOff,
  labCostCapUsd: config.labCostCapUsd,
  jobs: config.jobs,
  concurrency: config.concurrency,
  log,
});
log.info(
  { jobs: config.jobs, concurrency: config.concurrency, model: model.name },
  'worker started',
);

let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  log.info('worker stopping');
  await worker.stop();
  // Before the database is closed: the last numbers are read from it.
  await telemetry.stop();
  await queue.stop();
  await pool.end();
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => void stop());
