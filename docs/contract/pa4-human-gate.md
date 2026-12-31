# LeeTKOB API — the human gate: TA decisions and Publish — contract, version 1

LeeTKOB · 2026-12-02

This file adds the human gate of brief §3 to [pa3-api.md](pa3-api.md): a TA decides verdicts, and
Publish makes marks visible to students only when every queued verdict has a TA decision. It also
changes how the review queue draws its sample of passes (§1) and what a student sees after Publish
(§4). Contract tests named `PA4 §…` check an implementation against it. §1 of pa3-api.md (checks in
order, roles, problem details) applies to every endpoint here.

Problem types added by this file:

| Slug             | Status | Title          | When                                                                                                         |
| ---------------- | -----: | -------------- | ------------------------------------------------------------------------------------------------------------ |
| `lab-open`       |    409 | Lab still open | Publish before the lab's deadline has passed (FAQ-12)                                                        |
| `review-pending` |    409 | Review pending | Publish while a queued verdict has no TA decision, or a counted submission is still being judged or reviewed |
| `lab-published`  |    409 | Lab published  | a TA decision on a verdict of a published lab (after Publish: appeals.md and score-changes.md, FAQ-12)       |

## 1. The sample of passes is drawn by the server

This replaces the second item of the list in pa3-api.md §6.1.

Every lab has a sample seed: 128 random bits drawn by the server when the lab is created, never
returned by any endpoint. The queue holds 10% of the `pass` verdicts of counted submissions, rounded
up (a lab with at least one `pass` has at least one in the sample, FAQ-10), chosen in the order of
`md5(seed ':' submissionId ':' constraintId)` as lowercase hex, then by verdict id. So:

- the choice is random to anyone who does not know the seed, and differs from lab to lab;
- it does not change between requests while the verdicts are the same;
- a test can fix the seed and know exactly which passes are chosen.

A verdict stays in the queue once it has a TA decision; the decision is shown with it (§2).

## 2. TA decisions

### 2.1 `PUT /v1/submissions/{submissionId}/verdicts/{constraintCode}/decision`

A `ta` of the class of the submission's lab; another class → `404`; student and admin → `403`. A TA
may decide any verdict of any submission of the lab, queued or not, counted or not (FAQ-10).
`constraintCode` is the code of one of the lab's constraints; a code that has no verdict for this
submission → `404`.

Body:

```json
{ "verdict": "violation", "lines": [12, 14] }
```

| Field     | Rules                                                                                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verdict` | required, `pass` or `violation`. `unsure` is not a decision (FAQ-09)                                                                                                            |
| `lines`   | integers, each a line of the submission's code (1 to its number of lines), no duplicates; `violation` needs at least one (FAQ-09: no evidence, no deduction), `pass` takes none |

A broken rule is `400 validation` with a `pointer` per problem (`/verdict`, `/lines`, `/lines/0`).
`lines` may be left out for `pass`.

The lab is published → `409 lab-published`. Otherwise `200` with the verdict as in pa3-api.md §6.2,
its `decision` now set:

```json
{
  "constraint": { "code": "C1", "text": "Do not call std::sort.", "deduction": 3 },
  "verdict": "unsure",
  "evidence": [],
  "source": "model",
  "unsureReason": "timeout",
  "decision": {
    "verdict": "violation",
    "evidence": [{ "line": 12, "text": "std::sort(a.begin(), a.end());" }],
    "by": { "id": 5, "email": "ta@example.test" },
    "at": "2026-12-02T10:00:00.000Z"
  }
}
```

`verdict`, `evidence`, `source` and `unsureReason` stay the checker's: a decision never rewrites
them. `decision.evidence` is the TA's lines with the code's text at each, in the order sent. Deciding
again replaces the decision; every decision is kept in a log (who, when, the verdict before and
after, FAQ-10), which no endpoint of this version returns.

### 2.2 `decision` in the review endpoints

Every item of pa3-api.md §6.1 and every verdict of §6.2 gets `decision`: `null`, or the latest
decision as in §2.1. The response of §6.1 gets `pending`: the number of items, over all pages, whose
`decision` is `null`.

## 3. Publish

### 3.1 `POST /v1/labs/{labId}/publish`

A `ta` of the lab's class; another class → `404`; student and admin → `403`. No body is read.

Rules, in this order (FAQ-12):

1. the lab's deadline has not passed → `409 lab-open`;
2. a counted submission (pa3-api.md §6.1) is `queued` or `judging`, or is `accepted` without a
   verdict for every constraint of the lab → `409 review-pending`;
3. an item of the review queue has no TA decision → `409 review-pending`, and `detail` says how many.

Otherwise `200`:

```json
{
  "labId": 7,
  "publishedAt": "2026-12-02T10:00:00.000Z",
  "publishedBy": { "id": 5, "email": "ta@example.test" }
}
```

Publishing a published lab changes nothing and returns the same `200` (FAQ-12). There is no
"unpublish". A refused Publish changes nothing.

Publish is the only action that makes a deduction visible to a student (§4). The checker writes
verdicts, never marks.

### 3.2 `published` in the lab

pa3-api.md §4.2 `GET /v1/labs/{labId}` gets `publishedAt`: `null` until the lab is published.

## 4. What the student sees after Publish

pa3-api.md §5.1 `GET /v1/submissions/{submissionId}` gets `marks`. It is `null` while the lab is not
published, and for a submission that is not the student's counted one. After Publish, for the
counted submission:

```json
{
  "marks": {
    "score": 7,
    "deductions": [
      {
        "constraint": { "code": "C1", "text": "Do not call std::sort.", "deduction": 3 },
        "evidence": [{ "line": 12, "text": "std::sort(a.begin(), a.end());" }]
      }
    ]
  }
}
```

- A constraint is deducted when its final verdict is `violation` (the TA's decision if there is one,
  otherwise the checker's verdict) and it has no accepted appeal ([appeals.md §2.3](appeals.md)).
  Its `evidence` is the TA's when the TA decided, the checker's otherwise. Deductions are by
  constraint id.
- `score` is 10 minus the sum of the deductions, at least 0 (FAQ-11). A counted submission that is
  not `accepted` scores 0 with no deductions (FAQ-04). A TA can change either score by hand after
  Publish: [score-changes.md §3](score-changes.md#3-the-score-in-force).
- The student never sees a `pass`, an `unsure`, a decision that rejected a proposal, or whether the
  submission was in the sample (FAQ-08).

## 5. Non-goals

Returning the decision log. Appeals are in [appeals.md](appeals.md); changing marks after Publish, also
for submissions that are not Accepted, is in [score-changes.md](score-changes.md).
