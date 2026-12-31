# LeeTKOB API — appeals — contract, version 1

LeeTKOB · 2026-12-15 · proposed

This file adds appeals (brief §4, item 4) to [pa3-api.md](pa3-api.md) and
[pa4-human-gate.md](pa4-human-gate.md). After Publish, a student appeals one deduction of their
counted submission; a TA accepts the appeal, which removes the deduction, or rejects it, and gives a
reason either way. Contract tests named `Appeals §…` check an implementation against it. §1 of
pa3-api.md (checks in order, roles, problem details) applies to every endpoint here.

What is decided where:

| Rule                                                                                       | Source    |
| ------------------------------------------------------------------------------------------ | --------- |
| A student appeals one deduction of their own submission, only after Publish                | FAQ-13    |
| Within 7 days of Publish                                                                   | FAQ-13    |
| The student says why they did not break the constraint                                     | FAQ-13    |
| `pending` → `accepted` (the deduction is removed, the score changes) or `rejected`         | FAQ-13    |
| The TA gives a reason when accepting and when rejecting                                    | FAQ-13    |
| One appeal per deduction; a rejected appeal cannot be reopened by the student              | FAQ-14    |
| The student sees the new score and the reason at once; the log keeps the old score         | FAQ-12    |
| No appeal through the system on test results or on a mark a TA entered by hand             | FAQ-13    |
| Field lengths, problem slugs, the response shapes and the points in §6 marked _(proposed)_ | this file |

Problem types added by this file:

| Slug                   | Status | Title                | When                                                                                                    |
| ---------------------- | -----: | -------------------- | ------------------------------------------------------------------------------------------------------- |
| `lab-not-published`    |    409 | Lab not published    | an appeal on a submission whose lab is not published (FAQ-13)                                           |
| `appeal-window-closed` |    409 | Appeal window closed | an appeal more than 7 days after the lab was published (FAQ-13)                                         |
| `not-deducted`         |    409 | Not deducted         | this submission has no appeal for the constraint, and it is not a deduction of its marks (§2.1, rule 4) |
| `appeal-exists`        |    409 | Appeal exists        | this submission already has an appeal for the constraint, whatever its status (FAQ-14; §2.1, rule 3)    |
| `appeal-decided`       |    409 | Appeal decided       | a decision that differs from the one the appeal already has (§3.2)                                      |

## 1. The Appeal

```json
{
  "id": 3,
  "submissionId": 41,
  "constraint": { "code": "C1", "text": "Do not call std::sort.", "deduction": 3 },
  "reason": "Line 12 is in a comment block that the compiler never sees.",
  "status": "rejected",
  "createdAt": "2026-12-03T08:00:00.000Z",
  "response": "Line 12 is real code: the comment ends on line 11.",
  "decidedAt": "2026-12-03T09:30:00.000Z"
}
```

