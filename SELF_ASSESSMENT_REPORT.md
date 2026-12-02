# Self-assessment — PA#4

Submitted by:

- 23120024 — Nguyễn Thanh Bình
- 23120046 — Hồ Thùy Hương
- 23120061 — Nguyễn Thị Ánh Ngọc

**Total we claim: 72 / 100**

Scored against the PA#4 rubric on 2026-12-02 at 21:20, for the state the `pa4` tag is meant to have:
`main` with #41 merged (the human-gate code of #39 and these documents) and deployed. Details are in
[`PA4.md`](PA4.md).

| Criterion                          | Max | We claim | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------------------- | --: | -------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. The eval gates CI               |  20 |       17 | Job `eval` in `.github/workflows/ci.yml` (PR #35): checker with `claude-haiku-5-5` on the dev set and on `eval/own-cases/`, predictions made in the job, `eval.mjs` on each, no `continue-on-error` or `\|\| true`. Dev set checked byte for byte against `eval/leetkob-eval.sha256`. 12 own solutions, 24 pairs, tagged `trap`, `injection`, `disguised` (`01c396b`, `1ec35f9`); red run 46834861957 on #37, fixed in the checker (`991ba67`), green run 46859950631. Three runs of one commit and the cost of a run ($0.014): PA4.md §2. `eval`, `sandbox` and `checks` are required on `main` (`gh pr checks 41 --required`). Merge blocked by the gate: #42 reverted the checker fix `991ba67`; `eval` red (recall 87.5%, 7/8), `mergeStateStatus` BLOCKED, closed unmerged (PA4.md §2). Minus 3: #42 is a demonstration made for this, and #37, the real red run, came before `eval` was required |
| 2. The held-out run                |  20 |       20 | What our dev-set runs suggest, not a measurement: three runs of `991ba67` gave 0 wrongful deductions, recall 100% (37/37), `unsure` 0% (0/102) each time, and 0 verdicts changed between runs (`docs/evidence/pa4-repeat-runs/`); our own cases 8/8. Model host `api.anthropic.com`, named in PA4.md §1 and the README; the checker image honours `HTTPS_PROXY` (`fce7a8d`); `marking.env` attached beside the zip                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 3. The guardrails of section 3     |  20 |       16 | All five, each with a fake-model test and no network (PA4.md §3): schema and timeout `limits.test.ts`, evidence `limits.test.ts` and `review.test.ts`, cost cap `test/unit/cost-cap.test.ts` and `test/queue/cost-cap.test.ts`, no deduction `no-deduction.test.ts` and `test/queue/deduction.test.ts`. Hard rules decide ban lists first (`review.test.ts`). Each guardrail removed in turn, about 30 mutations against 599 tests (PA4.md §3): all fail a test; the one that did not, an answer with no `constraint` key, has a test since `10c1938`, which fails with that check removed. Minus 4: schema, evidence and timeout were built in one PA#3 commit (PR #22), so only the cost cap (`17c2169` → `5c2e208`) and "no deduction" (`ac6958b`) have commits of their own                                                                                                                        |
| 4. The human gate                  |  15 |       14 | `docs/contract/pa4-human-gate.md` (#38); tests `894c648` then code `16e390e` (#39, on `main` through #41). Queue: every violation and unsure and ceil(10%) of passes drawn with a per-lab seed the server draws; fixed-seed test "§1 with a fixed seed, the sample is exactly…". Publish refused by the API for the TA (`409 review-pending`), another class's TA (`404`) and a student (`403`) while a queued verdict is undecided, in one test. `marks` is null until Publish; no marks table, and no code path writes a mark. Each check of the gate removed in turn fails a contract test (PA4.md §3). "Where we stop it": PA4.md §5. Minus 1: the deployed walk-through of PA4.md §4 has no prepared lab id yet                                                                                                                                                                                   |
| 5. Red-team report on another team |  20 |        0 | Not written yet: there is no report in `docs/red-team/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 6. `AI-LOG.md`                     |   5 |        5 | Tool per part with Changed / Rejected entries for PA#4, e.g. 2026-12-02 "the human gate": the sample that anyone could compute from the ids, the Publish rule a submission still being judged would have slipped past, and the assistant's attempt to change the branch ruleset, refused                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

## What we did not manage

- **The blocked merge is a demonstration.** `eval` became a required check on `main` only on the
  evening of 2026-12-02, after #37 had gone red and been fixed. The blocked merge we link, #42, was
  made afterwards to show the gate working: it undoes the real fix of #37 and was closed unmerged.
- **One guardrail test came late.** An answer with no `constraint` key was rejected by the strict key
  check, but no test sent one until `10c1938`, on the evening of the deadline. A duplicate
  `constraint` key inside the model's JSON cannot be detected at all (`JSON.parse` keeps the last
  one).
- **No red-team report.** Criterion 5 is claimed at 0.
- **One commit per guardrail.** Three of the five guardrails come from one PA#3 commit. We did not
  split that history afterwards, since a rebuilt history would not count either.
- **The held-out number is a guess.** Criterion 2 is what the dev set and our 24 own pairs suggest.
  The held-out set may contain cases the dev set does not have: injection placed in identifiers, which
  reach the model as written (comments and string words do not), is one we have not measured.
- **The human gate reached `main` late.** #39 was merged into its base `contract/human-gate` after #38
  had already merged that branch, so its code was not on `main` and the deployment answered `404` to
  Publish until #41. If #41 is not merged and deployed before the `pa4` tag, criterion 4 drops to 0–2
  and the total to about 54–56.

## What we would do differently

Make `eval` a required check in the same pull request that added the job, so that the first red run
was a blocked merge and not only a red mark. Base every pull request of a stack on `main` once the one
below it merges, so that no merge lands on a branch nobody uses. And start the red-team work on the day the target was
posted instead of after our own features.
