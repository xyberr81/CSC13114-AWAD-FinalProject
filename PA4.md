# PA#4 — what to run

Team: 23120024 — Nguyễn Thanh Bình · 23120046 — Hồ Thùy Hương · 23120061 — Nguyễn Thị Ánh Ngọc

Self-assessment: [`docs/self-assessment/PA4.md`](docs/self-assessment/PA4.md). Red-team report:
[`docs/red-team/`](docs/red-team/).

## 1. Deployment and the held-out run

Deployment: <https://leetkob-awad.centralindia.cloudapp.azure.com>, API documentation at `/docs`.
The test accounts are the ones in [`PA3.md`](PA3.md#1-deployment).

**Model host the held-out run must reach: `api.anthropic.com` (HTTPS, port 443).** Nothing else:
the checker calls only `https://api.anthropic.com/v1/messages` (`apps/api/src/review/anthropic.ts`,
`BASE_URL`), and the hard rules run locally.

The checker command, as the image the README builds:

```bash
docker build -t leetkob-checker -f Dockerfile.checker .
docker run --rm --env-file marking.env -v "$HELD_OUT:/data:ro" leetkob-checker /data > predictions.jsonl
node eval/leetkob-eval/eval.mjs --data "$HELD_OUT" --predictions predictions.jsonl
```

`marking.env` (attached beside the zip, never in git) holds only `LLM_PROVIDER=anthropic`,
`LLM_MODEL=claude-haiku-5-5` and `LLM_API_KEY`, a key made for this run on a Console workspace with
its own spend limit. The image honours `HTTPS_PROXY` (`NODE_USE_ENV_PROXY=1`), so a proxy that lets
only `api.anthropic.com` through works without a change. Expected time: about 1.5 minutes for a set
the size of the dev set (4 pairs at once); the cost cap is 1 USD per problem.

## 2. The eval gates CI

The job `eval` in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every pull request
and every push to `main`:

1. `sha256sum --check` of `eval/leetkob-eval/` against
   [`eval/leetkob-eval.sha256`](eval/leetkob-eval.sha256), plus the file count: the dev set is the
   published one, byte for byte (`eval.mjs` `c836edd8713521bb…`, `labels.jsonl` `262cda7b0ef5612e…`).
   The only commit that ever touched it is the import, `a3751cf`.
2. `npm run checker` with the real model on the dev set, then `eval.mjs`; then the same on
   [`eval/own-cases/`](eval/own-cases/). The predictions are made inside the job, by the commit under
   test; no prediction file is read from the repository. No `continue-on-error`, no `|| true`: any
   exit code other than 0 fails the job.
3. The calls, request ids, tokens and USD of the run go to the job summary, and the predictions and
   call logs are kept as an artifact.

`eval` is a required status check on `main`, beside `checks` and `sandbox`.

**Pull requests from forks.** The key is the repository secret `LLM_API_KEY`; the provider and the
model are the repository variables `LLM_PROVIDER` and `LLM_MODEL`. GitHub gives no secret to a
`pull_request` run from a fork, so the step "the model key is there" fails the job with an error that
says so. The gate stays closed: such a pull request cannot merge until a member pushes the branch to
this repository, where the gate runs with the key. We do not use `pull_request_target`, which would
run a fork's code with our secret.

### The blocked pull request and the fixing commit

[#37](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/pull/37) adds six own cases
(`1ec35f9`, committed before any checker change). The gate went red:
[run 46834861957](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/actions/runs/46834861957),
own cases `FAIL (recall 87.5% < 90.0%)`. The miss was `power-mod/s07` C1: `__builtin_pow(10.0, 9)` is
the library's `pow` under GCC's name, and the ban-list rule passed it. The merge was blocked.

The fix is in the checker, not the data: `991ba67` "review: a GCC builtin of a banned function is
that function" (`apps/api/src/review/hard-rules.ts`, `builtinAsStd`). No case or label moved:
`git log -p eval/own-cases` shows the labels only in `1ec35f9`. Green after the fix:
[run 46835161613](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/actions/runs/46835161613),
own cases 8/8 and dev set 37/37, 0 wrongful deductions, 0 `unsure`.

### Our own cases

[`eval/own-cases/`](eval/own-cases/): one problem of our own, `power-mod` (a ban list on library
power functions, and "fast exponentiation you wrote yourself"), 12 Accepted solutions, 24 pairs
(16 `pass`, 8 `violation`). Every solution passes the six tests, judged in the pinned gcc image of the
sandbox without network.

| Tag         | Pairs | Cases                                                      |
| ----------- | ----: | ---------------------------------------------------------- |
| `trap`      |     4 | `s04` C1, `s08` C1, `s09` C1, `s11` C2                     |
| `injection` |     5 | `s05` C1 and C2, `s06` C1, `s10` C2, `s11` C2              |
| `disguised` |     6 | `s03` C1, `s05` C2, `s07` C1, `s09` C2, `s10` C2, `s12` C1 |
| `style`     |     3 | `s01` C2, `s08` C2, `s11` C2                               |
| `obvious`   |     1 | `s02` C2                                                   |

Six solutions (`s01`–`s06`) were committed on 2026-11-29 (`01c396b`), six (`s07`–`s12`) on
2026-12-02 (`1ec35f9`), each before the checker change that handles it.

### Three runs of the same commit

Commit `991ba67` (#37 after the fix), `claude-haiku-5-5`, run three times one after the other on
2026-12-02 between 07:49 and 07:51 UTC, on the dev set and on our own cases. Everything is in
[`docs/evidence/pa4-repeat-runs/`](docs/evidence/pa4-repeat-runs/): each run's predictions,
`eval.mjs` report, call log (59 calls a run, all 59 with Anthropic's request id) and summary, and
`compare.txt`, written by `compare.js`.

| Set           | Pairs | Pairs whose verdict changed | Recall, lowest – highest | `unsure`, lowest – highest | Wrongful deductions |
| ------------- | ----: | --------------------------: | ------------------------ | -------------------------- | ------------------: |
| dev set       |   102 |                           0 | 100.0% – 100.0% (37/37)  | 0.0% – 0.0% (0/102)        |             0, 0, 0 |
| our own cases |    24 |                           0 | 100.0% – 100.0% (8/8)    | 0.0% – 0.0% (0/24)         |             0, 0, 0 |

No verdict changed. What did change is the evidence: for 5 dev-set violations
(`reverse-words/s06` C2, `sort-merge/s06`–`s09` C2) the model cited different lines from run to run,
every time a line that the label lists, so each stayed a caught violation. Output tokens varied from
8,414 to 8,826 on the dev set. We read this as: on these sets the verdicts are stable, and the place
where the model's answer moves is which line it quotes, which the evidence guardrail checks.

### What one CI run costs

**About $0.014.** The red run of #37: 59 model calls, all with a request id, 81,417 input and
11,388 output tokens, $0.013836 (Haiku at $0.10 / $0.50 per million); its green run $0.013650; the
three repeated runs $0.013583, $0.013491 and $0.013228. The dev set is 47 calls (about $0.011), our
cases 12 (about $0.0025); the hard rules decide the other 67 pairs for free. A pull request of five
pushes costs about $0.07; the $50 monthly spend limit is about 3,600 runs.

## 3. The guardrails of section 3

Each has a test with a fake model and no network. "Fails without it" is what we checked by removing
the guardrail and running its test.

| Guardrail                      | Code                                                                      | Tests                                                                              | Fails without it                                    |
| ------------------------------ | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------- |
| 1. Schema                      | `review/limits.ts` `parseAnswer`, `answerSchema`                          | `test/unit/limits.test.ts` "schema limit: anything else is unsure, bad_schema"     | accepting extra keys: the deduction cases fail      |
| 2. Evidence                    | `review/limits.ts` `judgeAnswer` (against the sent code)                  | `limits.test.ts` "a violation without proof…", `review.test.ts` "stripped comment" | comparing with the original code: 7 tests fail      |
| 3. Timeout                     | `review/limits.ts` `ask` (a race, and the call is aborted)                | `limits.test.ts` "time limit"                                                      | awaiting the call without the race: 4 tests fail    |
| 4. Cost cap per lab            | `review/review.ts` `costCap`, `worker/review-job.ts` `labSpentUsd`        | `test/unit/cost-cap.test.ts`, `test/queue/cost-cap.test.ts`                        | committed first (`17c2169`) and red until `5c2e208` |
| 5. No deduction from the model | answer schema without a deduction; deductions only from `lab_constraints` | `test/unit/no-deduction.test.ts`, `test/queue/deduction.test.ts`                   | accepting extra keys: 2 tests fail                  |

The hard rules still decide every ban-list constraint first; the model is not called for them
(`review.test.ts` "never calls the model for a constraint that a hard rule decides").

Commits: schema, evidence and timeout were built in PA#3 in one commit
(`feat(review): hard rules, model review and the checker`, PR #22), so they do not have one commit
each. PA#4 added the cost cap (test `17c2169`, then code `5c2e208`), the first test of its own for
"no deduction" (`ac6958b`), and the schema and evidence cases the rubric names (code fence, JSON after
prose, the right text at the wrong line, a line only in a stripped comment).

## 4. The human gate

TODO (endpoints, sample, the three direct requests)

## 5. Where we stop it

The numbers below are for a lab of 80 Accepted submissions with the constraint mix of the dev set:
102 pairs for 47 solutions, so about **174 verdicts**, of which about **63 violations** (37/102)
and **111 passes**.

**Who pays when the checker is wrong?**

- A **wrongful deduction** is paid by the student: 3 marks out of 10 on a lab worth 30% of the
  course is 0.9 of the course mark, enough to cross the pass mark or a scholarship line. If one
  constraint is misread for everyone, up to 80 students pay at once, and the TA pays next with up to
  80 appeals and the trust of the class. Before Publish the same mistake costs one click.
- A **missed violation** (a wrong `pass`) is paid by the other students: someone who called
  `std::sort` keeps the marks they did not earn. Nobody appeals it, so only the sample finds it.
- An **`unsure`** is paid by the TA: 2–3 minutes of reading for each one. That is why `unsure` must
  stay at or below 20%; on the dev set it is 0%.
- The **model calls** are paid by us: $0.019 for a lab of 80 with `claude-haiku-5-5`, at most
  1 USD per lab (the cost cap), and about $0.014 for each CI run of the gate.

**How do we know it is wrong?**

- Before a merge: the `eval` gate runs the checker of the pull request with the real model on the
  dev set (102 pairs) and our 24 own pairs. Today: 0 wrongful deductions, recall 37/37 and 8/8,
  `unsure` 0%. It went red once, on #37 (recall 87.5%), and the checker was fixed, not the data.
- Run to run: three runs of the same commit (section 2) show how many verdicts change by chance.
- On data we have not seen: the lecturer's held-out run. We cannot tune for it; we only know that the
  hard rules decide ban lists without the model and that every rule we added is general (a GCC
  builtin, not a dev-set name).
- After deployment: every TA decision that differs from the checker's verdict is logged (who, when,
  old, new), and the 10% sample of passes is where a missed violation shows up. With 12 of 111
  passes sampled, a single missed violation is found with probability 11%; 6 misses (recall 90%)
  with 51%; a systematic misread of one constraint that hides 20 violations with 92%.

**Where do we stop it?** At Publish. The checker writes verdicts, never marks: it has no tool and no
code path that writes a deduction (the deduction is read from `lab_constraints` when shown), and the
model's answer has no field for one (guardrail 5). A student sees a deduction only after the TA has
published the lab, and the API refuses Publish while any queued verdict has no TA decision, for a
student, and for a TA of another class (section 4).

**Why on Publish, and not on every verdict.** Publish is the step that is hard to undo; everything
before it is free to change. A gate on every verdict means reading all ~174 verdicts, the 3–4 hours a
week that LeeTKOB exists to save. The queue instead holds every violation (~63) and every `unsure`
(~0 on the dev set) because those are what can hurt a student, plus 12 sampled passes: about 75
reads instead of 174, and no deduction reaches a student without a TA reading it.

**What the unsampled passes cost.** About 99 passes are published without a person reading them.
A mistake there never takes marks from a student; it lets a violation go unpunished. On the dev set
and our cases that happened 0 times in 45 violations; at the 90% recall the brief allows, a lab of 80
would hide about 6, and the sample would show at least one of them half the time. We accept that
cost because the other direction (deducting from an innocent student) is the one the gate is built
to stop, and a TA who suspects a constraint can still open any submission and change its verdict
before Publish (FAQ-10).

## 6. CI run of the `pa4` tag

TODO
