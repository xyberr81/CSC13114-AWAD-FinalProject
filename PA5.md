# PA#5 — final build and operations

Team: 23120024 — Nguyễn Thanh Bình · 23120046 — Hồ Thùy Hương · 23120061 — Nguyễn Thị Ánh Ngọc

Self-assessment: [`SELF_ASSESSMENT_REPORT.md`](SELF_ASSESSMENT_REPORT.md). Accounts for every role,
the second student and the read-only dashboard account: `ACCESS.md`, in the zip only.

**Walkthrough recording:** <https://drive.google.com/drive/folders/1qI6s-7d9skzsgt6_I7fx8-yGYdZp75nX> (one video, the six steps of §2 on the public URL, recorded after the `pa5` tag)

## 1. The deployment

| What              | Where                                                              |
| ----------------- | ------------------------------------------------------------------ |
| Public URL        | <https://leetkob-awad.centralindia.cloudapp.azure.com>             |
| Version           | `GET /v1/version` (`{"commit":"…"}`) and the footer of the web app |
| API documentation | `/docs`                                                            |
| Dashboard         | `/grafana/d/leetkob` (account `viewer`, read-only)                 |

One Ubuntu server. Caddy (HTTPS and the web app), the API and PostgreSQL run in Docker Compose
(`deploy/compose.yml`); the judge and review workers run on the host under systemd
(`deploy/leetkob-judge.service`, `deploy/leetkob-review.service`), so no container mounts the Docker
socket.

**How it is deployed.** Every push to `main` deploys once CI is green:
`.github/workflows/deploy.yml` runs `deploy/deploy.sh main` on the server and then checks
`/v1/health`, `/docs/json`, `/v1/version` and the web app. By hand:

```bash
sudo /opt/leetkob/deploy/deploy.sh <branch-tag-or-commit>
```

`deploy.sh` fails when the API does not answer the commit it has just deployed.

**Where the configuration lives.**

| Configuration                           | Where                                                                                                                                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Model provider, model, API key          | the `production` environment of the GitHub repository (`LLM_PROVIDER`, `LLM_MODEL` variables, `LLM_API_KEY` secret); each deployment writes them to `/etc/leetkob/model.env`, read by the review worker only |
| Database and secrets of the API         | `/etc/leetkob/api.env` on the server, written by `deploy/setup.sh`, read by the API container (`deploy/compose.yml`)                                                                                         |
| Database and settings of the workers    | `/etc/leetkob/worker.env` on the server, written by `deploy/setup.sh`, read by `leetkob-judge` and `leetkob-review`                                                                                          |
| Dashboard passwords (`viewer`, `admin`) | `/etc/leetkob/grafana.env`, readable by root only, made by `deploy.sh`                                                                                                                                       |
| Dashboards, alerts, data sources        | `deploy/grafana/`, live after the next deployment                                                                                                                                                            |
| Local development                       | `.env` from `.env.example`                                                                                                                                                                                   |

