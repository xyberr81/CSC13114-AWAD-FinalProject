import type { JobWithMetadata } from 'pg-boss';
import type { Logger } from '../log.js';
import type { JobName, Queue, SubmissionJob } from '../queue/queue.js';
import { annotate, pastSpan, SUBMISSION_ID } from '../trace.js';
import { handleJudge, type JudgeDeps } from './judge-job.js';
import { handleReview, type ReviewDeps } from './review-job.js';

export interface WorkerDeps extends JudgeDeps, ReviewDeps {
  queue: Queue;
  jobs: JobName[];
  /** Jobs of each kind at the same time; a judge job runs one container at a time. */
  concurrency?: number;
  pollingSeconds?: number;
  log?: Logger;
}

export interface Worker {
  /** Waits for the jobs that are running. */
  stop: () => Promise<void>;
}

export async function startWorker(deps: WorkerDeps): Promise<Worker> {
  const { queue, jobs, concurrency = 1, pollingSeconds = 1, log } = deps;
  const handlers: Record<JobName, (submissionId: number) => Promise<void>> = {
    judge: (id) => handleJudge(deps, id),
    review: (id) => handleReview(deps, id),
  };

  for (const name of jobs) {
    await queue.boss.work(
      name,
      {
        batchSize: 1,
        localConcurrency: concurrency,
        pollingIntervalSeconds: pollingSeconds,
        includeMetadata: true,
      },
      async (batch: JobWithMetadata<SubmissionJob>[]) => {
        for (const { data, createdOn, startAfter, startedOn } of batch) {
          annotate({ [SUBMISSION_ID]: data.submissionId });
          // A retry is put off on purpose; its wait starts when that time is over.
          pastSpan('wait in queue', createdOn > startAfter ? createdOn : startAfter, startedOn);
          try {
            await handlers[name](data.submissionId);
          } catch (error) {
            // pg-boss delivers the job again.
            log?.error(
              { job: name, submissionId: data.submissionId, err: error },
              'job failed, will be retried',
            );
            throw error;
          }
        }
      },
    );
  }

  return {
    stop: async () => {
      for (const name of jobs) await queue.boss.offWork(name, { wait: true });
    },
  };
}
