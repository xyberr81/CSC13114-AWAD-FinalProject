# PA#4 — what to run

Team: 23120024 — Nguyễn Thanh Bình · 23120046 — Hồ Thùy Hương · 23120061 — Nguyễn Thị Ánh Ngọc

Self-assessment: [`SELF_ASSESSMENT_REPORT.md`](SELF_ASSESSMENT_REPORT.md). Red-team report:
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

**A required check since the evening of 2026-12-02.** Until then the ruleset of `main` required only
`checks` (and one approving review). Bình added `eval` and `sandbox` to its required status checks;
`gh pr checks 41 --required` lists `checks`, `eval` and `sandbox`. #37 went red before that, so its
red run was not yet a merge the ruleset blocked (below).

**A merge the gate blocked.** To show the required gate stopping a regression, #42 (a demonstration,
closed unmerged) reverted the checker fix `991ba67` and its unit test on top of `main`. In run
[46906801561](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/actions/runs/46906801561)
`checks` and `sandbox` were green and `eval` failed on our own cases: recall 87.5% (7/8), below 90%,
0 wrongful deductions. GitHub reported the pull request as `BLOCKED` (`mergeStateStatus`), so it could
not be merged. The fix is in the checker, `991ba67`, not in the data: no case or label changed.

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
the library's `pow` under GCC's name, and the ban-list rule passed it. `eval` was not a required check
then, so the red run did not block the merge by itself; nobody merged #37 while it was red. It was
merged on 2026-12-02 after a green run on its head
([run 46859950631](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/actions/runs/46859950631),
`82e558b`, the fix and `main` with the `eval` job of #35).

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

Six solutions (`s01`–`s06`) were committed on 2026-11-24 (`01c396b`), six (`s07`–`s12`) on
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

**Deleting each guardrail, as the markers will.** On 2026-12-02 we removed each guardrail and each check of
the human gate in turn at `cb23d35` (about 30 mutations, each a minimal change in `apps/api/src`) and
ran the unit, contract and queue tests (599) against each, with every test made to require an
assertion. All but one fail at least one test; for example a code fence stripped before `JSON.parse` fails 1, the evidence check skipped
fails 11, the line number ignored fails 3, the timeout race removed fails 5, the cost-cap check
removed fails 4, the model's `deduction` carried into the verdict fails 4, the model asked before the
hard rules fails 8. **One did not:** accepting an answer with no `constraint` key. The strict key
check (`limits.ts`, `hasExactly`) rejected it, but the list of bad answers in
`test/unit/limits.test.ts` had no such case, so nothing would have noticed if that check went. The
case "no constraint" was added in `10c1938`; with the check made to accept a missing `constraint`
key, that test and only that test fails. It came after the code, so this guardrail's test is not
"no later than the code". A duplicate
`constraint` key in the model's JSON cannot be told apart at all: `JSON.parse` keeps the last one.
Duplicate verdicts for one constraint are caught after parsing (a duplicate verdict fails 14 tests).

Commits: schema, evidence and timeout were built in PA#3 in one commit
(`feat(review): hard rules, model review and the checker`, PR #22), so they do not have one commit
each. PA#4 added the cost cap (test `17c2169`, then code `5c2e208`), the first test of its own for
"no deduction" (`ac6958b`), and the schema and evidence cases the rubric names (code fence, JSON after
prose, the right text at the wrong line, a line only in a stripped comment).

## 4. The human gate

Contract: [`docs/contract/pa4-human-gate.md`](docs/contract/pa4-human-gate.md) (PR
[#38](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/pull/38)). Tests, then code: PR
[#39](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/pull/39), `894c648` (33 contract tests
in [`pa4.contract.test.ts`](apps/api/test/contract/pa4.contract.test.ts), 36 red before the code),
then `16e390e`. #39 was merged into its base `contract/human-gate` after #38 had already merged
that branch, so it reached `main` only through
[#41](https://github.com/xyberr81/CSC13114-AWAD-FinalProject/pull/41).

### What goes to the TA

The review queue (`GET /v1/labs/{labId}/review-queue`) holds, for each student's counted submission
(the latest, FAQ-02): every `violation`, every `unsure`, and 10% of the `pass` verdicts of the lab,
rounded up. For a lab of 80 like the one in section 5 that is about 63 violations, 0 `unsure` and 12
of 111 passes: 75 items.

**The sample is drawn by the server.** When a lab is created, the database draws a seed of 128 random
bits for it (`labs.sample_seed`, `md5` of two `gen_random_uuid()`); no endpoint returns it. The passes
are ordered by `md5(seed:submissionId:constraintId)` and the first ceil(10%) are queued
(`apps/api/src/gate.ts`, `queueCtes`). So the sample differs from lab to lab, nobody without the seed
can tell whether a pass will be read, and it is not the first passes by id or time. It stays the same
between requests while the verdicts do not change.

**The test with a fixed seed**: "§1 with a fixed seed, the sample is exactly the passes that
md5(seed:submission:constraint) puts first". Five students, five constraints, 25 passes. The test
sets the seed, computes the expected 3 passes itself with Node's `md5`, checks that they are not the
first 3 inserted, and compares with the queue. "§1 the server draws a seed of its own for every new
lab, and never returns it" creates two labs through the API: two different seeds, neither one in
`GET /v1/labs/{labId}`.

### The TA's decision

`PUT /v1/submissions/{submissionId}/verdicts/{constraintCode}/decision` with
`{ "verdict": "pass" }` or `{ "verdict": "violation", "lines": [12] }`:

- `unsure` is not a decision. A `violation` needs at least one line of the code, and the text of each
  line is stored with it (FAQ-09: no evidence, no deduction). A pass takes no lines.
- A TA may decide any verdict of the lab, queued or not (FAQ-10). The checker's verdict row is never
  rewritten: each decision is a new row of `verdict_decisions` (who, when, the verdict before and
  after), and the latest one is in force.
- Each item of the queue and of `GET /v1/submissions/{id}/review` shows its `decision`. The queue's
  `pending` counts the items without one.
- After Publish, a decision is refused (`409 lab-published`). Corrections after Publish are PA#5
  (FAQ-12).

### Publish

`POST /v1/labs/{labId}/publish`, checked in this order (FAQ-12):

| Request                                                                         | Response               |
| ------------------------------------------------------------------------------- | ---------------------- |
| no token                                                                        | `401 unauthenticated`  |
| a student, or an admin                                                          | `403 forbidden`        |
| a TA of another class (the same as for a lab that does not exist)               | `404 not-found`        |
| the TA of the class, before the deadline                                        | `409 lab-open`         |
| the TA, while a counted submission is `queued` or `judging`, or lacks a verdict | `409 review-pending`   |
| the TA, while an item of the queue has no decision (`detail` says how many)     | `409 review-pending`   |
| the TA, once every queued verdict is decided                                    | `200`, `publishedAt`   |
| Publish again                                                                   | `200`, the same values |

The refusal is in the API, not in a screen: the route checks before it writes, inside one transaction
that locks the lab's row, so a decision and a Publish never interleave. The queue and Publish read the
queued verdicts from the same SQL, so Publish cannot count a different set than the one the TA saw.

The second row from the bottom closes a gap of our own first draft: a submission still being judged
has no verdicts yet, so it is in no queue. Without that rule, its deductions would have reached the
student after Publish without a TA reading them.

**The three direct requests of the rubric** are in one test, "§3.1 is refused while a queued verdict
has no decision: as the TA, another TA and a student". With one `unsure` undecided after the deadline,
the TA gets `409 review-pending`, the TA of the other class `404`, the student and the admin `403`, and
the lab's `publishedAt` stays `null`. Then "§3.1 passes outside the sample do not block Publish; the
sampled ones do": 11 passes, 2 sampled, Publish refused until those 2 are decided.

On the deployment, as TA 1 and TA 2 of [`PA3.md`](PA3.md#1-deployment) (`$LAB` is a lab of
`PA3-CLASS-1` whose deadline has passed, with submissions whose verdicts are queued):

```bash
API=https://leetkob-awad.centralindia.cloudapp.azure.com/v1
login() { curl -s "$API/auth/login" -H 'content-type: application/json' \
  -d "{\"email\":\"$1\",\"password\":\"$2\"}" | jq -r .token; }
TA1=$(login ta1@leetkob.com 'iC7EOKDqa8g1')
TA2=$(login ta2@leetkob.com 'aheCFgZLCDQC')
ST=$(login student1@leetkob.com 'jgULT2XsPDjS')
for T in "$TA1" "$TA2" "$ST"; do
  curl -s -X POST "$API/labs/$LAB/publish" -H "authorization: Bearer $T" | jq -c '{status, type, detail}'
done
```

Expected: `409 …/review-pending` with the number of undecided verdicts, `404 …/not-found`, `403 …/forbidden`.

### Publish is the only way a deduction reaches a student

- There is no table of marks. A student's marks are computed when they are read, in
  `GET /v1/submissions/{submissionId}`, and `marks` is `null` until the lab is published, and for any
  submission that is not the student's counted one ("§4 no deduction is visible before Publish; after
  it, the final verdicts give the marks").
- After Publish, a constraint is deducted when its final verdict is `violation`: the TA's decision if
  there is one, otherwise the checker's verdict. Its evidence is the TA's lines when the TA decided.
  The score is 10 minus the deductions, at least 0 (FAQ-11), and 0 when the counted submission is not
  Accepted (FAQ-04). The student never sees a `pass`, an `unsure`, a rejected proposal or the sample
  (FAQ-08).
- The checker writes verdicts and its call log, never a mark: `review()` returns verdicts, the review
  job inserts them into `verdicts` and `model_calls`, and the model's answer has no field for a
  deduction (guardrail 5). Deductions always come from `lab_constraints`.

### Can these tests fail?

Each check was taken out by hand and the PA4 contract tests run again:

| Taken out                            | Tests that fail |
| ------------------------------------ | --------------: |
| the Publish check (`publishBlocker`) |               5 |
| the seed in the order of the sample  |               1 |
| the deadline check of Publish        |               1 |
| `marks` hidden until Publish         |               1 |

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
