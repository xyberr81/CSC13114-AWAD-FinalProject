# Load test against the deployment, 2026-12-23

80 students of the class `LOADTEST` submit a correct solution to one new lab within 10 seconds, against
<https://leetkob-awad.centralindia.cloudapp.azure.com>, with the sandbox on and the real model
(`claude-haiku-5-5`), from a development machine. Runs 1 and 2 used Node 24 on the files of `load/`
(`node --env-file=<file> load/load.js`); run 3 used the Docker image, built and run as `README.md` says.

|                                       | Run 1              | Run 2               | Run 3               |
| ------------------------------------- | ------------------ | ------------------- | ------------------- |
| Started (+07)                         | 11:28:15           | 12:15:42            | 13:03:17            |
| Commit on the server                  | `9563d40`          | `7b06ba1`, with #75 | `d434cb2`, with #75 |
| Judge jobs at a time                  | 2                  | 4                   | 4                   |
| Run with                              | Node               | Node                | the Docker image    |
| Lab                                   | 89                 | 91                  | 92                  |
| Accepted by the API, final result     | 80 of 80, 80 of 80 | 80 of 80, 80 of 80  | 80 of 80, 80 of 80  |
| Duplicate submissions                 | 0                  | 0                   | 0                   |
| 5xx                                   | 0                  | 0                   | 0                   |
| Submission to judge result, p50 / p95 | 125.4 s / 226.2 s  | 94.4 s / 174.7 s    | 101.7 s / 186.3 s   |
| Judged within 60 s                    | 18 of 80           | 23 of 80            | 20 of 80            |
| Queue empty after                     | 248.7 s            | 191.4 s             | 203.0 s             |
| Model calls, cost                     | 80, $0.0121        | 80, $0.0121         | 80, $0.0121         |
| Result                                | `PASSED`           | `PASSED`            | `PASSED`            |

The whole output: [run 1](runs/2026-12-23/run1.txt), [run 2](runs/2026-12-23/run2.txt),
[run 3](runs/2026-12-23/run3-image.txt).

## What was slow first: the judge

The judge queue, and nothing after it. In run 1, 76 judge jobs waited while 2 ran, and the queue went
down at a steady rate for 4 minutes. The review queue never held more than 2, and a model call took
about 1.5 s.

![Jobs in the queue, run 1](runs/2026-12-23/queue-run1.jpg)

The traces of the 80 judge jobs of run 1 say where the time went:

| Span       | p50   | p95   |
| ---------- | ----- | ----- |
| `judge`    | 6.0 s | 6.7 s |
| `compile`  | 2.1 s | 2.6 s |
| `run test` | 1.3 s | 1.6 s |

Each job compiles once and runs its 3 tests one after the other, each test in a container of its own.
A test program runs for a few milliseconds, so most of the 1.3 s is Docker creating and removing the
container.

## What we changed

[#75](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/pull/75), commit
[`30f7ad5`](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/commit/30f7ad5b734db995d118b6ef537b89e785c89bc6):
the judge worker takes 4 jobs at a time instead of 2. The review worker stays at 2.

Run 2 emptied the queue 57 s sooner, and p95 went down by 52 s.

![Jobs in the queue, run 2](runs/2026-12-23/queue-run2.jpg)

## What is slow now: the disk

4 jobs at a time did not make the judge twice as fast. Each job got slower instead: in run 2 `judge`
took 9.2 s at p50 (`compile` 2.9 s, `run test` 2.1 s), so the judge finished about 0.43 jobs a second
against 0.33 in run 1.

`vmstat` on the server during run 2, over the samples where the CPU was busy: 38% user, 22% system,
34% waiting for the disk, 2.7 processes blocked on it, about 5 MB/s written. The server is a 2 vCPU
Azure machine with one 32 GB virtual disk (`ROTA=1`). We think most of the writes are Docker creating and
removing containers, 4 for each submission, but we did not measure the writes per process. Run 3
showed the same: 34% user, 21% system, 39% waiting for the disk.

A trial with 4 judge jobs set by hand at 11:39, before #75, emptied the queue after 231.2 s
([output](runs/2026-12-23/trial-4-jobs.txt)). Run 2 took 191.4 s and run 3 203.0 s with the same
setting, so runs of one setting differ by up to 40 s on this server. The trial's line `submissions judged by the server` is 0
because the judge worker restarted just before it, and the test subtracts two counters of different
processes.

Next: one container for all the tests of a submission, so that a submission costs 2 containers instead
of 4. Not done for `pa5`: it changes how the sandbox measures each test.

## The alerts

Both alerts fired in runs 1 and 2, and went back to Normal on their own. Times from the alert history of
Grafana, in +07:

| Alert                                 | Run 1: Alerting | Run 1: Normal | Run 2: Alerting | Run 2: Normal |
| ------------------------------------- | --------------- | ------------- | --------------- | ------------- |
| SLO missed                            | 11:29:40        | 12:13:10      | 12:17:10        | later         |
| A job is not finished after 2 minutes | 11:30:40        | 11:32:40      | 12:18:10        | 12:19:10      |

The SLO counts the last 30 minutes, so it stays Alerting long after a run.

![From submission to judge result, run 1](runs/2026-12-23/wait-run1.jpg)

![From submission to judge result, run 2](runs/2026-12-23/wait-run2.jpg)

These panels read higher than the script's p50 and p95. The panel is `histogram_quantile` over
`rate(...[$__rate_interval])`, so at each point it counts only the jobs that finished in the last
interval, and it places the quantile by linear interpolation inside a bucket. The buckets of
`leetkob.submission.time_to_result` near the end of a run are 120–180 s and 180–300 s
(`apps/api/src/metrics.ts`), so a p95 inside the wide 180–300 s bucket can read up to 300 s. The script's
numbers come from each submission's own time and are the ones in the table above.

## Notes

- `errors while reading results: no answer: 11` in run 1: 11 of about 5,000 reads got no answer at the
  machine that ran the test. The server shows no 5xx for that time, Caddy logged no error, and the
  API's p95 answer time stayed under 500 ms. The test does not record why a read failed, so the cause
  is not known. Run 2 had none.
- The `4xx` at the end of both runs on the dashboard are `404` of
  `GET /v1/submissions/:id/review`: the duplicate check reads the ids around the lab's own, and those of
  another class answer `404`.
- `model cost` is read from the dashboard and counts the whole server. Nothing else used it during the
  runs.
