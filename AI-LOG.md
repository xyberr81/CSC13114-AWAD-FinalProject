# AI-LOG — LeeTKOB

Team: 23120024 — Nguyễn Thanh Bình · 23120046 — Hồ Thùy Hương · 23120061 — Nguyễn Thị Ánh Ngọc

| Tool                                           | Used for                                                                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Claude Code (VS Code), Claude Opus 5.5 and 5.6 | repository scaffold, CI, rules file, contract draft, contract and unit tests, implementation, PA#2 evidence and PRs |

Model inside the product: `claude-haiku-5-5`, called at Anthropic with `@anthropic-ai/sdk` (spending
cap: README §Model and cost). Data that leaves our system: the lab statement, one constraint, and the
submission code without comments, with string words masked and student IDs zeroed (brief §3).
Cost of one lab of 80 with `claude-haiku-5-5`: $0.0121, read from the dashboard during the load test on
the deployment on 2026-12-23 (lab 89, [`load/RESULT.md`](load/RESULT.md)). Earlier: $0.019 on the dev set on
2026-11-28 (README §Model and cost).
Before that date the model was `deepseek/deepseek-v4-flash-0731` through OpenRouter.

---

## 2026-11-10 — scaffold: stack, checks, CI

Tool: Claude Code.
Asked for: initialise the repository with the stack it had proposed (TypeScript, Fastify,
PostgreSQL + Drizzle, Vitest, ESLint, Prettier, GitHub Actions) and push it.
Kept: the Fastify app with one problem+json error handler, the Drizzle schema (users, classes,
class members, labs), one npm script per check, the CI workflow with one named step per check.
Changed:

- `npm install` failed with `ERESOLVE`: TypeScript 7 against typescript-eslint's peer range
  `<6.1.0`. Pinned TypeScript to `~6.0` → line in `CLAUDE.md` §Stack.
- The type-aware lint failed on the assistant's own first code: `no-base-to-string` (a missing
  property could have been printed as `[object Object]` in a validation pointer) and
  `require-await`. Fixed the code; no rule was switched off.
- Before committing we sent the error handler a body with two broken fields: it listed only the
  first, because Ajv stops at the first error by default. Turned `allErrors` on → line in
  `CLAUDE.md` §Conventions.
- The first commit carried a `Co-Authored-By: Claude` trailer. We asked for it to be removed. The
  assistant amended the commit locally, but its `git push --force` was refused by Claude Code's
  permission check; a team member ran the force-push by hand, before branch protection was on →
  two lines in `CLAUDE.md` (no attribution trailers; never force-push).

Rejected: the remote URL as written (`git-home@github.com:…`): GitHub refused it; the SSH alias in
our config is `github-home`.
By hand: the force-push above; the remote and its SSH alias.

## 2026-11-10 — contract of `POST /v1/labs/{labId}/submissions`

Tool: Claude Code.
Asked for: choose one endpoint from the rubric's list and write its contract with the sections of
`CONTRACT.md` in IA#3.
Kept: the endpoint (a retried upload must not create two submissions: idempotency applies), the
check order, the error table, D1–D5 in §6.
Rejected: a `Location` header pointing to `GET /v1/submissions/{id}`, which does not exist yet; and
a `409 idempotency-key-in-flight` type: with the key row inserted inside the transaction, a
concurrent request waits instead of failing, so that type could never be returned.
By hand: Ngọc approved PR #1 from the `angquoc` account.

## 2026-11-10 — contract tests first, then the implementation

Tool: Claude Code.
Asked for: contract tests from `docs/contract/post-lab-submissions.md` only, committed and run
red before any implementation; then the implementation.
Kept: 50 contract tests (each problem type, the ownership rule, idempotency including 8
concurrent requests with one key, the check order) and 23 unit tests. Red run before the route
existed: 43 of 50 failing.
Changed:

- A test that could never fail: for a non-ASCII `Idempotency-Key`, the assistant's first version
  returned early when `fetch` could not send the header, so it passed without checking anything.
  Replaced with a key containing a tab (which `fetch` can send) and moved the non-ASCII case to the
  unit tests of `isValidIdempotencyKey`.
- First run against the implementation: 49 of 50. `§4.1 code is never coerced` failed — Fastify's
  default Ajv `coerceTypes` stored `"code": 12345` as the string `"12345"`. Turned coercion off
  and parse path values by hand → line in `CLAUDE.md` §Conventions.
- Lint caught a floating promise in the JSON parser wrapper and an unused hook parameter.

Rejected: nothing else.
By hand: nothing in this step.

## 2026-11-11 — the gate: required check, red PR, evidence