- `status` is `pending`, `accepted` or `rejected`.
- `response` and `decidedAt` are `null` while the appeal is `pending`, and set once it is decided.
- `constraint` is the constraint as in pa3-api.md §4.2, as it was when the appeal was made.
- `reason` and `response` are trimmed: whitespace at both ends is removed, as JavaScript's
  `String.prototype.trim` does. Their length is counted after that, in Unicode code points (an emoji
  such as 😀 is 1 character, not the 2 of JavaScript's `length`), and the trimmed text is what is
  stored and returned. So `"ok"` and 8 spaces is 2 characters, and refused as a `reason`.

## 2. The student

### 2.1 `POST /v1/submissions/{submissionId}/appeals`

The student who made the submission; another student → `404`; TA and admin → `403`.

Body:

```json
{ "constraintCode": "C1", "reason": "Line 12 is in a comment block that the compiler never sees." }
```

| Field            | Rules                                                                     |
| ---------------- | ------------------------------------------------------------------------- |
| `constraintCode` | required, string, 1–20 characters                                         |
| `reason`         | required, string, 10–2000 characters after trimming (§1) _(proposed: 10)_ |

A broken rule is `400 validation` with a `pointer` per problem (`/constraintCode`, `/reason`).

Rules, in this order:

1. the lab of the submission is not published → `409 lab-not-published`;
2. more than 7 days (604 800 seconds) have passed since the lab's `publishedAt` →
   `409 appeal-window-closed`;
3. this submission already has an appeal for this constraint, in any status → `409 appeal-exists`
   (FAQ-14). This comes before rule 4 because an accepted appeal removes its deduction (§2.3): a
   second appeal on it is still `appeal-exists`, not `not-deducted`;
4. `constraintCode` is not a deduction in this submission's `marks` (pa4-human-gate.md §4) →
   `409 not-deducted`. This covers a code that is not one of the lab's constraints, a submission that
   is not the counted one, a counted one that is not `accepted` (FAQ-04, FAQ-13), and a constraint
   whose final verdict is `pass`.

Otherwise `201` with the Appeal (§1), `pending`. A refused appeal creates nothing.

Of several requests at the same time for the same submission and constraint, exactly one gets `201`
and every other one `409 appeal-exists`; one appeal is stored.

### 2.2 Appeals in the student's submission

pa3-api.md §5.1 `GET /v1/submissions/{submissionId}` gets `appeals`: every appeal of this submission,
oldest first, as in §1. It is `[]` when there are none.

`marks` (pa4-human-gate.md §4) gets `appealsUntil`: `publishedAt` plus 7 days, the last moment an
appeal is accepted by §2.1. It is present whenever `marks` is not `null`.

### 2.3 Marks after a decision

- An `accepted` appeal removes its constraint from `marks.deductions`, and `score` is computed again
  by FAQ-11 (10 minus the remaining deductions, at least 0). It takes effect at once (FAQ-12). This
  is the exception in the first bullet of pa4-human-gate.md §4: the final verdict stays `violation`.
- When a TA has changed the score by hand, an `accepted` appeal adds to that score instead:
  [score-changes.md §3](score-changes.md#3-the-score-in-force).
- A `rejected` appeal changes nothing in `marks`.
- Every change of a score is logged with the score before and after, who made it and when (FAQ-12).
  No endpoint returns the log of the changes made by appeals; the changes made by hand are in
  score-changes.md §1.1.
- The student still never sees a verdict, a TA decision or the sample (FAQ-08): only `marks` and
  `appeals`.

## 3. The TA

### 3.1 `GET /v1/labs/{labId}/appeals`

A `ta` of the lab's class; another class → `404`; student and admin → `403`.

Query: `status` (`pending`, `accepted` or `rejected`; all three when left out), and `page` and
`pageSize` as in pa3-api.md §6.1. A bad value is a `validation` problem whose entry has `parameter`.

`200`:

```json
{
  "items": [
    {
      "id": 3,
      "submissionId": 41,
      "student": { "id": 12, "email": "student@example.test" },
      "constraint": { "code": "C1", "text": "Do not call std::sort.", "deduction": 3 },
      "reason": "Line 12 is in a comment block that the compiler never sees.",
      "status": "pending",
      "createdAt": "2026-12-03T08:00:00.000Z",
      "response": null,
      "decidedAt": null,
      "decidedBy": null
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 1,
  "pending": 1
}
```

Each item is the Appeal (§1) with `student`, and `decidedBy` (`{ id, email }` of the TA, or `null`).
Items are oldest first, then by id. `total` counts all pages of the chosen `status`; `pending` counts
all `pending` appeals of the lab, whatever `status` asks for. The TA reads the evidence and code
through pa3-api.md §6.2 with `submissionId`.

### 3.2 `PUT /v1/appeals/{appealId}/decision`

A `ta` of the class of the appeal's lab; another class → `404`; student and admin → `403`.

Body:

```json
{ "status": "rejected", "response": "Line 12 is real code: the comment ends on line 11." }
```

| Field      | Rules                                                           |
| ---------- | --------------------------------------------------------------- |
| `status`   | required, `accepted` or `rejected`                              |
| `response` | required, string, 1–2000 characters after trimming (§1; FAQ-13) |

The field is `status`, not `verdict` as in pa4-human-gate.md §2.1, on purpose: it is the next `status`
of the appeal (§1), and a verdict is `pass`, `violation` or `unsure` on a constraint.

- The appeal is `pending` → `200` with the item of §3.1, now decided, and the marks change by §2.3.
- The appeal is decided, with the same `status` and the same `response` (after trimming) → `200` with
  the item as it is. Nothing changes: `decidedAt` and `decidedBy` stay those of the first request, and
  no score change is logged. So a client that lost the answer can safely send the request again.
- The appeal is decided, with another `status` or another `response` → `409 appeal-decided`.

Of two different decisions at the same time, exactly one gets `200` and the other
`409 appeal-decided`; the marks follow the one that got `200`.

A decision is final for the appeal. A TA who finds their own mistake later changes the mark by hand
(FAQ-12, FAQ-14): [score-changes.md](score-changes.md).

## 4. Order of checks, by example

For `POST /v1/submissions/41/appeals` by the owner of submission 41, on a lab published 8 days ago,
with an empty `reason`: the body check (pa3-api.md §1, check 5) comes before the rules of §2.1, so
the answer is `400 validation` at `/reason`, not `409 appeal-window-closed`.

## 5. Non-goals

- Appeals on test results, or on a mark entered by hand (FAQ-13): those go to the TA outside the
  system.
- Reopening an appeal, or a second appeal on the same deduction (FAQ-14).
- Notifications, and an endpoint that returns the log of the score changes made by appeals.

## 6. Proposed, for the reviewer to settle

The FAQ does not decide these. Each is the choice this file makes, and can change in review:

1. `reason` needs at least 10 characters after trimming, so "no" or "x" is refused; FAQ-13 asks for at
   least one sentence.
2. The student sees the TA's `response` and `decidedAt`, but not who decided: `decidedBy` is in the
   TA's list only.
3. A decision is final: a different one is `409 appeal-decided`, an identical repeat is `200` (§3.2). A
   later change is a change of the score by hand (score-changes.md).
4. A `constraintCode` that is not a deduction is `409 not-deducted`, even when the lab has no such
   constraint: the code is in the body, not the path, so it is not a `404` (pa3-api.md §1, check 3),
   and the student already sees every constraint of the lab (FAQ-06), so nothing leaks.
5. The window is exactly 7 × 24 hours after `publishedAt`, not 7 calendar days in some time zone.
