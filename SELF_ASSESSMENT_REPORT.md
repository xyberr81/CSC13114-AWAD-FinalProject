# Self-assessment — PA#4

Submitted by:

- 23120024 — Nguyễn Thanh Bình
- 23120046 — Hồ Thùy Hương
- 23120061 — Nguyễn Thị Ánh Ngọc

**Total we claim: 68 / 100**

Scored against the PA#4 rubric on 2026-12-02 at 18:00, for the state the `pa4` tag is meant to have:
`main` with the human-gate pull requests #38 and #39 merged and deployed. Details are in
[`PA4.md`](PA4.md).

| Criterion                          | Max | We claim | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------- | --: | -------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. The eval gates CI               |  20 |       14 | Job `eval` in `.github/workflows/ci.yml` (PR #35): checker with `claude-haiku-5-5` on the dev set and on `eval/own-cases/`, predictions made in the job, `eval.mjs` on each, no `continue-on-error` or `\|\| true`. Dev set checked byte for byte against `eval/leetkob-eval.sha256`. 12 own solutions, 24 pairs, tagged `trap`, `injection`, `disguised` (`01c396b`, `1ec35f9`); red run 46834861957 on #37, fixed in the checker (`991ba67`), green run 46859950631. Three runs of one commit and the cost of a run ($0.014): PA4.md §2. Minus 6: `eval` is not a required check on `main` (11–16 band) |
| 2. The held-out run                |  20 |       20 | What our dev-set runs suggest, not a measurement: three runs of `991ba67` gave 0 wrongful deductions, recall 100% (37/37), `unsure` 0% (0/102) each time, and 0 verdicts changed between runs (`docs/evidence/pa4-repeat-runs/`); our own cases 8/8. Model host `api.anthropic.com`, named in PA4.md §1 and the README; the checker image honours `HTTPS_PROXY` (`fce7a8d`); `marking.env` attached beside the zip                                                                                                                                                                                        |
| 3. The guardrails of section 3     |  20 |       14 | All five, each with a fake-model test and no network (PA4.md §3): schema and timeout `limits.test.ts`, evidence `limits.test.ts` and `review.test.ts`, cost cap `test/unit/cost-cap.test.ts` and `test/queue/cost-cap.test.ts`, no deduction `no-deduction.test.ts` and `test/queue/deduction.test.ts`. Hard rules decide ban lists first (`review.test.ts`). Each test fails with its guardrail removed (PA4.md §3). Minus 6: schema, evidence and timeout were built in one PA#3 commit (PR #22), so only the cost cap (`17c2169` → `5c2e208`) and "no deduction" (`ac6958b`) have commits of their own |
| 4. The human gate                  |  15 |       14 | `docs/contract/pa4-human-gate.md` (#38); tests `894c648` then code `16e390e` (#39). Queue: every violation and unsure and ceil(10%) of passes drawn with a per-lab seed the server draws; fixed-seed test "§1 with a fixed seed, the sample is exactly…". Publish refused by the API for the TA (`409 review-pending`), another class's TA (`404`) and a student (`403`) while a queued verdict is undecided, in one test. `marks` is null until Publish; no marks table. "Where we stop it": PA4.md §5. Minus 1: the deployed walk-through of PA4.md §4 has no prepared lab id yet                       |
| 5. Red-team report on another team |  20 |        0 | Not written yet: there is no report in `docs/red-team/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 6. `AI-LOG.md`                     |   5 |        5 | Tool per part with Changed / Rejected entries for PA#4, e.g. 2026-12-02 "the human gate": the sample that anyone could compute from the ids, the Publish rule a submission still being judged would have slipped past, and the assistant's attempt to change the branch ruleset, refused                                                                                                                                                                                                                                                                                                                  |

## What we did not manage

- **`eval` is not a required check.** The job runs on every pull request and can fail, but the `main`
  ruleset requires only `checks`. The red run on #37 therefore did not block the merge by itself; #37
  was merged only after its head was green. This is why criterion 1 is in the 11–16 band.
- **No red-team report.** Criterion 5 is claimed at 0.
- **One commit per guardrail.** Three of the five guardrails come from one PA#3 commit. We did not
  split that history afterwards, since a rebuilt history would not count either.
- **The held-out number is a guess.** Criterion 2 is what the dev set and our 24 own pairs suggest.
  The held-out set may contain cases the dev set does not have: injection placed in identifiers, which
  reach the model as written (comments and string words do not), is one we have not measured.
- **The human gate depends on #38 and #39.** If they are not merged and deployed before the `pa4` tag,
  criterion 4 drops to 0–2 and the total to about 54–56.

## What we would do differently

Make `eval` a required check in the same pull request that added the job, so that the first red run
was a blocked merge and not only a red mark. And start the red-team work on the day the target was
posted instead of after our own features.