**Going back to the previous release.** Deploy the older tag or commit:
`sudo /opt/leetkob/deploy/deploy.sh <tag-or-commit>`, then revert the bad change on `main`, or the
next push deploys it again. Migrations are not undone, so the older code must work with the newer
tables. Details: [`README.md`, Deployment](README.md#deployment).

Tried on 2026-12-23: going back to `845925f` took 72 s, and deploying `main` again 70 s. Each time
`/v1/version` answered the new commit at the end, and `/v1/health`, asked every 2 s, answered `502` once,
while the API container restarted.

After the tag `pa5` nothing is merged into `main` until 2026-12-30, so the server keeps running `pa5`.

## 2. Publishing, appeals and real-time results

The accounts are in `ACCESS.md`. The rules come from the product owners' FAQ. The API contract for
appeals is [`docs/contract/appeals.md`](docs/contract/appeals.md), and Publish is
[`docs/contract/pa4-human-gate.md`](docs/contract/pa4-human-gate.md) §3.

### The six steps, page by page

| Step | Who       | Page                                                                                 | What you see                                                                                                                                                                                                                   |
| ---- | --------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | TA        | class → **New lab** (`/ta/classes/:classId/labs/new`)                                | Tests and constraints, each with a deduction.                                                                                                                                                                                  |
| 2    | student   | lab → **Submit** → result (`/student/submissions/:submissionId`)                     | The status changes from `queued` through `judging` to the final result without a reload: the page reads the submission every 1.5 s until judging ends. Before Publish the student sees only the test results (FAQ-02, FAQ-08). |
| 2    | student 2 | the same result page                                                                 | Before Publish there is no **Appeal** button. The page says "Not published yet". The API refuses the appeal with `409 lab-not-published` ([below](#the-refusals-in-step-2-and-step-6)).                                        |
| 3    | TA        | lab → **Review queue** → **Publish marks** → **Confirm publish** (`/ta/labs/:labId`) | Publish works only after the deadline, once every item in the queue has a TA decision (FAQ-12).                                                                                                                                |
| 4    | student   | result page                                                                          | The mark (10 minus the deductions, at least 0; FAQ-11) and each deduction: the constraint, its deduction and the lines of evidence (FAQ-08). There is no separate reason ([below](#faq-entries-we-rely-on)).                   |
| 5    | student 2 | result page → **Appeal** on a deduction                                              | A reason of at least 10 characters. The appeal shows as pending.                                                                                                                                                               |
| 5    | TA        | lab → **Appeals** tab → **Review & decide**                                          | The code with the evidence on the left. On the right, **Accept** or **Reject**, and a response, which is required either way (FAQ-13).                                                                                         |
| 5    | student 2 | result page, without a reload                                                        | While an appeal is pending, the page reads it every 30 s. A rejected appeal shows the TA's response. An accepted one removes the deduction and shows the new mark (FAQ-12), with the old deduction shown as removed.           |
| 6    | student 1 | student 2's result page (`/student/submissions/<their id>`)                          | "Not found": `404 not-found`, the same answer as for a submission that does not exist (pa3-api.md §1, check 3). The appeal is refused with the same `404`.                                                                     |

```mermaid
stateDiagram-v2
    direction LR
    [*] --> pending: student appeals, after Publish, within 7 days
    pending --> accepted: TA accepts, with a response
    pending --> rejected: TA rejects, with a response
    accepted --> [*]: deduction removed, mark recomputed
    rejected --> [*]: mark unchanged
```

### Step 5: reopening a rejected appeal

**FAQ-14 does not allow reopening, so this deployment does not reopen an appeal.** The student
cannot reopen it, and each deduction can be appealed only once. A second appeal on the same
deduction is `409 appeal-exists`, whatever the status of the first. A decision is final: a
different decision on a decided appeal is `409 appeal-decided` (appeals.md §3.2).

FAQ-14 also lets a TA correct their own mistake later by changing the mark by hand (FAQ-12). This
version does not have that hand edit (appeals.md §5).

To see an accepted appeal in the walkthrough, use a solution in step 2 that breaks both
constraints. Then appeal both deductions: reject one and accept the other.

### Who decided, when and why

- The TA's **Appeals** tab shows, for each decided appeal, the decision, the response, who decided
  (`decidedBy`) and when (`decidedAt`) (appeals.md §3.1).
- The student sees the decision, the response and the time, but not who decided (appeals.md §6.2).
- Every change of a score is stored with the score before and after, who made it and when
  (FAQ-12). It is kept in the `appeals` table (`score_before`, `score_after`, `decided_by`,
  `decided_at`). No endpoint returns it (appeals.md §2.3).

### The refusals in step 2 and step 6

The page shows no **Appeal** button before Publish, so the refusal of an early appeal is seen
through the API. Replace `$BASE`, the student's email and password, and `$SUBMISSION` with the
values from `ACCESS.md` and the result page:

```bash
TOKEN=$(curl -s "$BASE/v1/auth/login" -H 'content-type: application/json' \
  -d '{"email":"<student 2>","password":"<password>"}' | jq -r .token)
curl -s "$BASE/v1/submissions/$SUBMISSION/appeals" -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"constraintCode":"C1","reason":"Line 12 is in a comment the compiler never sees."}'
```

| When                                              | Answer                              |
| ------------------------------------------------- | ----------------------------------- |
| step 2: student 2, before Publish                 | `409 lab-not-published`             |
| step 6: student 1's token, student 2's submission | `404 not-found`                     |
| the same deduction again                          | `409 appeal-exists`                 |
| more than 7 × 24 hours after Publish              | `409 appeal-window-closed`          |
| a constraint that is not a deduction of this mark | `409 not-deducted`                  |
| a reason under 10 characters after trimming       | `400 validation`, pointer `/reason` |

### FAQ entries we rely on

| FAQ    | What it decides here                                                                                                                                |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| FAQ-02 | The student sees the result of each submission at once; the counted submission is the last one before the deadline.                                 |
| FAQ-08 | Before Publish the student sees only the test results; after Publish, each deduction with its evidence and reason; never a verdict.                 |
| FAQ-11 | Mark = 10 minus the deductions, at least 0; each constraint deducts at most once.                                                                   |
| FAQ-12 | Publish the whole lab once, after the deadline and when the queue has no open item; a changed mark shows at once; the old score is kept.            |
| FAQ-13 | An appeal on each deduction separately, after Publish, within 7 days, with a reason; pending → accepted or rejected, with a TA response either way. |
| FAQ-14 | One appeal per deduction, and a rejected appeal cannot be reopened; the TA corrects their own mistake by changing the mark by hand.                 |

Where the FAQ is silent, these are our own choices (appeals.md §6):

1. A reason needs at least 10 characters after trimming. FAQ-13 asks for at least one sentence.
2. The student does not see which TA decided.
3. The appeal window is exactly 7 × 24 hours after `publishedAt`, not 7 calendar days in a time
   zone.
4. FAQ-08 lists a reason with each deduction. A deduction here shows the constraint's text, its
   deduction and the lines of evidence, with no separate reason (pa4-human-gate.md §4).

## 3. Logs, metrics and traces

Dashboard: <https://leetkob-awad.centralindia.cloudapp.azure.com/grafana/d/leetkob>, with the account
`viewer` from `ACCESS.md` (it can look at everything and change nothing).

- **Metrics:** requests per minute and 5xx, time to answer; jobs in the queue and the age of the oldest
  unfinished job; time from submission to judge result, time to judge; model calls per minute, time of a
  model call, errors and timeouts; the share of `unsure` and why; the cost of a lab as a share of its
  cap, and the cost of the model (`deploy/grafana/dashboards/leetkob.json`).
- **One submission:** the panel _One submission_ takes a submission id and opens its trace
  (in `deploy/grafana/dashboards/leetkob.json`; the trace view is `deploy/grafana/dashboards/trace.json`). The trace runs from `POST /v1/labs/:labId/submissions`
  through the queue into the judge worker (`wait in queue`, `judge`, `compile`, `run test` per test,
  `store result`) and the review worker (`review`, `hard rules` per constraint, one `model call` per call
  with the model, its tokens and cost, `store verdicts`).
- **Logs:** one JSON line per step, with `level`, `time`, `service`, `submissionId` and `traceId`
  (`apps/api/src/log.ts`). No email, code, prompt, model answer, token or key. Every line of submission
  42, with the read-only account `marker` from `ACCESS.md`:

  ```bash
  ssh marker@leetkob-awad.centralindia.cloudapp.azure.com 42
  ```

  That account can run nothing else: its only command is
  [`deploy/marker-logs.sh`](deploy/marker-logs.sh) ([`deploy/sshd-marker.conf`](deploy/sshd-marker.conf)),
  which reads the journal of the API, the judge and the review worker and keeps the lines of that id.
  The API has logged to the journal since #79; its lines from before that went with the old containers.

**SLO:** 95% of submissions get their judge result within 60 seconds, counted from the submission,
the wait in the queue included.

| Alert                                 | Fires when                                                        |
| ------------------------------------- | ----------------------------------------------------------------- |
| SLO missed                            | under 95% within 60 seconds, over the submissions of 30 minutes   |
| A job is not finished after 2 minutes | the oldest judge or review job is older, or the API sends no data |

The second alert covers a worker that is down or fails every job: such a submission has no result, so
the SLO does not count it. Alerts and their history are on the dashboard
(`deploy/grafana/provisioning/alerting/leetkob.yaml`).

Both alerts fired on the server during the load test of 2026-12-23 (times in +07):

| Time     | What happened                                             | Seen in                  |
| -------- | --------------------------------------------------------- | ------------------------ |
| 11:28:15 | the load test starts sending 80 submissions               | output of the load test  |
| 11:28:24 | first `judged` line, submission 148                       | log of the judge worker  |
| 11:29:40 | SLO missed: Normal to Alerting                            | alert history of Grafana |
| 11:30:40 | A job is not finished after 2 minutes: Normal to Alerting | alert history of Grafana |
| 11:32:21 | last `judged` line, submission 226, the 80th              | log of the judge worker  |
| 11:32:40 | A job is not finished after 2 minutes: Alerting to Normal | alert history of Grafana |

## 4. Load test

The script and its `Dockerfile` are in [`load/`](load/). It needs only the base URL and passwords:

```bash
docker build -t leetkob-load load
docker run --rm -e BASE_URL=https://leetkob-awad.centralindia.cloudapp.azure.com \
  -e LOADTEST_PASSWORD -e GRAFANA_PASSWORD leetkob-load
```

`LOADTEST_PASSWORD` is the password of `loadtest-ta@load.test` and `loadtest-01@load.test` to
`loadtest-80@load.test` (class `LOADTEST`), and `GRAFANA_PASSWORD` the password of `viewer`, used to
read the cost; both are in `ACCESS.md`. Each run makes a new lab and stops after 15 minutes at the
latest. What each number means: [`load/README.md`](load/README.md).

Result of our run against the deployment: [`load/RESULT.md`](load/RESULT.md).

## 5. Post-mortem

[`docs/postmortem/2026-11-24-judge-stuck.md`](docs/postmortem/2026-11-24-judge-stuck.md): on the
evening of the first deployment the judge worker failed on every submission, because a warning of the
Docker client came before the start mark of the sandbox.
