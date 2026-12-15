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

| Slug                   | Status | Title                | When                                                                                  |
| ---------------------- | -----: | -------------------- | ------------------------------------------------------------------------------------- |
| `lab-not-published`    |    409 | Lab not published    | an appeal on a submission whose lab is not published (FAQ-13)                         |
| `appeal-window-closed` |    409 | Appeal window closed | an appeal more than 7 days after the lab was published (FAQ-13)                       |
| `not-deducted`         |    409 | Not deducted         | the constraint is not a deduction of this submission's marks (§2.1, rule 3)           |
| `appeal-exists`        |    409 | Appeal exists        | this deduction of this submission already has an appeal, whatever its status (FAQ-14) |
| `appeal-decided`       |    409 | Appeal decided       | a decision on an appeal that is already `accepted` or `rejected`                      |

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

## 2. The student

### 2.1 `POST /v1/submissions/{submissionId}/appeals`

The student who made the submission; another student → `404`; TA and admin → `403`.

Body:

```json
{ "constraintCode": "C1", "reason": "Line 12 is in a comment block that the compiler never sees." }
```

| Field            | Rules                                                                      |
| ---------------- | -------------------------------------------------------------------------- |
| `constraintCode` | required, string, 1–20 characters                                          |
| `reason`         | required, string, 10–2000 characters, not only whitespace _(proposed: 10)_ |

A broken rule is `400 validation` with a `pointer` per problem (`/constraintCode`, `/reason`).

Rules, in this order:

1. the lab of the submission is not published → `409 lab-not-published`;
2. more than 7 days (604 800 seconds) have passed since the lab's `publishedAt` →
   `409 appeal-window-closed`;
3. `constraintCode` is not a deduction in this submission's `marks` (pa4-human-gate.md §4) →
   `409 not-deducted`. This covers a code that is not one of the lab's constraints, a submission that
   is not the counted one, a counted one that is not `accepted` (FAQ-04, FAQ-13), and a constraint
   whose final verdict is `pass`;
4. this submission already has an appeal for this constraint, in any status → `409 appeal-exists`
   (FAQ-14).

Otherwise `201` with the Appeal (§1), `pending`. A refused appeal creates nothing.

### 2.2 Appeals in the student's submission

pa3-api.md §5.1 `GET /v1/submissions/{submissionId}` gets `appeals`: every appeal of this submission,
oldest first, as in §1. It is `[]` when there are none.

`marks` (pa4-human-gate.md §4) gets `appealsUntil`: `publishedAt` plus 7 days, the last moment an
appeal is accepted by §2.1. It is present whenever `marks` is not `null`.

### 2.3 Marks after a decision

- An `accepted` appeal removes its constraint from `marks.deductions`, and `score` is computed again
  by FAQ-11 (10 minus the remaining deductions, at least 0). It takes effect at once (FAQ-12).
- A `rejected` appeal changes nothing in `marks`.
- Every change of a score is logged with the score before and after, who made it and when (FAQ-12).
  No endpoint of this version returns the log.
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

| Field      | Rules                                                             |
| ---------- | ----------------------------------------------------------------- |
| `status`   | required, `accepted` or `rejected`                                |
| `response` | required, string, 1–2000 characters, not only whitespace (FAQ-13) |

The appeal is already `accepted` or `rejected` → `409 appeal-decided`. Otherwise `200` with the item
of §3.1, now decided, and the marks change by §2.3.

A decision is final for the appeal. A TA who finds their own mistake later changes the mark by hand
(FAQ-12, FAQ-14), which is not part of this version (§5).

## 4. Order of checks, by example

For `POST /v1/submissions/41/appeals` by the owner of submission 41, on a lab published 8 days ago,
with an empty `reason`: the body check (pa3-api.md §1, check 5) comes before the rules of §2.1, so
the answer is `400 validation` at `/reason`, not `409 appeal-window-closed`.

## 5. Non-goals

- A mark changed by hand by a TA after Publish, with its reason (FAQ-12).
- Appeals on test results, or on a mark entered by hand (FAQ-13): those go to the TA outside the
  system.
- Reopening an appeal, or a second appeal on the same deduction (FAQ-14).
- Notifications, and an endpoint that returns the log of score changes.

## 6. Proposed, for the reviewer to settle

The FAQ does not decide these. Each is the choice this file makes, and can change in review:

1. `reason` needs at least 10 characters, so "no" or "x" is refused; FAQ-13 asks for at least one
   sentence.
2. The student sees the TA's `response` and `decidedAt`, but not who decided: `decidedBy` is in the
   TA's list only.
3. A decision is final (`409 appeal-decided`); a later change is a hand edit of the mark (§5).
4. A `constraintCode` that is not a deduction is `409 not-deducted`, even when the lab has no such
   constraint: the code is in the body, not the path, so it is not a `404` (pa3-api.md §1, check 3),
   and the student already sees every constraint of the lab (FAQ-06), so nothing leaks.
5. The window is exactly 7 × 24 hours after `publishedAt`, not 7 calendar days in some time zone.
