# 2026-11-24: the server judged no submission

A real incident on the public server. Nothing was injected. All times are +07:00.

## 1. Summary

In the first minutes after the first deployment, the judge worker failed on every submission. The Docker
client printed a warning before the first line of the sandbox, and our code took that for a container that
did not start. The first failure was at 20:15:29, and a worker with the fix was running at 20:34:16.

## 2. Impact

- Affected: 6 submissions of one temporary test account. We sent them ourselves, to try the attack programs
  through the new deployment. No student or TA had an account on the server yet.
- From the first failure to the fixed worker it took 18 minutes and 47 seconds. The worker had been broken
  since it started, 20 minutes and 45 seconds before the fix. The 6 submissions were tried 63 times and
  stayed in `judging`. The API went on accepting new ones.
- No mark was wrong at any point. A sandbox that fails is not a verdict: the job is retried, and nothing is
  stored.
- The 6 submissions never got a result. They were deleted with the other test data at 20:24:58, before the
  fix.

## 3. Timeline

The log lines are in the appendix. "Journal" is the systemd journal of the server.
The times marked "Output of the script" come from our laptop. For the start of the same script the laptop is
about 2 seconds earlier than the journal.

| Time     | What happened                                                                            | Evidence                                                                                                             |
| -------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 18:16:40 | The sandbox is committed. It expects its start mark as the first bytes of stderr.        | [`168c19b`](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/commit/168c19b)                                   |
| 20:01:26 | The sandbox tests pass in CI.                                                            | [CI run 45398920072](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/actions/runs/45398920072), job `sandbox` |
| 20:10:28 | The first deployment starts.                                                             | Journal, line 1                                                                                                      |
| 20:13:31 | The judge worker starts.                                                                 | Journal, line 2                                                                                                      |
| 20:15:26 | We start a script that sends the attack programs one after another.                      | Journal, line 3                                                                                                      |
| 20:15:29 | First sign: the first job fails, `The sandbox did not start`.                            | Journal, line 4                                                                                                      |
| 20:22:58 | The sixth and last submission fails for the first time.                                  | Journal, line 5                                                                                                      |
| 20:24:26 | Detected: the script is cut off by its time limit and shows `TIMEOUT` for five programs. | Output of the script                                                                                                 |
| 20:24:36 | We read the journal of the worker. The message has the warning and the start mark.       | Journal, line 6                                                                                                      |
| 20:24:55 | The last of the 63 failures.                                                             | Journal, line 7                                                                                                      |
| 20:24:58 | The test data is deleted, the 6 submissions included. No job is left to fail.            | Journal, line 8                                                                                                      |
| 20:33:27 | The fix and its test are committed.                                                      | [`df456b8`](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/commit/df456b8)                                   |
| 20:33:40 | The deployment of the fix starts.                                                        | Journal, line 9                                                                                                      |
| 20:34:16 | Resolved: the judge worker with the fix is running.                                      | Journal, line 10                                                                                                     |
| 20:34:22 | The same script runs again. All its checks pass by 20:35:52.                             | Journal, line 11, and output of the script                                                                           |
| 20:35:29 | The sandbox tests of the fix pass in CI.                                                 | [CI run 45404675093](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/actions/runs/45404675093), job `sandbox` |

## 4. Detection

We found it by hand, 8 minutes and 57 seconds after the first failure, and only because we were testing the
deployment. Nothing on the server watched the queue, and `GET /v1/health` does not look at the
workers. The script was slow to tell us too: it waited 90 seconds for each program, and we saw its output only
at the end.

