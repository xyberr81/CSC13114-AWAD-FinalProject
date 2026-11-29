# Self-assessment — PA#3

Submitted by:

- 23120024 — Nguyễn Thanh Bình
- 23120046 — Hồ Thùy Hương
- 23120061 — Nguyễn Thị Ánh Ngọc

Total we claim: 89 / 100

CI run of the `pa3` tag: the latest run in the list linked from PA3.md §2, with the jobs `checks` and
`sandbox`.

| Criterion                                  | Max | We claim | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------ | --: | -------: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. The flow, end to end, on the deployment |  15 |       14 | PA3.md §1: URL, accounts, walk-through in Swagger UI. Lab 87 in `PA3-CLASS-1`, submissions 141 (compliant), 142 (violating), 143 (injection), created through the API. TA 2 gets `404` on the lab and its queue, a student `403` on the queue (`docs/contract/pa3-api.md`, `test/contract/pa3.contract.test.ts`). Minus 1: the queue samples passes (FAQ-10), so not every (submission, constraint) pair is in it; the others open with `GET /v1/submissions/{id}/review`                                                                                              |
| 2. Queue and sandbox                       |  20 |       16 | `apps/api/test/sandbox/attacks/01-…09-*.cpp`, one attack per minimum, run by `attacks.test.ts`; `controls.test.ts` runs each attack with its limit removed and shows it gets through. Compiling in the sandbox (`10-compile-forever.cpp`, `09-include.cpp`). Queue: pg-boss, separate worker (`apps/api/src/worker/main.ts`); judged exactly once: `apps/api/test/queue/once.test.ts`. CI job `sandbox` on the tag. Minus 4: the "swap included" part of minimum 4 has no test that can fail, which puts the criterion in the 11–16 band; see "What we did not manage" |
| 3. Hard rules first                        |  15 |       14 | `apps/api/src/review/hard-rules.ts` on the web-tree-sitter C++ tree (`syntax.ts`, `scopes.ts`); traps in `apps/api/test/unit/hard-rules.test.ts` (own `sort` in a namespace, names in comments and strings, `<algorithm>` for `std::swap`, `using namespace std;` + `sort`). Checker image with `MODEL_OFF=1 --network none` on the dev set: 0 wrongful deductions, all 55 ban-list pairs decided. No model call for a ban list: `review.test.ts`, and the call log of the real run has 47 calls, all semantic                                                         |
| 4. The model judges semantic constraints   |  20 |       18 | `claude-haiku-5-5` at Anthropic (`apps/api/src/review/anthropic.ts`). Prompt: statement, one constraint, code without comments and with string words masked (`prompt.ts`, `prompt.test.ts`). Answer schema with no deduction (`limits.ts`). Committed run `eval/runs/2026-11-28-claude-haiku-5-5/`: predictions, `eval.txt`, `calls.jsonl` with 47 provider request ids, tokens, time, cost. Cost of a lab of 80: README §Model and cost, AI-LOG. Minus 2: identity removal is partial (below)                                                                         |
| 5. First limits, and the review queue      |  10 |        9 | Wrong schema → `unsure` and timeout → `unsure`, fake model, no network: `apps/api/test/unit/limits.test.ts`. Verdicts are stored only for the review queue (`GET /v1/labs/{labId}/review-queue`); no Publish action exists. The student's result has no verdict, citing FAQ-08 (PA3.md §1 step 5, `docs/contract/pa3-api.md`). Minus 1: the unsure reason is `timeout` for every failed call that is not a spend limit                                                                                                                                                 |
| 6. The checker command and a first eval    |  10 |       10 | README §Checker and PA3.md §3: command, `Dockerfile.checker`, `MODEL_OFF=1`. With the model off, the image writes 102 lines and `eval.mjs` exits 1. `eval/leetkob-eval/` is byte for byte `awad-leetkob-eval` at `552c811`. The three committed runs re-scored with the published `eval.mjs` give the numbers in PA3.md §4. Own cases: `eval/own-cases/`, 6 solutions, labelled and tagged, with a trap and injections                                                                                                                                                 |
| 7. Tests first, one part per commit        |   5 |        3 | Red tests before their code: `642d024` → `565cbb3` (comment stripping), `48645c1` → `b12dee0` (hard rules), `acafc5c` → `2ef7fdd` (limits), `041f3ae` → `168c19b` (sandbox), `3834e37` → `000d676` (queue). No test loosened in the commit that turned it green. Minus 2: see "What we did not manage" (commit times, commits made again)                                                                                                                                                                                                                              |
| 8. AI-LOG.md                               |   5 |        5 | `AI-LOG.md`: tool per part, real Changed / Rejected entries, e.g. the first system prompt that used `mergeSort` as its example (`39ad292`), the network attack that printed "connected" on a sandbox that blocked it (`bd70d03`), the answer schema that allowed any constraint id (`8a7f449`)                                                                                                                                                                                                                                                                         |

## What we did not manage

- **Commit times.** On 2026-11-24, from 22:48 to 22:51, three red tests and their code landed seconds
  apart (14 s between `feaaedb` and `6deb7c2`). The work was written first and committed in parts
  afterwards. Two more sets of commits were made again after the code existed (AI-LOG 2026-11-26,
  "the model in the worker"). We score criterion 7 at the level for mixed commits.
- **Swap is not tested on its own.** The memory attack passes without `--memory-swap`, since Docker's
  default swap is still below 1 GiB. Nothing shows that swap is counted, so minimum 4 has a part
  with no test that can fail.
- **Judged exactly once, in process.** `once.test.ts` stops and starts the worker inside the test
  process and fakes the judge; it does not kill the real worker process.
- **Identity removal is partial.** Comments and the words in string literals are removed, and 8-digit
  numbers in identifiers are masked. A function named after a student, or an ID written as a number,
  still reaches the model.
- **Unsure reasons.** A failed call that is not a spend limit (a 401, a network error) is recorded as
  `timeout`. There is no cost limit per lab yet (FAQ-09); only the provider's spend limit gives
  `cost_limit`.
- **The recording is 6 min 44 s**, over the 5 minutes asked for.
