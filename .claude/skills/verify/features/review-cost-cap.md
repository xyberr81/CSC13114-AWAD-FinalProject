# Review under the cost cap of a lab

A submission's semantic constraints go to the model only while the lab has spent less than
`LAB_COST_CAP_USD`. Past the cap the verdict is `unsure` with the reason `cost_limit`, no call is
made, the hard rules still decide ban lists, and the TA sees the reason. The deduction the TA sees is
always the one the TA set on the constraint (brief §3, guardrails 4 and 5; FAQ-09).

## Sub-features

- cap not reached: the model is called, the call is in `model_calls` with a request id
- cap reached: `unsure` / `cost_limit`, no new row in `model_calls`, ban list still `hard_rule`
- the TA sees `unsureReason: "cost_limit"` in `GET /v1/submissions/{id}/review` and the review queue
- the deduction shown is `lab_constraints.deduction`, whatever the model answered

## How to get to it (user POV)

A TA creates a lab with a ban-list and a semantic constraint; a student submits twice; the TA opens
each submission's review.

## Driving it with verify scripts

Preconditions: a run from `up.sh`; the sandbox image pulled (`npm run sandbox:pull`); a model key
(not from `.env`). `up.sh` starts no worker, so start one against the run's database, with a cap
smaller than one call (Haiku: about $0.0002 a call):

```bash
source "$R/env"
env -i PATH="$PATH" HOME="$HOME" DATABASE_URL="$DATABASE_URL" LLM_PROVIDER=anthropic \
  LLM_MODEL=claude-haiku-5-5 LLM_API_KEY="<key>" LAB_COST_CAP_USD=0.0001 WORKER_CONCURRENCY=1 \
  node --import tsx apps/api/src/worker/main.ts > "$R/worker.log" 2>&1 &
```

1. `cap-lab-create-201`: `POST /v1/classes/{classA}/labs` as `tokens.ta`, with the statement, tests
   and constraints of `eval/own-cases/problems/power-mod` (C1 ban list, deduction 2; C2 semantic,
   deduction 4).
2. `cap-submit-1-201`: `POST /v1/labs/{lab}/submissions` as `tokens.student` with
   `eval/own-cases/solutions/power-mod/s02.cpp`. Wait for two verdicts (`sql.sh`): C1 `pass`
   `hard_rule`, C2 from the model, one `model_calls` row with a `provider_request_id`.
3. `cap-submit-2b-201`: a second submission. Its C2 is `unsure`, `cost_limit`; `model_calls` still
   has one row.
4. `cap-ta-review-sub1-200`, `cap-ta-review-sub2-200`: `GET /v1/submissions/{id}/review` as
   `tokens.ta`: `unsureReason` `cost_limit` on submission 2's C2; deduction 4 on submission 1's C2.

## Gotchas

- Stop the worker before `down.sh`; it is not in the API's process group.
- `GET /v1/submissions/{id}/review` does not return the model's `explanation`, though it is stored
  (seen 2026-12-02; the PA#3 contract does not list it).