Would our alerts catch it today? We ran the incident again on 2026-12-21, on a development machine: the old
check of the start mark, a Docker client that prints a warning, 4 submissions, and the dashboard and alerts of
[#60](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/pull/60). The steps are in the appendix.

- `A job is not finished after 2 minutes` fired 149 seconds after the first submission. Its text says to look
  for "job failed" in the log of the worker, which is where the cause was. If somebody had been
  watching the dashboard that evening, they would have known about 6 minutes earlier than we did.
- `SLO missed: less than 95% judged within 60 s` stayed silent while nothing was judged. It counts only
  submissions that have a result. It fired after the fixed worker had judged them, late. The SLO alert alone
  would have missed this incident.
- The 4 submissions were judged about a minute after the fixed worker started, without being sent again.

The alerts are not on the server yet, see the follow-up. They show on the dashboard and send no message.
While nobody looks at it, they change nothing.

## 5. Root cause

1. The judge worker runs as the user `leetkob-judge`, in a systemd service with `ProtectHome=true`
   (`deploy/leetkob-judge.service`). The service cannot read anything under `/home`.
2. The Docker client looks for its settings in `/home/leetkob-judge/.docker/config.json`. It gets
   `permission denied`, prints a warning on stderr and goes on. The container starts and runs.
3. `docker start --attach` writes the stderr of the container to the same stream. The worker therefore got
   the warning first, and the start mark `leetkob-start` on the next line.
4. The worker looked for the mark with `stderr.startsWith(START_MARK)`. It never matched. When the container
   ended, the worker reported that it had never started.
5. That error counts as a fault of the machine, not of the submission, so the job is retried, up to 50 times
   and at most a minute apart. Every attempt met the same warning.

The error message shows steps 2 to 4 at once. The mark it says is missing is its last word:

```text
The sandbox did not start: WARNING: Error loading config file: open
/home/leetkob-judge/.docker/config.json: permission denied\nleetkob-start
```

Why no test caught it: in CI and on our machines the Docker client can read its settings, so it prints no
warning. `ProtectHome` exists only on the server, and the tests did not run the worker as the service does.

## 6. Fix

[`df456b8`](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/commit/df456b8), merged in
[#9](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/pull/9): the worker looks for the mark as a line
of its own, anywhere in stderr. We did not remove the warning or loosen `ProtectHome`: the client may print
other warnings, and the service has no need for `/home`.

How we checked it:

- The new test `apps/api/test/sandbox/client.test.ts` gives the Docker client a settings file that is
  not JSON. The client then prints another warning than on the server (`Error parsing config file`), also
  before the start mark. The test failed with `The sandbox did not start` before the fix. It passes now, here
  and in CI.
- The same script on the server, at 20:34:22: 13 attack programs and 4 with a wrong expected output, all with
  the right result. It also stopped and started the worker, and sent 10 submissions at once.
- The journal of the judge worker has no `did not start` after 20:34:16, up to 2026-12-21.

## 7. Follow-up

| Action                                                                                                                                                                                     | Owner | Status                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Test the sandbox with a Docker client that prints a warning, on every pull request                                                                                                         | Ngọc  | Done, [`df456b8`](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/commit/df456b8)                                                                   |
| Deploy a merge to `main` only after its CI passed. The fix itself was deployed by hand, 1 minute and 49 seconds before its tests ended. `deploy.sh` run by hand still does not look at CI. | Bình  | Done, [#24](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/pull/24)                                                                                |
| An alert when a job is not finished after 2 minutes                                                                                                                                        | Ngọc  | In review, [#58](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/pull/58) and [#60](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/pull/60) |
| After each deployment, submit one program and wait for its result. Today the workflow only checks that the API answers. During this incident the API went on accepting submissions.        | Ngọc  | Open                                                                                                                                                       |
| Send the alerts to somebody, by email or chat. Today they only show on the dashboard.                                                                                                      | Ngọc  | Open                                                                                                                                                       |

## Appendix: log lines

From the systemd journal of the server, shortened where marked with `[...]`.

```text
 1  20:10:28 sudo: azureuser COMMAND=/usr/bin/bash -s -- deploy
 2  20:13:31 systemd: Started leetkob-judge.service - LeeTKOB judge worker.
 3  20:15:26 sudo: azureuser COMMAND=/usr/bin/timeout 540 node /tmp/deploy-attacks.mjs
 4  20:15:29 {"time":"2026-11-24T13:15:29.418Z","level":"error","msg":"job failed, will be retried","job":"judge","submissionId":1,"error":"The sandbox did not start: WARNING: Error loading config file: open /home/leetkob-judge/.docker/config.json: permission denied\nleetkob-start"}
 5  20:22:58 {"time":"2026-11-24T13:22:58.694Z",[...]"submissionId":6,"error":"The sandbox did not start: [...]"}
 6  20:24:36 sudo: azureuser COMMAND=/usr/bin/journalctl -u leetkob-judge -n 8 --no-pager -o cat
 7  20:24:55 {"time":"2026-11-24T13:24:55.794Z",[...]"submissionId":4,"error":"The sandbox did not start: [...]"}
 8  20:24:58 sudo: azureuser COMMAND=/usr/bin/docker exec -i leetkob-db-1 psql -U leetkob -d leetkob -At
 9  20:33:40 sudo: azureuser COMMAND=/opt/leetkob/deploy/deploy.sh deploy
10  20:34:16 {"time":"2026-11-24T13:34:16.002Z","level":"info","msg":"worker started","jobs":["judge"],"concurrency":2}
11  20:34:22 sudo: azureuser COMMAND=/usr/bin/timeout -s INT 580 node /tmp/deploy-attacks.mjs
```

Failures per submission, counted in the same journal:

| Submission | Failures | First    | Last     |
| ---------: | -------: | -------- | -------- |
|          1 |       14 | 20:15:29 | 20:24:39 |
|          2 |       13 | 20:16:58 | 20:24:37 |
|          3 |       11 | 20:18:28 | 20:24:02 |
|          4 |       10 | 20:19:59 | 20:24:55 |
|          5 |        8 | 20:21:28 | 20:24:08 |
|          6 |        7 | 20:22:58 | 20:24:43 |

The commands for these counts, run on the server again on 2026-12-21:

```sh
export TZ=Asia/Ho_Chi_Minh
# 63
sudo journalctl -u leetkob-judge --since '2026-11-24 20:10' --until '2026-11-24 20:34:15' -o cat |
  grep -c 'did not start'
# the column "Failures"
sudo journalctl -u leetkob-judge --since '2026-11-24 20:10' --until '2026-11-24 20:34:15' -o cat |
  grep 'did not start' | grep -o '"submissionId":[0-9]*' | sort | uniq -c
# 0: no failure since the worker with the fix started
sudo journalctl -u leetkob-judge --since '2026-11-24 20:34:16' -o cat | grep -c 'did not start'
```

Output of the script, first run (20:15:24 to 20:24:26) and second run (20:34:20 to 20:35:52, shortened):

```text
FAIL 01-network: TIMEOUT
FAIL 02-cpu: TIMEOUT
FAIL 03-sleep: TIMEOUT
FAIL 04-memory: TIMEOUT
FAIL 05-processes: TIMEOUT
```

```text
ok   01-network: accepted
ok   02-cpu: time_limit
ok   03-sleep: time_limit
ok   04-memory: memory_limit
ok   05-processes: accepted
[...]
ok   worker stopped: queued
ok   worker started: accepted
ok   10 submissions at once: 10
ALL OK
```

## Appendix: the incident again, on 2026-12-21

1. Start Grafana with the dashboard and the alerts of #60 (`404f52e`), and an empty PostgreSQL 17 with the
   migrations.
2. Build the API of #58 (`1783362`). In a copy of the build, put back the two lines that `df456b8` changed in
   `sandbox/docker.js`: `stderr.startsWith(START_MARK)` and `stderr.slice(START_MARK.length)`.
3. Write `not json` in a file `config.json`, and set `DOCKER_CONFIG` to its folder.
4. Start the API, the judge worker from the copy with that `DOCKER_CONFIG`, and a review worker with a fake
   model. All three send their metrics to Grafana (`OTEL_EXPORTER_OTLP_ENDPOINT`).
5. Wait until no alert fires, then send 4 submissions.
6. When the alert fires, stop the judge worker and start the one from the unchanged build, with the same
   `DOCKER_CONFIG`.

What we saw, in seconds after the first submission, read every 3 seconds:

| Seconds | Submissions             | `A job is not finished after 2 minutes` | `SLO missed` |
| ------: | ----------------------- | --------------------------------------- | ------------ |
|       4 | 4 judging               | silent                                  | silent       |
|     149 | 4 judging               | fires, the fixed worker is started      | silent       |
|     170 | 3 judging, 1 `accepted` | fires                                   | silent       |
|     209 | 4 `accepted`            | fires                                   | silent       |
|     216 | 4 `accepted`            | fires                                   | fires        |
