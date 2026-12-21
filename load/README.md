# Load test

80 students submit to one lab within 10 seconds. The test follows every submission to its last verdict,
prints the numbers below, and exits with 1 when something is missing. It uses the public API only.

## Run it

```bash
docker build -t leetkob-load load
read -rsp 'load test password: ' LOADTEST_PASSWORD; echo
read -rsp 'password of the dashboard account viewer (or nothing): ' GRAFANA_PASSWORD; echo
export LOADTEST_PASSWORD GRAFANA_PASSWORD
docker run --rm -e BASE_URL=https://leetkob-awad.centralindia.cloudapp.azure.com \
  -e LOADTEST_PASSWORD -e GRAFANA_PASSWORD leetkob-load
```

Every run makes a new lab, so it can run any number of times. It calls the real model of the server, once
for each submission. It stops after 15 minutes at the latest.

## The accounts, once per server

`loadtest-ta@load.test` and `loadtest-01@load.test` to `loadtest-80@load.test`, in the class `LOADTEST`,
all with the same password of 8 to 200 characters. An administrator makes them:

```bash
read -rp 'admin email: ' ADMIN_EMAIL; read -rsp 'admin password: ' ADMIN_PASSWORD; echo
export ADMIN_EMAIL ADMIN_PASSWORD
docker run --rm -e BASE_URL=https://leetkob-awad.centralindia.cloudapp.azure.com \
  -e LOADTEST_PASSWORD -e ADMIN_EMAIL -e ADMIN_PASSWORD leetkob-load setup.js
```

Running it again changes nothing, the password of an existing account included.

## What the numbers mean

- `accepted by the API`: Submissions that got `201`. After a `429`, a `5xx` or no answer the test sends
  again with the same `Idempotency-Key`. Each such answer is counted under `errors while submitting`.
- `with a final result`: Judged and, when Accepted, with a verdict for both constraints.
- `duplicate submissions`: At the end every student sends the same request again, which must give the
  same submission back. Then the review queue of the TA must show that submission as the student's
  latest. Each program breaks one hard rule on purpose, because the queue shows only such submissions
  in full.
- Times count from the first attempt to send, as a student sees them. Results are read every 2 seconds, so
  a time can be up to 2 seconds too long.
- `model calls`, `model cost` and `submissions judged by the server` come from the dashboard and count the
  whole server. Nothing else should use it during the test. Without the password of `viewer` they are
  `not measured`.

`PASSED` means: 80 final results, no duplicate, all 80 students seen in the review queue, and no `5xx`.