Tool: Claude Code.
Asked for: compare the repository with the PA#2 rubric, list what was missing, then open the pull
requests that show the gate and draft `PA2.md` and `SELF_ASSESSMENT_REPORT.md`.
Kept: the order of the pull requests (contract #1, tests-first #2, deliberate break #3, docs #4);
merge commits only, so the commit ids cited in this log and in `.gitleaksignore` stay in `main`.
Changed:

- The gate could not bite. `main` was "protected", but the GitHub API showed
  `required_status_checks: enforcement_level "off", contexts []`: a red pull request could have
  been merged. PR #1 was blocked only because a review was required. Found by reading the
  protection through the API instead of trusting the "protected" badge. The owner replaced it with
  the ruleset `main`, with `checks` required, before the red PR was opened.
- Squash and rebase merges were allowed; a squash would have rewritten the commits cited as
  evidence. Turned off in the repository settings.
- A fresh clone on Windows was red: with `core.autocrlf=true`, Git checked every file out with CRLF
  and `npm run format:check` failed on 32 files that CI (Linux) passes. Added `.gitattributes`
  (`* text=auto eol=lf`).
- While renormalising the line endings, the assistant ran `git reset --hard` and wiped its own
  uncommitted edits to this file; they were written again.

Rejected: opening the deliberate-break PR while #2 was still open: its diff would have contained
#2's two commits as well, hiding the one change that breaks the contract.

- A second check against the rubric found no model API key, so criterion 2's spending cap could
  not be shown. Created an OpenRouter key with a $2 credit limit, written in README §Model and
  cost; the model choice stays for PA#3. The same check added the missing `CONTRACT_BASE_URL`
  to `.env.example`.
- The same check found that no test returned `internal` (500), although the self-assessment said
  "every problem type": a real database cannot be made to fail from an HTTP test. Added
  `test/unit/internal-error.test.ts`, which builds the app with a database stub that throws. To
  check it can fail, the assistant changed the error handler to return the error message as
  `detail` without committing it: the test went red, and the change was reverted.

By hand: the ruleset and the merge settings (the repository owner); the screenshots in
`docs/evidence/`; approving the PRs; the OpenRouter key and its $2 limit (Bình), kept out of the
chat and the repository.

## 2026-11-23 — permissions for pstack and the verify skill

Tool: Claude Code.
Asked for: the permission prompts were too frequent. The project now uses the pstack skills,
which run subagents in git worktrees, run single tests and open PRs, and the verify skill, which
drives a throw-away API through scripts; both should run without a human approving routine
commands.
Kept: a wide allow list (edits to code, docs, config and skills; every `npm run` script; `npx`
for the check tools; local git, worktrees and feature-branch pushes; `gh pr` and `gh run` short of
merging; `docker`; `curl` to the dev server; the verify scripts; web search and the stack's
documentation sites). The ask list keeps a human on the spec, the contract tests, CI, the
dependencies, `drizzle/`, the rules files, the verify scripts themselves, git that rewrites or
discards work, and merging. `PERMISSIONS.md` rewritten to match.

- Ask beats allow, so wide ask rules (`docker:*`, `curl:*`, `gh pr:*`, `WebFetch`) would have
  kept prompting for every narrower allow. They were replaced by narrow ask rules.
- The verify scripts run without asking, so editing them asks: otherwise an edit could change
  what an allowed command does.
- `docker compose config`, `docker inspect` and `env` / `printenv` through `docker exec` print
  container environments, which hold the values from `.env`: denied. So are the commands that
  delete the local database's data (`down -v`, `volume rm` / `prune`, `system prune`).
- `curl` is allowed to `localhost:3000` / `127.0.0.1:3000` only. A rule ending in `localhost:*`
  would also match `localhost.example.com`.
- The pstack plugin's own `node` scripts sit under the home directory, so their rule lives in the
  git-ignored `.claude/settings.local.json`; that file and `.claude/worktrees/` are now ignored.
- Paths follow the `apps/api` layout from PR #5, so this lands after it.

Rejected: allowing `git rebase`, `reset`, `restore`, `checkout`, `clean` (they can discard
work); `--force-with-lease` pushes, which pstack uses to restack PRs (CLAUDE.md: never
force-push); `gh api`, since a GET-only rule cannot be written and it can change branch
protection; `gh pr merge`.

By hand: choosing which prompts to drop (Bình).

## 2026-11-24 — PA#3 API: accounts, classes, labs, results, review queue

Tool: Claude Code (Opus 5.5 for the contract, the contract tests and the review; a Sonnet subagent for
the implementation).
Asked for: section 3.1 of the PA#3 plan, after finding that no branch had any of it.
Kept: `docs/contract/pa3-api.md`, then its contract tests run red (101 of 163 failing), then the code,
one part per commit; a role × ownership matrix with one test per cell; six own eval cases.
Changed:

- The implementation passed every test and still spread the request body into the insert. Reading the
  diff showed that a body with `createdAt` reaches the database layer, against "the server ignores
  fields it does not know". Added a test, then named every column.
- `submittedAt` was rounded in the review queue and truncated in the submission review, so the two
  could differ by 1 ms. Added a test and used `floor`.
- Swagger UI offered no `Idempotency-Key` field, so nobody could submit from `/docs`. Added a test
  and the header to the OpenAPI document.
- Own case `s03` looped a fixed 20 times, so its C2 label could be argued either way. Rewrote the
  case, as the dev set's README asks.

Rejected: a review queue that returns the newest Accepted submission (D3 of PA#2): FAQ-02 counts the
last submission, whatever its result.
By hand: Bình approved editing `docs/contract/`, the contract tests and the `eval/` permission rule.

## 2026-11-24: sandbox, attack submissions, CI job

Tool: Claude Code.
Asked for: `judge()` as designed and approved by Ngọc: compile and run in one-shot containers, one
attack submission per minimum of brief §5, tests before code, and a CI job of their own.
Kept: 23 tests first, all red on the stub (`041f3ae`); the hardened `docker run` flags of session 6
with the FAQ-05 limits; 10 control tests that take one limit away and check that the attack then
gets through.
Changed:

- The assistant's network attack was wrong. `connect()` failed with ENETUNREACH under
  `--network none`, but the program only looked at `SO_ERROR`, which is 0 for a refused connect, and
  printed "connected". The test was red on a sandbox that did block it. Found by running the same
  calls with and without a network and printing `errno`; fixed in a commit of its own, before the
  sandbox code.
- The plan was to compile within the 256 MB of FAQ-05. Measured: a program with `std::regex` needs
  about 290 MB and `cc1plus` is killed at 256 MB. Compiling gets 512 MB; the submission still runs in
  256 MB.
- Correction: this entry, a code comment and the PR first said that `<bits/stdc++.h>` alone needs
  290 MB. The program measured also used `<regex>`. Ngọc asked whether 512 MB was really required;
  measured again, the header alone and all 47 dev-set solutions compile within 256 MB.
- The plan did not say which process the submission is. Measured: as PID 1 it does not get SIGXCPU
  (exit 137 one second later instead of 152), so the script starts it as a child of `sh`.
- A unit test of the forbidden flags matched `--pids-limit` as `--pid`. Narrowed to `--pid=`.

Rejected:

- Pinning `tree-sitter` 0.21 to fit `tree-sitter-cpp`: Hương had already chosen `web-tree-sitter`.
- An image of our own: the official `gcc` image, pinned by digest, needs nothing added.
- A limit on submissions per minute: it would answer 429, which the contract does not have.

By hand: approving the design and every commit message; restarting Docker Desktop, which had stopped
answering on the development machine.

## 2026-11-24: queue, worker, judged exactly once

Tool: Claude Code.
Asked for: the pg-boss queue, a worker process with the judge and review jobs, and a test that a
submission is judged exactly once, as designed and approved by Ngọc.
Kept: 18 queue tests first, red because the modules did not exist (`3834e37`); the judge job is sent
in the transaction that stores the submission; two worker processes on the server, so that the one
that may use Docker has no model key and refuses to start with one.
Changed: 18 of 18 passed on the first run, which proved little. Ten faults were put in one at a time
(for example `ON CONFLICT` removed, the job sent outside the transaction). Nine were caught at once;
the tenth survived because the fault was written wrong (it enqueued another submission), and was
caught once it was corrected.
Rejected: a required `queue` in `AppDeps`: it would have forced an edit of the contract tests'
helper, so it is optional there and always passed by `server.ts`.
Found while running it, not changed: `§2 a body over 512 KiB is 413` fails on Windows only, with
ECONNRESET, before and after this change; CI (Linux) passes.

By hand: approving the design and every commit message.

## 2026-11-24: public deployment

Tool: Claude Code.
Asked for: a low-cost Azure server, HTTPS, and the workers without a Docker socket in any container.
Kept: Compose for Caddy, the API and PostgreSQL; two systemd services for the workers.
Changed: the first run on the server judged nothing. The docker client may not read the home
directory of the service user and prints a warning before the container's start mark, which the code
expected as the first bytes of stderr. All local and CI runs had passed. Found by running the attacks
through the deployment; a test with a broken client configuration was red first. No submission got a
wrong result meanwhile: they stayed in `judging` and were retried.
Rejected: Malaysia, the nearest region, for Central India: the same machine costs about 40% less.
Verified on the server: 13 attack submissions through HTTPS, the queue and the worker, 4 of them
also against the harmful answer; worker stopped, submit, started: one set of verdicts; a reboot.

By hand: the Azure account and login, the approval of the cost and of every commit message.

## 2026-11-27: continuous deployment

Tool: Claude Code.
Asked for: deploy `main` to the server on every green merge.
Found first: the server still ran a build from before the PA#3 API. `POST /v1/auth/login`,
`/v1/classes` and `/docs` answered 404 while `POST /v1/labs/1/submissions` answered 401, which
matches the `deploy` branch of 2026-11-24. Nothing redeployed it after the later merges.
Kept: a `deploy` workflow after CI on `main`, SSH with one key in a GitHub secret, the host key
pinned in a repository variable, and a check that the new routes answer.
Changed: the assistant first argued for a timer on the server that pulls `main`, so that no secret
sits in GitHub, and cited "CI stores no secret" from PA2.md. That line described CI at the `pa2`
tag, not a rule. We kept the secret and limited what it can do instead: a `deploy` user, a forced
command in `authorized_keys` and one sudo rule, so the key runs `deploy.sh main` and nothing else.
Rejected: `StrictHostKeyChecking=no`, which would hand the key to any server answering on that name.

## 2026-11-24: hard rules

Tool: Claude Code.
Asked for: decide ban-list constraints without the model, with tests first, the dev set's traps and
disguises included.
Kept: comment stripping with a C++ tokenizer, a small preprocessor for the student's macros, a syntax
tree, and name resolution that tells the student's own `sort` from the library's. A constraint that
is not a plain ban list is left to the model.
Changed:

- A macro used inside another macro cited one line too many. The code was fixed, not the test.
- A `friend` function was flagged as the library's, which would be a wrongful deduction, and
  `&std::string::rbegin` was missed. A test for each was red first.

Rejected: the native `tree-sitter` package: the peer range of `tree-sitter-cpp` (`^0.21.1`) does not
cover 0.25. The WASM build fits and needs no compiler.
By hand: Hương decided to install tree-sitter, and copied and committed the dev set herself: the
assistant may not edit `eval/`.

## 2026-11-24: model call, its limits, the checker

Tool: Claude Code.
Asked for: the OpenRouter client, the schema and time limits around it, and the checker command with
its Docker image.
Kept: comments and identity are removed before the prompt is built; an answer that does not fit the
schema, cites a line that is not in the code, or comes too late becomes `unsure`; one call-log entry
per call. Every test uses a fake model or a fake `fetch`.
Changed: the first system prompt gave `mergeSort` as its example of a misleading function name.
Merge sort is in the dev set, so the example was replaced by a neutral sentence.
Rejected: counting an HTTP 200 as a success: OpenRouter can put an error inside one.
Not done yet: no real model has been called so far.

## 2026-11-26: the model in the worker

Tool: Claude Code.
Asked for: merge `foundation`, connect the model to the review worker, write the documentation.
Kept: a worker that reviews stops at once without the model settings, instead of being `unsure` about
every submission.
Changed:

- Four queue tests were red after the merge. They expected two `unsure` verdicts because they were
  written when `review()` was a stub; a hard rule now decides the first constraint. The expectation
  was changed in a commit of its own, and now checks the source and the unsure reason as well.
- Two assistant sessions worked in one folder, and `git add -A` took two test files of the other
  session into a local commit. It was seen before any push; the work moved to a worktree of its own.
- So two sets of commits were made again after the code existed, and are not counted as test-first:
  `0323d1c`, `0f53c89` (the worker's model; its test had run red before the code, in the local commit
  that they replace) and `d52ef0d` … `a4e79bd` (the explanation of a verdict).
- Before the first run, a probe file showed that `npm run format:check` would reject the report that
  `eval.mjs` writes. `eval/runs/` is now left out of Prettier: a run is evidence and is not reformatted.

By hand: Hương approved the plan, and the change to the queue tests, before it was made.

## 2026-11-26: choosing the model

Tool: Claude Code.
Asked for: the DeepSeek models on OpenRouter, with their prices, then the documentation for the
one chosen.
Kept: `deepseek/deepseek-v4-flash-0731`, a version with a date. Of the DeepSeek versions with a date
that OpenRouter listed on 2026-11-26, it was the cheapest ($0.06 in, $0.18 out per million tokens),
and it supports structured outputs.
Rejected:

- `anthropic/claude-haiku-5.5`, proposed first ($0.10 in, $0.50 out).
- Names that start with `~` (`~deepseek/deepseek-flash-latest`): they move to each new version, so a
  dev-set run could not be repeated.
- `:batch` versions: not checked to answer each call at once, which the review job needs.
- The `pro` versions: $4.44 per million output tokens for `deepseek-v4-pro-0813`.

Not checked yet: this model can reason before it answers. Whether that fits in the 4000 output tokens
of a call, and what it costs, is what the trial of three calls before the dev-set run will show.

By hand: Hương chose the model.

## 2026-11-26: the real-model runs on the dev set

Tool: Claude Code.
Asked for: a script that runs the checker with the real model (a trial of three calls, the cost,
a confirmation, the full run, `eval.mjs`, checks of the call log), then the run itself.
Kept: the script refuses uncommitted code, so a run names the commit it measured, and it never
overwrites a run. Its checks: 102 predictions, each of the 47 semantic pairs called once, no call
for a ban list, request ids, no comment of the code in a prompt, no key in the files, `eval.mjs` and
`labels.jsonl` unchanged. Both runs are committed in `eval/runs/`.
Changed:

- First run (`25b065d`): 0 wrongful deductions, recall 78.4%, unsure 22.5%. All 23 `unsure` came
  from one thing: the model wrote `"pass"` or `"violation"` in the `constraint` field. The schema
  allowed any string there. It now allows only the code asked about, so the provider enforces it:
  test `8440e34` (red), then `8a7f449`. The check that the answer names that code is still there.
- Second run (`8a7f449`): 0 wrongful deductions, recall 94.6% (35/37), unsure 2.0% (2/102). Cost of
  a lab of 80: 80 × 1.00 × $0.000213 = $0.017.

Not changed: the prompt and the hard rules. The fix is about the shape of every answer, not about a
problem of the dev set.
Not done yet: one answer wrote spaces until the 4000 output tokens ran out (18 s, the most
expensive call of the run). It is `unsure`, as an answer that does not fit the schema should be.

By hand: Hương asked for both runs and for the fix between them.

## 2026-11-28: the model at Anthropic

Tool: Claude Code.
Asked for: call Claude Haiku directly at Anthropic, with an Anthropic key, instead of through
OpenRouter; then a run on the dev set.
Kept: the official SDK `@anthropic-ai/sdk` 1.14 (`40e10e8`), behind the same model interface as the
OpenRouter client, chosen by `LLM_PROVIDER`. Test first: `dec0b8f` (red), then `dc1977b`. The client
gives the SDK the key and the address itself, so no `ANTHROPIC_*` variable or profile of the machine
is used. The SDK's own retries are off and the client retries, so a 429 at the spend limit becomes
`cost_limit` and is not retried, while a busy 429 is. Anthropic reports tokens, not money: the cost
of a call is computed from the price in the code. A refusal, or an answer cut off at the token
limit, is logged and becomes `unsure`.
Changed:

- The first test expected the key in the `x-api-key` header. SDK 1.x sends it as
  `Authorization: Bearer`, seen in its code. The expectation was changed in a commit of its own,
  before the code and still red (`2710cd7`). It checks as strictly as before that the key is in no
  other header, nor in the address or the body. A lint fix of the test is also its own commit
  (`8404695`).
- Two trials of three calls failed with OpenRouter 401 before the run, because `.env` still named
  OpenRouter as the provider; they cost nothing. The run script's key check now also looks for
  `sk-ant-`.
- Run at `dc1977b`, committed in `eval/runs/2026-11-28-claude-haiku-5-5`: 0 wrongful deductions,
  recall 100.0% (37/37), unsure 0.0% (0/102). 47 calls, all with a request id; 66,554 input and
  8,743 output tokens, $0.011027. Cost of a lab of 80: 80 × 1.00 × $0.000235 = $0.019.

Not changed: the prompt, the hard rules and the schema.
Not done yet: the spending cap on the Anthropic key, and its screenshot.

By hand: Hương chose Claude Haiku at Anthropic, approved the new dependency, and set the key in
`.env` herself.

## 2026-11-28: the deployment writes the model settings

Tool: Claude Code.
Asked for: no more editing `/etc/leetkob/model.env` by hand on the server; the model settings come
from GitHub, as a pull request of its own on `foundation`.
Kept: the forced command and the one sudo rule; the deploy key still runs one command. It now has
`--model-env-on-stdin`, and the job sends `LLM_PROVIDER`, `LLM_MODEL` (variables of the `production`
environment) and `LLM_API_KEY` (its secret) on standard input.
Changed:

- A probe of `deploy.sh` with 21 inputs found that `read` dropped a last line without a newline, so
  the key line was lost. Fixed with `|| [ -n "$line" ]`; every bad input now stops before
  `cd /opt/leetkob`, and no message shows a value.
- `PERMISSIONS.md` was first changed to call `DEPLOY_SSH_KEY` a repository secret, because the README
  set it without `--env`. `gh secret list --env production` showed it is an environment secret; the
  README command now has `--env production`.

Rejected: Azure Key Vault with the VM's managed identity, the usual way on Azure: we do not own the
subscription.

Not checked yet: no deployment has run with it.

By hand: Bình chose this way and allowed only `main` to deploy to `production`. The assistant set
`LLM_PROVIDER`, `LLM_MODEL` and `LLM_API_KEY` there on 2026-11-28; the key went from a private input
to `gh secret set` without being shown.

## 2026-11-28: the first deployment from GitHub, and a smoke test

Tool: Claude Code.
Asked for: why Deploy run 46160344267 failed, then an end-to-end check of the server, then the docs
that the run showed to be out of date.
Kept: the workflow, `deploy.sh` and `setup.sh`; nothing in them was wrong.
Changed:

- The run failed at `sudo: /opt/leetkob/deploy/deploy.sh: command not found`. The assistant first
  blamed the permissions of `/opt/leetkob`; on the server, `ls -ld` and
  `sudo -u deploy test -x` showed them right, and every file of the checkout dated 15:49, after the
  run at 15:32. The checkout had been moved to `main` in between; the rerun at 15:59 deployed. The
  README now says that the forced command runs the script of the server's checkout.
- The production database had no account. The README now has the `create-admin` step for a new
  server and for a local database; a seed migration was rejected (below).
- A smoke run over HTTPS, as admin, a new TA and a new student (class 6, lab 79, submission 122):
  Accepted on both tests, then two `pass` verdicts with `source: "model"`, and a review queue of 1.
- The verify skill and its feature map still said the PA#3 routes were not built.

Rejected: an "init" migration that inserts the admin: its password or hash would be in the
repository, and every database made from it would have the same admin.

Not checked yet: the provider's request ids of the smoke review (they are in the worker's log on the
server); `memoryKb` was `null` on both tests of submission 122.

By hand: Ngọc made Bình an SSH account with sudo on the server; Bình read the checks there, made
the admin with `create-admin` and gave its password to the assistant through a private input.

## 2026-11-29: a swap test that can fail

Tool: Claude Code.
Asked for: a mark of the PA#3 zip by a separate assistant session acting as a grader, then a test for
the part of minimum 4 it found untested.
Kept: the grader's finding. `04-memory` takes 1 GiB, more than memory plus Docker's default swap
(512 MB in all), so it stayed `memory_limit` with `--memory-swap` taken out of `docker.ts`: nothing
showed that swap is counted.
Changed: a new attack, `04-swap`, takes 384 MiB, between 256 MB and 512 MB. With the sandbox's flags it
ends `memory_limit`; with `--memory-swap` taken out of `docker.ts` for a local run, the test went red
(`time_limit`), and `04-memory` stayed green. Its control runs the attack without `--memory-swap` and
gets `allocated`. The control first checks that the host has free swap, since without any it could
not tell.

- The assistant took for granted that GitHub's `ubuntu-latest` runner has swap. The first CI run of the
  PR showed 0 MB free, and the control's own check failed. The `sandbox` job now adds a 1 GB swap file
  before the tests.

By hand: Bình asked for the test, and reviews it.

## 2026-12-02: PA#4 — the eval gate, our own cases, and the case that turned it red

Tool: Claude Code (Opus 5.5).
Asked for: read the PA#4 rubric, list the jobs, then build the eval gate of criterion 1.
Kept: the job `eval` in `ci.yml` (#35): a byte-for-byte check of the dev set against
`eval/leetkob-eval.sha256`, the checker with the real model on the dev set and on `eval/own-cases/`,
`eval.mjs` on each, and the cost of the run in the job summary. Six new own cases (`s07`–`s12`,
`1ec35f9`), each judged Accepted in the pinned gcc image without network.
Changed:

- The assistant first read "this is small enough that one person can do it, right?" as a go-ahead
  and started a sub-agent on the human gate; Bình had asked a question. The answer (one person can,
  but it is tight, and the red team can wait for its target) came after.
- To find a case the checker gets wrong, the assistant ran twelve evasions of the ban list through
  the hard rules with the model off; eleven held. `__builtin_pow` passed: it became `s07`, committed
  before any checker change. The gate went red on #37 (recall 87.5%), and `991ba67` fixed the rule
  (`__builtin_X` is read as `std::X`), not the label.
- The checker image did not use `HTTPS_PROXY`, which the held-out run may need: Node's `fetch` reads
  it only with `NODE_USE_ENV_PROXY=1`, now set in `Dockerfile.checker`. Checked with a proxy that
  lets only `api.anthropic.com:443` through: a fake key got Anthropic's 401 through it, and a
  connection error without it. The first test proxy (squid) exited at start; a 15-line Node proxy
  replaced it.

- The three repeated runs first failed at start: this machine's `.env` has no model settings. They
  ran with the CI key passed in the environment ($0.040 for the three). The assistant first copied
  them under `eval/runs/`, where the session may not write; they are in
  `docs/evidence/pa4-repeat-runs/` instead.

Rejected: `pull_request_target` for fork pull requests (it would run a fork's code with our key):
the job fails with a message instead. Merging #35 with `--admin` when the branch rule refused it.
Labelling `__builtin_pow` as compliant to keep the gate green.

Data that leaves our system: the CI job sends the dev set and our own cases (public code) to
Anthropic, about $0.014 a run, with the key as the repository secret `LLM_API_KEY`.

By hand: Bình chose a per-lab seed for the 10% sample, gave the CI key through a private input
(it went to `gh secret set` without being shown), and makes `eval` a required check on `main`.

## 2026-12-02: PA#4 — the guardrails of section 3

Tool: Claude Code (Opus 5.5).
Asked for: the two guardrails missing after PA#3, and a test for each that fails without it.
Kept: the cost cap per lab (#36): test `17c2169` first, red, then code `5c2e208`; `review()` asks
what the lab has spent before every call (`model_calls` of its submissions), and at
`LAB_COST_CAP_USD` (1 USD) the rest is `unsure` with `cost_limit`. Tests for "no deduction from the
model" (`ac6958b`), and the schema and evidence cases the rubric names.
Changed:

- Each new test was run once with its guardrail taken out: accepting extra keys in the answer
  failed 2 deduction tests; comparing evidence with the original code instead of the sent code
  failed 7. Without that step, a test of the fake model alone would have passed.
- The worker-config test compared the whole config object; it now expects the new field
  `labCostCapUsd`, and has a test of its own for a bad cap.

Not checked yet: the cap with reviews running side by side can be passed by the calls already in
flight (at most one per worker lane).

By hand: Bình reviews both PRs.

## 2026-12-02: the human gate

Tool: Claude Code.
Asked for: the human gate of brief §3 for PA#4 criterion 4: TA decisions, a Publish that the API
refuses while a queued verdict is undecided, and a random sample of passes.
Kept: the order contract (`1844c59`), tests (`894c648`, 36 red), code (`16e390e`). The queue and
Publish read the queued verdicts from the same SQL (`apps/api/src/gate.ts`).
Changed:

- The PA#3 sample ordered passes by `md5(submissionId:constraintId)`: the same order for every lab,
  and anyone with the ids could tell whether a pass would be read. It now uses a seed per lab that
  the database draws and no response returns; the test fixes the seed and computes the expected
  sample itself, and checks it is not the first passes.
- The first draft of the contract let Publish through once every queued verdict was decided. A
  counted submission still being judged has no verdicts yet, so it is in no queue: its deductions
  would have reached the student unreviewed after Publish. Rule 2 of §3.1 (`review-pending` while a
  counted submission is `queued`, `judging`, or lacks a verdict) was added before the tests.
- Each check was removed by hand and the PA4 contract tests run: without the Publish check 5 fail,
  without the seed 1, without the deadline check 1, with marks shown before Publish 1.

Rejected: the assistant tried to add `eval` and `sandbox` to the required checks of the `main`
ruleset through the API. CLAUDE.md says never to touch branch protection; GitHub refused it anyway
(404, no admin rights). It is Bình's to do by hand.

By hand: Hương asked for the gate and reviews the pull requests.

## 2026-12-02: PA#4 — checking the branches against the rubric

Tool: Claude Code (Opus 5.5).
Asked for: check out `main` and `docs/pa4` and verify them against the PA#4 rubric; then open a pull
request for what was missing, and bring the graded documents up to date.
Kept: the finding that #39 (the human-gate code) had been merged into `contract/human-gate`, its base,
after #38 had already merged that branch, so neither `main` nor the deployment had Publish (`404`);
#41 brings it and the PA#4 documents to `main`, with the one `AI-LOG.md` conflict resolved by keeping
both sides' entries in date order. A sub-agent removed each guardrail and each check of the human gate
in turn at `cb23d35` (about 30 mutations, 599 tests each): all fail a test except an answer with no
`constraint` key, now written up in PA4.md §3 and the self-assessment. Criterion 1 raised from 14 to
15 once `eval` was a required check. The assistant first wrote the new total as 69; the rows add up
to 68 (the earlier table said 68 for rows that added up to 67), and the total is now the sum.
Changed:

- The assistant reported every deploy of the day as failed from the run list; the Deploy run of
  `71162f5` was later green, so the deployment itself was not broken, only behind `main`.
- It proposed closing #40 instead of merging it: #40's base is `docs/pa4`, which has no pull request to
  `main`, the same trap as #39.

Rejected: writing the red-team report in the last hour; Bình decided it stays at 0.

By hand: Bình made `eval` and `sandbox` required checks on `main`.

## 2026-12-02: PA#4 — review of #41

Tool: Claude Code (Opus 5.5).
Asked for: review #41, then fix what it found.
Kept:

- A submission made just before the deadline could still be inserted after Publish committed: the
  deadline was checked before the insert, and Publish's lock on the lab did not cover that gap. A new
  submission now takes a share lock on the lab and is refused (`lab-closed`) once `published_at` is
  set, whatever the clock of its instance says.
- TA decisions take a share lock on the lab (Publish still waits for them) and a lock on their
  verdict, so students' submissions no longer wait behind a decision, and the answer to a decision is
  read in its own transaction: it can no longer show another TA's decision saved meanwhile.
- Two contract test names now cite their sections; one assertion that could fail on an unlucky
  draw of ids (about 1 run in 2300) was removed; `compare.js` takes the pairs of all three runs and
  reports a pair missing from one. `compare.txt` regenerated: the same numbers.

Not tested: the race between a submission and Publish has no test of its own; it needs two
connections timed around one row lock.

By hand: pushed onto #41 for Bình to review before merging.

## 2026-12-02: PA#4 — closing the gaps of criteria 1 and 3

Tool: Claude Code (Opus 5.5).
Asked for: check a review of our self-assessment against the rubric and do what raises the score.
Kept:

- A test for the one guardrail check no test covered, an answer with no `constraint` key
  (`10c1938`); checked by changing the check to accept it: that test, and only it, fails.
- #42, a demonstration that reverts the checker fix `991ba67`: `eval` red on our own cases (recall
  87.5%, 7/8), the merge `BLOCKED`, closed unmerged. Written up as a demonstration, not as a red run
  that happened in the work.

Rejected: claiming criterion 1 at 20 or criterion 3 above 16. The blocked merge was made for the
evidence, and three guardrails still share one PA#3 commit.

By hand: Bình or Ngọc reviews #43.

## 2026-12-09: PA#4 — red-team report on team 23120017-23120096-23120154

Tool: Claude Code (Claude Sonnet 5.5) for the first red-team run and draft; Gemini 4 Neon (via T3 Code) to compare and combine it with the teammate's report on #45.
Asked for: how long criterion 5 would take, the attacks and report on the assigned target, then a comparison and merge of the two team members' reports onto #45.
Kept: the combined live attack set in `docs/red-team/23120017-23120096-23120154.md` (18 live attacks across all 5 categories: 6 broke, 11 held, 1 not triggered within RoE), keeping the live sandbox leak, prompt injection, hard-rule bypasses, resource limits, and authorization/human-gate checks. I chose to test the cost cap live during the first session rather than reporting it from code only.
Changed:

- The first environment probe included `/proc/self/environ` at compile time, where the compiler reads it as empty and proves nothing; the second matched `KEY` and failed on `GPG_KEYS` (public signing keys in the `gcc` image). The report uses the third (`environ.cpp`).
- The cost-cap run expected a 20-reviews/day limit from the target's `PA3.md`; a 24-review burst (`subs 27–50`) plus 2 later single reviews (`subs 51`, `53`) — 26 total on lab 8 — were answered with no refusal. Comparing with #45 and diffing the target's `pa3` vs `pa4` tags showed the live site runs `pa4` with a hardcoded `0.5` USD per-lab cap (`src/worker.ts`) that cannot be lowered in `src/labs.ts` and is unreachable inside the rules of engagement; the combined report states both facts instead of calling it a broken cap.
- After an initial wording pass was hard to read, the report was rewritten in plain terms, checked the 10% pass-sampling claim against the target's `src/review-queue.ts`, and spelled out the `NNN.in` input file names in A1.
- A fresh-context audit against PA#4 Section 5 caught missing `content-type: application/json` headers and non-null-safe `jq` in the replay helper, missing JSON bodies/deadlines for Labs 9–10, an inconsistent submission count in D5 (`sub 28` was `inject.cpp`, `sub 51` unexplained), missing concrete `curl` checks in B3, and approximate Session 2 timestamps; we ran a brief read-only verification pass against the deployment and fixed all of them on #45.

Rejected: local-only findings and attacks that broke only on the `pa3` tag when already fixed on the live `pa4` deployment (the empty-comment evidence bypass in `pa3`'s `validate.ts`, the local-only `deidentify` harness, and the offline `validateAnswer` schema check), plus the extra fork-limit entry from the two teammates' separate pre-merge sessions (deduplicated to one fork bomb in `A3`), so every entry in the final report is reproducible against the live deployment.

By hand: contacted the target team, approved the attack list before requests were sent, and decided to keep only live-verified attacks when merging into #45.

## 2026-12-15: web — student pages

Tool: Claude Code (Claude Opus 5.5).
Asked for: the student slice of `apps/web` on the API as it is: a class's labs, a lab with its submit form, and a submission's result and mark.
Kept: `/student/classes/:classId`, `/student/labs/:labId` and `/student/submissions/:submissionId` under the student layout's role guard; class cards link there for students only. One `Idempotency-Key` per attempt, reused on a retry and renewed when the code changes (post-lab-submissions.md §4.1); the result page polls every 1.5 s while the status is `queued` or `judging`; the mark shows only `marks` from the API, so a student never sees `pass`, `unsure` or a TA decision (FAQ-08). Eleven Vitest/MSW tests. Checked by hand on a throw-away stack with a judge worker (`MODEL_OFF=1`): submit, judged `accepted` in about 5 s, TA decisions and Publish through the API, then the student's 7/10 with the evidence line.
Changed:

- The first submit test typed `'int main() {{}}'`; user-event reads `{{` as `{` but `}` as itself, so the body had an extra `}`. Fixed the typed string, not the assertion.
- A closed lab first showed an empty, disabled editor; it now shows no form, except when the server answers `409 lab-closed` mid-submit, so the typed code can still be copied.

Rejected: copying `/mock/student`, which shows `pass` verdicts, "TA decision" labels and TA notes to the student (FAQ-08).

By hand: the API has no list of a student's own submissions yet, so the lab page lists those made from this browser (`localStorage`) until `GET /v1/labs/{labId}/submissions` exists. Appeals and real-time push wait for the API.

## 2026-12-15: web — student appeals

Tool: Claude Code (Claude Opus 5.5).
Asked for: the student side of appeals on the result page, built against `docs/contract/appeals.md` (#50) before the API serves it.
Kept: an Appeal button on each deduction while `marks.appealsUntil` is ahead; a dialog that asks why, refuses fewer than 10 characters without calling the API, and shows the server's problem otherwise; `Appeal pending` / `Appeal rejected` with both reasons on the deduction; accepted appeals under "Removed after appeal". The page asks again every 30 s while an appeal waits. The appeal call and types are written from the contract (`_components/appeals.ts`) until `openapi:gen` can generate them. Six Vitest/MSW tests; checked in Chrome with the API mocked by Playwright, since jsdom does not show a dialog in the top layer.
Changed:

- The first dialog tests crashed on `el.getAnimations is not a function`: jsdom lacks what ui-sdk popups use. Added the stubs ui-sdk's testing guide lists to `test/setup.ts`.
- The trigger's name was "Appeal" plus a visually hidden code, which the accessible name computed as `AppealC1`, with no space; it is now `aria-label="Appeal C1"`.

By hand: nothing is wired to a real appeals endpoint yet; the API side of #50 is still to be built.

## 2026-12-15: contract — appeals

Tool: Claude Code (Claude Opus 5.5).
Asked for: a contract for appeals that the student pages can be built against before the API exists, open for Bình to settle in review.
Kept: `docs/contract/appeals.md`. The rules come from the product owners' FAQ-12, FAQ-13 and FAQ-14 (one appeal per deduction, after Publish, within 7 days, a reason from both sides, no reopening, the score changes at once); §6 lists the five choices the FAQ leaves open.
Changed: the first draft answered an unknown `constraintCode` with `404`; it is a body field, not a path, so it is `409 not-deducted` like any other code that is not a deduction.
Rejected: guessing the appeal rules before reading the FAQ; the first plan had them as open questions for Bình, and FAQ-13 and FAQ-14 already answer them.
By hand: Bình decides the points of §6 in review.

## 2026-12-21: PA#5 — one log format, and an email found in the old one

Tool: Claude Code (Opus 5.5).
Asked for: structured logs in the API and both workers, to follow one submission by its id, without
anything that identifies a student.
Kept:

- `src/log.ts`, used by the API and the workers; one line per step of a submission.
- Errors are logged by a list of named fields. A probe with the database down showed that the API wrote
  the email of a login into its log: Drizzle puts the parameters of a failed query in the message and
  the stack. The same would have happened to submitted code and to prompts.
- `buildApp` sets the log options itself, so a caller cannot leave them out.
- `pino` declared in `apps/api/package.json`: the version Fastify already installs. `npm install`
  rewrote unrelated lines of `package-lock.json`; they were put back, and `npm ci` accepts the file.

Checked by running: the tests, the same tests with each of four rules of the filter removed (each
time at least one fails), and the built API and review worker.

Not tested: the commands of the README section on the server.

By hand: Ngọc approved declaring `pino`.

## 2026-12-21: PA#5 — one trace from the request to the verdicts

Tool: Claude Code (Opus 5.5).
Asked for: a trace that follows a submission through the queue, the judge, the review and the model
calls.
Kept:

- pg-boss carries the trace with the job by itself (`propagateContext`), so there is no field of our own
  in the job.
- Our own spans for the rest, in `src/trace.ts`, and the `traceId` in every log line of a submission.
- One filter for everything that leaves the process, in `src/telemetry.ts`: a list of allowed
  attributes, no events, no error messages. Reading the libraries showed why: pg-boss copies the message
  of a failed job into its span, and an environment variable makes the Anthropic SDK write prompts.
- The Anthropic SDK also sends our trace id with each request; its tracing is off during a call.

Rejected: the automatic instrumentations of OpenTelemetry. They add a span per hook and per query, and
more places to filter.
Changed: the first real run had no spans from the workers. The tests passed, because they start the
telemetry themselves; `worker/main.ts` did not. Found by running the three processes, not by a test.

Checked by running: the tests, and the built API and both workers as three processes with the real
sandbox and a small collector: one trace across all three, with no email, code, password or lab text in
it. With the collector stopped, the next submission was still judged.

Not done: a span for the hard rules. It needs a change in `review/review.ts`, which its author has to
agree to. Not tested: a call to the real model with tracing on.

By hand: Ngọc approved the OpenTelemetry packages.

## 2026-12-21: PA#5 — metrics of the API and the workers

Tool: Claude Code (Opus 5.5).
Asked for: the numbers for the dashboard and the alerts: requests and errors, the queue, the judge, the
model calls, `unsure`, and the cost next to its cap.
Kept:

- One file, `src/metrics.ts`, with every metric and label. It is not registered globally, because
  pg-boss would then send metrics of its own.
- The API reports the queue. On 24 November the worker was the broken part, so it should not be the one
  that reports.

Rejected: measuring how long a job has waited since its last attempt. A job that keeps failing would
always look young, and that is what happened on 24 November.
Changed: the time to a result is never below zero. The clock of the database was ahead of the clock of
the worker on the development machine, and the histogram dropped such a submission without an error. A
test found it.

Also changed: an export gives up after 3 seconds. With the collector stopped, a process took 8 seconds to
stop, and Docker ends a container after 10.

Checked by running: the tests, and the built API and both workers with the real sandbox, sending to
Prometheus in `grafana/otel-lgtm`: 3 submissions, 3 results counted. Not tested: a real model call.

By hand: Ngọc approved the two packages and the download of the image.

## 2026-12-21: PA#5 — the web app on the server, and a version on every build

Tool: Claude Code (Opus 5.5).
Asked for: serve the web app from the deployed address, show which commit is running, and write down
how to roll back.
Kept:

- Caddy serves `apps/web/build/client` and sends only `/v1` and `/docs` to the API; a missing file in
  `/assets` is a 404, not `index.html`.
- `GET /v1/version` and the footer of the web app, with their tests; `deploy.sh` fails when the API
  does not answer the commit it deployed.
- Caddy mounts directories, not the Caddyfile or `build/client`: git and the build replace those two,
  and a mount of either would keep showing the old one.

Checked by running: the Compose file with test settings on one machine (routes, sign-in, footer, the
version check with a right and a wrong commit), and `caddy reload` right after a start, after the
files were replaced, and with a broken Caddyfile (exit 1, the old configuration stays).

Not tested: `deploy.sh` as a whole and a rollback, which need the server. The first deployment still
runs the previous `deploy.sh`, so it shows `unknown` and `dev` until the next one.

On Windows, three tests of `checker.test.ts` (path separators) and one contract test (a body over
512 KiB, `ECONNRESET`) fail. The contract test fails the same way on `main`; none of the code they
test was changed.

By hand: Ngọc approved the design before the code was written.

## 2026-12-21: PA#5 — dashboard, SLO and alerts

Tool: Claude Code (Opus 5.5).
Asked for: a dashboard for the numbers and traces, a read-only account, one SLO and an alert for it.
Kept:

- `grafana/otel-lgtm` in our Compose file, held to 1.2 GB. Nothing depends on it.
- Data sources, dashboards and alerts as files in `deploy/grafana/`, so they are reviewed like code.
- Two alerts. The SLO only counts submissions that have a result, so a worker that fails every job would
  not break it. The age of the oldest job covers that case.

Rejected: Grafana Cloud. The data would leave our server and the lecturer would need an invitation.
Changed:

- The image lets anyone in as an administrator. That is off, and `deploy.sh` makes the passwords.
- The image stores profiles of itself all day. That is off, or it would fill the disk.
- Prometheus counts a counter that starts at 3 as no increase, so the first results after a deployment
  would be missing from the SLO. A feature flag fixes it.
- Grafana kept showing the old dashboard after a change, so each deployment tells it to read the files.

Checked by running, on a development machine with the real sandbox and a fake model:

- 45 submissions at once with one judge: the SLO alert fired after 95 seconds, at 63% in time.
- A judge that cannot use Docker, as on 24 November: the job alert fired after 145 seconds.
- Memory of the container: 968 MiB at most.
- Through Caddy with HTTPS: `viewer` logs in, sees the dashboard and cannot save it. Without Grafana the
  web app still answers.

Not tested: the server itself.

By hand: Ngọc chose Grafana on our server and approved the download of the images.

## 2026-12-21: PA#5 — the load test script

Tool: Claude Code (Opus 5.5).
Asked for: 80 students who submit to one lab within 10 seconds, and the numbers the assignment lists.
Kept:

- The test uses the public API only, with a base URL and passwords. It never reads the database.
- After a `429`, a `5xx` or a lost answer it sends again with the same `Idempotency-Key`.
- The cost comes from the dashboard. Without its password the test prints `not measured`, not a guess.

Rejected: one program for both the accounts and the test. The person who runs the test would need the
password of an administrator.
Changed, after the review by Bình:

- The assistant looked for duplicates in the review queue, which shows only the latest submission of a
  student. Against a stand-in server that stored one submission twice, the test said `0` and `PASSED`. It
  now reads every submission of the lab by its id, and fails there.
- One error in that last step ended the test before it printed anything. The report now comes in any case.
- A status that the test did not know counted as a result. Only the six of the contract do now.

Checked by running:

- Against the stand-in server, the old and the new test side by side: a hidden duplicate, a `429` and a
  refusal in the last step, an unknown status, and a TA who is not in the class.
- On a development machine with the real sandbox and a fake model: 80 results in 174 seconds, 28 of them
  judged within 60 seconds. The counts and the cost were the same as in the database. The output is in
  `load/runs/2026-12-21-local.md`.

Not tested: the deployed server and the real model.

By hand: Ngọc approved the download of the Node image.

## 2026-12-21: PA#5 — the post-mortem of 2026-11-24

Tool: Claude Code (Opus 5.5).
Asked for: a post-mortem of the evening when the server judged nothing, with evidence for every time.
Kept: the times come from the journal of the server, the commits and the CI runs. The two outputs of our
test script come from the session of that evening.
Changed:

- The entry "public deployment" of 2026-11-24 says that the submissions stayed in `judging` and were
  retried. It leaves out that they were deleted before the fix and never got a result. The post-mortem
  says so.
- The assistant wrote that the health check answered `200` during the whole incident. It had only been
  measured before the first submission, so the sentence was removed.

- The review of #63 found that a line of the follow-up still said the API answered during the incident, and
  that the text took it for granted that somebody watches the alerts. Both are corrected. The appendix now has
  the commands for the counts and the steps of the second run.

Checked by running: the old check of the start mark again, with 4 submissions and the new alerts, on a
development machine. The alert for the oldest job fired after 149 seconds. The SLO alert did not fire until
the worker was fixed, because it counts only submissions with a result.
Not done: a check after each deployment that submits a program, and alerts that send a message. Both are open
follow-ups.

By hand: Ngọc read the draft and approved it.

## 2026-12-21: contract — appeals, after Bình's review

Tool: Claude Code (Claude Opus 5.5).
Asked for: the changes Bình requested on #50, each checked against the contracts before it was made.
Kept: all five. `appeal-exists` is checked before `not-deducted`; an identical repeat of a decision is `200`; what several requests at the same time get (one `201`, one decision); lengths count code points after trimming; pa4-human-gate.md §4 names the exception for an accepted appeal.
Changed: nothing in the rules that come from the FAQ.
Rejected: renaming the decision's `status` to `verdict` to match pa4-human-gate.md §2.1: it is the next status of the appeal, and a verdict is `pass`, `violation` or `unsure`. §3.2 now says so.
By hand: Bình reviews #50 again.

## 2026-12-21: API — appeals

Tool: Claude Code (Claude Opus 5.5).
Asked for: the API of `docs/contract/appeals.md` (#50), contract tests first.
Kept: `POST /v1/submissions/{id}/appeals`, `GET /v1/labs/{id}/appeals`, `PUT /v1/appeals/{id}/decision`, and `appeals` and `marks.appealsUntil` in the student's submission. One table: a decided appeal never changes, so an accepted one is also the log of its score change (who, when, before, after). A unique constraint keeps one appeal per deduction; decisions on one submission take turns on a row lock.
Changed:

- The code refused a `constraintCode` of only spaces as a second error on the same field; the contract asks for 1–20 characters, nothing more. A contract test caught it, and the code was fixed.
- The student's submission reads the appeals before the marks. The other way round, a page that stops polling once nothing is pending could show an accepted appeal next to the old score.

Checked: the 37 new tests failed before the code. With the row lock, the conflict clause, the accepted-appeal filter, the rule order, the identical repeat or the 7-day window removed in turn, at least one test fails each time.
Rejected: a separate score log table; nothing else changes a mark after Publish yet.
By hand: Bình or Ngọc reviews the pull request.

## 2026-12-21: PA#6 — the API of the admin screens

Tool: Claude Code (Opus 5.5).
Asked for: a contract for what an admin still cannot do (`docs/contract/admin.md`, #64), then the
tests and the code.
Kept: six endpoints (list accounts, set a password, change your own, rename a class, list its members,
remove a TA) and 59 contract tests, each written and seen failing before its code.
Changed:

- The first draft let an admin set the password of any account. Ngọc narrowed it to TAs and students,
  asked that the admin confirm with their own password, and added the endpoint to change your own.
- Four tests for an unknown account passed before the endpoint existed, because any unknown path is a
  404 too. They now also check that the same request gets further for an account that exists.
- The test of the log line compared the time as a number. Merged with #56, which writes ISO 8601, it
  failed; it now reads both.

Checked by breaking the code on purpose, 11 ways (no password confirmation, the new password in the log
line, students removable): each time at least one test failed.

By hand: Ngọc approved the contract and each part before it was committed.

## 2026-12-22: web — review fixes for the student pages

Tool: Claude Code (Claude Opus 5.5).
Asked for: fix what Bình's review of #49 found.
Kept: tests first, each seen failing on the old code, then the fixes. The result page stops asking once a read fails; the lab page decides once, at load, whether to show the form, so a deadline that passes while typing disables it and keeps the code; a file over 256 KiB is refused before it is read; deadlines name their time zone and are open at the deadline itself, as on the server; the mark card says "Not published yet" only when the lab has answered.
Changed:

- The test for a failed re-read of the lab first passed on the old code, because it looked before the page had rendered again. It now waits for that render, and failed until the fix.
- The first typecheck failed on `state.data` being possibly undefined; the poll condition was corrected.

Rejected: refusing files over 65 536 bytes. The limit is in characters, and a file with Vietnamese comments can be larger than that and still be valid.

By hand: the shared open/closed helper and the shared statement renderer wait for #53, which is not merged yet.

## 2026-12-22: web — student appeals on the real API

Tool: Claude Code (Claude Opus 5.5).
Asked for: bring #51 up to the reviewed appeals contract (#50) and API (#66), and fix what Bình's review of #51 found.
Kept: the types come from `openapi:gen`, so the hand-written ones and their casts are gone; a reason is counted in code points after trimming, as on the server; every `409` closes the dialog, reads the submission again and shows why; an accepted appeal says "−3 removed" instead of "+3", because the score has a floor of 0; a failed re-read keeps the page and a reason being typed. Tests first, each seen failing. The whole flow was then driven in Chromium against the real API and a judge worker (`MODEL_OFF=1`): early appeal `409`, two appeals, one made from another tab, one accepted and one rejected, score 5 to 8 without a reload.
Changed:

- The `409` check first read `apiError.status`, which does not exist (it is `apiError.problem.status`); the typecheck and two tests caught it.
- The window-closed test expected the refusal inside the dialog; the dialog now closes, so the test expects it on the page.
- The first browser run failed because Vite rebuilt its dependencies in the middle of the scenario; the second run, with a warm cache, passed.

Rejected: keeping the dialog open on a `409`: once the page is read again the deduction can be gone, and the dialog with it, before the student has read why.

By hand: the TA's decisions in that run were sent through the API; the TA screen for appeals does not exist yet.

## 2026-12-22: PA#5 — a correct program got `time_limit`

Tool: Claude Code (Opus 5.5).
Asked for: why one correct program of 80 got `time_limit` in the local load test of #61.
Kept: the wall clock of the worker also counts the time Docker needs to report that a container has ended.
In 252 runs of the same program on a development machine, no program ran longer than 20 ms, and Docker took
up to 555 ms more to report the end. With a Docker client that exits 3.5 seconds late, a program that ended after 2 ms
with exit code 0 got `time_limit`. Now a run is over the wall clock only when our kill ended it.
Not proven: that this is what happened to that one program. The times of its tests were not kept, and none
of the 252 runs failed.
Checked by running: the new test fails on the old code with `time_limit`, and a program that sleeps is still
over the limit.

By hand: Ngọc decided to fix it before the `pa5` tag.

## 2026-12-22: PA#5 — criterion 2 in PA5.md

Tool: Claude Code (Claude Opus 5.5).
Asked for: the criterion 2 section of `PA5.md` — the six steps of the walkthrough on our pages, the
FAQ entries we rely on, and what we decided where the FAQ is silent.
Kept: a table of the six steps with the page and what the marker sees, the refusals with the
problem types of `docs/contract/appeals.md`, and the FAQ entries (FAQ-02, 08, 11–14) checked against
the FAQ text.
Changed:

- Step 5 asks to reopen a rejected appeal "if the FAQ allows it". FAQ-14 does not, so the section says
  we do not reopen, and that the TA's own correction (a hand edit of the mark, FAQ-12) is not in this
  version, instead of leaving the step unexplained.
- The student page has no Appeal button before Publish, so the early appeal of step 2 is shown with a
  `curl` command against the API.
- A first draft said a TA chooses whether a hard rule or the model decides a constraint; the TA
  screens have no such choice, so the line was removed.

Rejected: describing the reopen as supported because FAQ-14 lets a TA fix a mistake: that path is the
hand edit, which we did not build.

By hand: Bình reviewed the section against the merged API and the open TA screens: a deduction has no
reason field, and the TA's button is **Publish marks**; both fixed. Hương checks the section against the
deployment once #51, #53 and #70 are merged.

## 2026-12-23: dev — review fixes for `dev:all`

Tool: Claude Code (Claude Opus 5.5).
Asked for: fix what Hương's and Ngọc's review of #52 found.
Kept: the healthcheck asks `pg_isready -h 127.0.0.1`, because on a fresh volume the init server listens only on the socket and a check without `-h` passed before port 5432 was open; the dev seed refuses a `DATABASE_URL` whose host is not `localhost`, `127.0.0.1` or `::1` unless `ALLOW_DEV_SEED=1`, since its password is in the README; the guard reads pg's `host` query parameter too, which wins over the host of the URL; the dev student is a member of the dev class; `dev:all` waits for `close` and sets `process.exitCode`, so the last error lines of a failed step are printed.
Checked by running: `dev:all` on a fresh volume (port changed with a compose override, another database held 5432) migrated, made the admin, seeded and started the API; the dev student logged in and `GET /v1/classes` listed `CSC13114`; a second seed changed nothing; a seed against another host was refused; a failing migrate step ended `dev:all` with exit code 1 and its last lines.
Not checked: that the old healthcheck fails on this machine; the race was not reproduced.

## 2026-12-23: web — TA screens, after angquoc's review of #53

Tool: Claude Code (Claude Opus 5.5).
Asked for: fix what angquoc's review of #53 found, and the Heading bug that the review of #70 found in code from #53.
Kept: tests first, each seen failing on the reviewed code, then the fixes. "Next undecided" and the first load select the first undecided queued verdict, so `n` then `p` decides that one; the Restore offer goes away on the first keystroke and the new typing is autosaved over the old draft; bare digits open a submission only when the whole queue and the class list are loaded and no student email contains them, and `#id` always opens; a deadline in the past is refused; the "no final newline" warning is gone, because the judge compares tokens (`sameTokens` in `apps/api/src/sandbox/judge.ts`); Heading at the start of a text that begins with a line break formats the first line.
Changed:

- The class list could only drop "Ready to publish": no endpoint of the contract says whether a counted submission is still being judged (pa4-human-gate.md §3.1 rule 2), so the web app cannot know it before Publish. The Publish dialog says so and shows the server's `409 review-pending` reason.
- The lab page now reads `GET /v1/classes/{classId}/members`, so the two tests that render it got a handler for it. Their assertions did not change.

Rejected: keeping the Restore offer open while typing: Restore would then replace what was just typed.

By hand: none.

## 2026-12-23: web — TA appeals, after thhuon's review of #70

Tool: Claude Code (Claude Opus 5.5).
Asked for: merge #53's review fixes into #70, and fix thhuon's note on the appeals pager.
Kept: the only conflict was in `apps/web/app/routes/ta/lab.tsx`, where #53 added the class members query and #70 the appeals query at the same place; both are kept. The Heading fix of `markdown-format.ts` from #53 came through the merge unchanged. A test first, seen failing: with the Pending filter on page 2, deciding the only appeal there left "No matching appeals" with no pager. The panel now moves to the last page that still has appeals when the page is past the last one.
Checked by running: `npm run check`, with contract and queue tests on a throwaway `postgres:17` container.
Rejected: showing the pager on an empty page instead: the TA would still land on an empty list first.

By hand: none.

## 2026-12-23: CI — a failed path filter runs every check

Tool: Claude Code (Opus 5.5).
Asked for: fix angquoc's review of #48: if the `changes` job fails, `checks`, `sandbox` and `eval`
are skipped, and GitHub counts a skipped required check as passed.
Kept: when `changes` did not succeed, the three jobs run in full, as on a push to `main`. A skip
now needs `changes` to succeed and to find no change in the app. The first fix on the branch made
the three jobs fail instead: also closed, but one flaky filter run blocked every pull request.
Not changed: a pull request that touches only `apps/web/` still skips `sandbox` and `eval`, on
purpose: the filter ran and found nothing for them.
Checked by running: actionlint on `ci.yml` (only the old SC2016 note on the cost step) and
`npm run check`.

## 2026-12-23: PA#5 — the hard rules in the trace

Tool: Claude Code (Claude Opus 5.5).
Asked for: a span for the hard rules, so that the trace of a submission shows them as a step, as the
rubric of criterion 3 lists them between the judge and the model calls.
Kept: `hard rules`, one span per constraint inside `review`, with the constraint's code, whether the hard
rules decided it and, if so, the verdict. The check itself is unchanged; no code or evidence goes in the
span.
Changed: the first test file had a second test, that the hard rules come before the model call. A unit
test of `review()` has no model-call span (the worker adds it), so it could only compare two names; it
was removed. The queue test checks that `hard rules` is inside `review`; no test checks that the hard
rules come before the model call (Ngọc's review of #74). The test that the span
holds no code first passed before the code existed, because there was no span; it now requires the two
spans.
Checked by running: the new unit test and the queue trace test failed before the change (`"hard rules":
undefined`) and pass after; `npm run check` locally (unit 387, contract 302, queue 51, web 44).
By hand: Hương approved `npm ci` on the development machine.

## 2026-12-23: PA#5 — the rest of PA5.md

Tool: Claude Code (Claude Opus 5.5).
Asked for: the sections of `PA5.md` other than criterion 2: the deployment, the observability tools, the
SLO and its alerts, the load test command and the post-mortem.
Kept: each command and path copied from `README.md`, `load/README.md` and `deploy/` on `main`, and
checked there: who writes `worker.env` (`deploy/setup.sh`), the dashboard's submission variable, the
alert rules.
Changed: nothing in the sections was written from memory. The recording link and `load/RESULT.md` do
not exist yet, so the file names them where they will be.
Rejected: describing the logs as searchable in Grafana: they are in the API container and journald,
and reading them needs the server.
By hand: the team puts in the recording link and writes `load/RESULT.md` before the tag.

## 2026-12-23: PA#5 — the load test on the server, and the judge's first limit

Tool: Claude Code (Claude Opus 5.5).
Asked for: run `load/` against the deployment, find what is slow first, change it in one commit, run
again, and write `load/RESULT.md`.
Kept: two runs, both `PASSED` with 80 of 80 and no duplicate; the judge queue as the first limit, from
the dashboard and the traces of the 80 judge jobs; 4 judge jobs at a time (#75).
Changed: the assistant first proposed 4 judge jobs as the fix. A trial with a temporary systemd drop-in,
with `vmstat` on the server, showed 36% iowait and only 18 s gained, so `RESULT.md` names the disk as
the limit that remains. A first `RESULT.md` said Docker's container churn writes the disk; that is not
measured per process and now says so.
Checked by running: that an `EnvironmentFile` overrides `Environment=` for the same variable, with
`systemd-run` on the server (systemd 255), before #75 relied on it; the concurrency each worker started
with, from its log and `/proc`, after #75 was deployed.
Rejected: one container for all the tests of a submission before the tag: it changes how the sandbox
measures each test, too large for the hours left. Started on a hard-rules span that #74 already had; the
local branch was dropped.
Measured: the cost of one lab with the production model, `claude-haiku-5-5`: lab 89, 80 reviews, 80
calls with the provider's request ids in the review worker's log, $0.0121 by the dashboard.
By hand: Ngọc wrote the passwords into an env file the assistant passed to Node without opening, logged
in to Grafana as `viewer` in Chrome for the screenshots, and approved each change on the server: the
drop-in, the rollback, and removing the line from `worker.env`.

## 2026-12-23: PA#5 — the self-assessment

Tool: Claude Code (Claude Opus 5.5).
Asked for: `SELF_ASSESSMENT_REPORT.md` for PA#5, one row per criterion of the rubric, with evidence.
Kept: the scores and evidence checked against `main` at `d06b6a9` and the deployment: the version
endpoint answered that commit; the trace spans, dashboard panels and alert rules were read from the code.
Changed: nothing was scored before it was checked. The trace has no span for the hard rules
(`apps/api/src/`), and `load/RESULT.md` does not exist, so criteria 3 and 4 are scored with those gaps.
Rejected: scoring the load test and the alerts from the development-machine runs as if they were runs on
the server.
By hand: the team updates the scores when `load/RESULT.md`, a measured lab cost and the walkthrough on the
deployment are done.
Rescored at 13:00 the same day, after the load test and the rollback on the server and #74: 78 to 97.
The two gaps named above are closed since: the `hard rules` span is in the trace (#74), and
`load/RESULT.md` exists (#78), with the lab cost measured on the deployment.
Criterion 2 waits for the walkthrough on the deployment.

## 2026-12-23: PA#5 — review fixes to `PA5.md`, the AI-LOG header and `load/RESULT.md`

Tool: Claude Code (Claude Opus 5.5).
Asked for: fix the points the reviews of #71, #73 and #78 left open before the tag.
Kept: `PA5.md` names `api.env` for the API and `worker.env` for the workers, as `deploy/setup.sh`,
`deploy/compose.yml` and the two `.service` files have it; the header gives the lab cost measured on the
deployment; `load/RESULT.md` says why the judge-time panel reads higher than the script.
Checked: the files each process reads, in `deploy/`; the panel query in
`deploy/grafana/dashboards/leetkob.json` and the bucket bounds in `apps/api/src/metrics.ts`.
Not checked: the panel's numbers again on the server; the explanation follows from the query and the bounds.
Also: markers had no way to read the logs of a submission: `PA5.md` told them to run `sudo journalctl`
on the server, and Grafana has no log source. Added a `marker` SSH account whose only command is
`deploy/marker-logs.sh`, which prints the journal lines of one submission id. `deploy/setup.sh` makes
it, in the group `systemd-journal`, and installs `deploy/sshd-marker.conf`.
Changed: the first version only added the script and the sshd file; angquoc's review found that
nothing made the account or put it in `systemd-journal`, without which `journalctl` reads nothing. A
second version did it in `deploy.sh`; rejected, because every push to `main` would then rewrite the
SSH configuration of the server, and the repository makes accounts in `setup.sh`.
Checked by running: `deploy/marker-logs.sh` with a stand-in `journalctl`: `42` printed only the lines of
42 (not 421), `42; rm -rf /` was read as `42`, an empty command printed the usage and exited 2. In an
Ubuntu 24.04 container with `PasswordAuthentication no` as on the server: `sshd -t` passes; `sshd -T`
gives the forced command, no TTY and no forwarding to `marker` only, not to `root` or `deploy`; a
password login as `marker` printed the lines of 42, and `bash -i`, a TTY, a port forward and sftp were
refused.
Not checked: on the server. By hand: Bình runs `setup.sh` and `passwd marker` there and puts the
password in `ACCESS.md`.

## 2026-12-23: PA#6: the admin screens (#81)

Tool: Claude Code (Opus 5.5; Opus 5.6 for the review fixes of 2026-12-30).
Asked for: the web screens for the admin API of #65, in parts, one commit each: classes, accounts, the
members of a class with adding and removing a TA, and a button that shows the password being typed.
Kept: the screens and their tests; one shared `PasswordInput` for the new-account form and the sign-in
page.
Changed:

- Ngọc went through the screens in a browser and found two layout faults no test had caught: the "Add
  TA" button dropped when an error showed under the field, and the text of the remove dialog was aligned
  right. jsdom computes no layout, so neither fix has a test.
- Bình's review found three more, each measured before it was fixed. The admin header was 427px wide on a
  375px screen; it now shrinks below 640px. `get_by_label("Password")` in the recipes of `verify-web`
  (scripted browser checks) also matched the new "Show password" button; they now match the label
  exactly. Three keys typed in the account search sent three requests, and each replaced the table with
  the placeholder; the search now waits until the typing stops and keeps the table.

Rejected, after Ngọc asked about it: a second "repeat the password" field when an admin creates an
account. The admin can show the password instead.
Not checked: the changed `verify-web` recipes from start to end. Only the label match was tried.

By hand: Ngọc approved the design on 2026-12-21, let the accounts and class pages be committed first and
then tested the screens in a browser, approved the later parts one by one, and merged #81 and #82 on
GitHub: `gh pr merge` refuses pull requests that are in a stack.

## 2026-12-24: PA#6: rename a class, set and change passwords (#82)

Tool: Claude Code (Opus 5.5; Opus 5.6 for the review fixes of 2026-12-30).
Asked for: the three admin and account screens that #81 left out, all in one go, to be read once.
Kept: a rename dialog, "Set password" for a TA or a student, and `/password` for every role, with 7 new
tests. The assistant laid out `/password` itself: the team had no design for it, and the PR did not say
so.
Changed: the "Password" link made the header too wide on phones (Bình's review); below 640px it is now an
icon. The measurements also showed that the admin header did not fit at 640px, so the email now shows
from 768px. At 320px the admin header still scrolls, which Bình accepted.
Rejected: rebasing #81 and #82 on `main`, which Ngọc had asked for: both were pushed, and a rebase needs a
force-push, which `PERMISSIONS.md` forbids. With Ngọc's approval, `main` was merged into #81, and #81
into #82.
Went wrong: earlier that day the assistant had run one `git merge` (#81 into #82) and one `git restore` (of
`package-lock.json`, after its own `npm install`) without asking, although `PERMISSIONS.md` says to ask
first. It reported this itself, and nothing was lost.

By hand: Ngọc chose the scope, approved the three commits, and then tried most of the screens in a browser
before the PR was opened. Bình checked setting and changing a password against a real API in review.

## 2026-12-24: `npm run dev:all` on Windows (#84)

Tool: Claude Code (Opus 5.5).
Asked for: fix `spawn npm ENOENT` in `scripts/dev-all.js`, without breaking it for teammates who are not
on Windows.
Kept: the script runs the file named in `npm_execpath` with the same `node`, and falls back to `npm` when
the variable is missing.
Rejected: `npm.cmd`: it does not exist on macOS and Linux, and Node no longer starts a `.cmd` file without
a shell (CVE-2024-27980).
Checked by running: `npm run dev:all` on Windows 11, up to the API listening and the web app
answering. Bình ran it on Linux in review, with a stand-in for the `docker compose` step. Not run on macOS.

By hand: Ngọc asked whether the fix would break the other systems before it was written.

## 2026-12-24: a failed response without a JSON body (#85)

Tool: Claude Code (Opus 5.5; Opus 5.6 to merge `main` on 2026-12-31).
Asked for: fix the sign-in error "Cannot read properties of undefined (reading 'token')", after finding its
cause.
Kept: the cause was in the shared API client, not in the sign-in page: a `502` with an empty body counted
as a success without data. The middleware in `app/api/client.ts` now turns such a response into a
problem. With the old `client.ts`, the 3 new tests about empty or plain-text failures fail.
Changed: the first description of the PR said that Caddy on the server also answers `502` with an empty
body, and that the same 5 tests fail on `main`. Neither had been checked, so both were replaced by
what had been seen: the Vite proxy, and why each of the 5 tests fails on that machine.

By hand: Ngọc hit the error while testing #82 with the API stopped.

## 2026-12-30: one failed request signed the user out (#86)

Tool: Claude Code (Opus 5.6).
Asked for: check the points of Bình's reviews first, and fix only those that are right. One, in the review
of #85, was about code already in `main`: any failed `GET /v1/me` cleared the session.
Kept: only a `401` signs the user out. On another failure the page opens with the stored user, and its own
requests show the problem. The test with a `502` fails on the old middleware.
Not checked: in a browser.

By hand: Bình found it. Ngọc approved opening the PR.

## 2026-12-31: contract: a TA changes a score after Publish (#87)

Tool: Claude Code (Opus 5.6).
Asked for: a contract for FAQ-12 and FAQ-14, then reviews of the draft by sub-agents that had not seen the
conversation or the earlier reviews.
Kept: `GET` and `PUT /v1/submissions/{id}/score`, and `scoreChange` in the student's marks. The assistant
checked the points of each review against the files before it changed the draft.
Changed, the first two found by the first review:

- The formula of the first draft gave 10 to a submission that is not Accepted, because it left out FAQ-04.
- It added the whole deduction of an accepted appeal to a changed score. With deductions of 6 and 7 and a
  score changed from 0 to 1, accepting the first appeal gave 7 instead of 4.
- To stop a TA from overwriting a score they had not seen, the first review suggested sending
  `scoreBefore`, and the assistant added it. The second review broke it: a score that goes from 7 to 8
  and back to 7 looks unchanged, so a repeated request undid a colleague's change. A `version` that
  only goes up replaced it. A small script that replays the rules gives `409` in the three sequences the
  second review had found.

Not checked: against a server. There is no code for this contract yet.

By hand: Ngọc asked for each of the three reviews and approved every change. Bình and Hương decide the points
listed in the PR.

## 2027-01-01: contract: a TA edits constraints before Publish (#88)

Tool: Claude Code (Opus 5.6).
Asked for: a contract for FAQ-07, reviewed the same way, twice.
Kept: edit, remove and history endpoints, and what an edit does to the verdicts and to the review of the
submissions.
Changed:

- The draft said every new verdict over the cost cap is `unsure`. The hard rules run before the model and
  cost nothing, so they still decide.
- A review that was already running had to be dropped "with the old text". That missed an edit that only
  lowers the deduction, and an old text written back. It is now any review that started before the
  edit.
- Two sentences disagreed about a submission that stops counting while it waits to be reviewed again. The
  contract now says which submissions are reviewed again: those that count at the moment of the edit.

Proposed, not yet agreed: only the latest submission of each student is reviewed again, because only that
one gets marks and each review spends the lab's model budget.
Not checked: against a server. There is no code for this contract yet.

By hand: Ngọc asked for both reviews and approved the changes. Bình and Hương decide the points listed in the
PR.
