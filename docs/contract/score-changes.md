# LeeTKOB API: a score changed by a TA after Publish, contract, version 1

LeeTKOB, 2026-12-31, proposed

This file adds two endpoints to [pa3-api.md](pa3-api.md), [pa4-human-gate.md](pa4-human-gate.md) and
[appeals.md](appeals.md). After Publish, a TA sets the score of one submission by hand and says why:
to correct their own mistake, or to give marks to a submission that is not Accepted. The student sees
the new score and the reason at once, and the old score stays in the log. Contract tests named
`Score §…` check an implementation against this file. §1 of pa3-api.md (checks in order, roles,
problem details) applies to both endpoints.

What is decided where:

| Rule                                                                                                        | Source         |
| ----------------------------------------------------------------------------------------------------------- | -------------- |
| After Publish, a TA can change the score of one submission, always with a reason                            | FAQ-12, FAQ-14 |
| The student sees the new score and the reason at once; the log keeps the old score                          | FAQ-12         |
| A submission that is not Accepted scores 0 by default; a TA may give it 0 to 10, with a reason              | FAQ-04         |
| The student cannot appeal a score entered by hand                                                           | FAQ-13         |
| A submission that is not Accepted gets marks only after Publish, like any other change                      | this file      |
| The student sees only the latest change, and not which TA made it                                           | this file      |
| What an accepted appeal does to a score entered by hand (§3), `version`, field lengths, the response shapes | this file      |

Problem types added by this file:

| Slug            | Status | Title         | When                                                                             |
| --------------- | -----: | ------------- | -------------------------------------------------------------------------------- |
| `not-counted`   |    409 | Not counted   | the submission is not the student's counted one, so it has no score              |
| `score-changed` |    409 | Score changed | `version` is not the current one: a change or an accepted appeal came in between |

`lab-not-published` (appeals.md) is also used here.

## 1. The TA

Both endpoints are for a `ta` of the class of the submission's lab; another class → `404`; student and
admin → `403`. Both then apply these rules, in this order:

1. the lab is not published → `409 lab-not-published`. Before Publish a TA changes verdicts
   (pa4-human-gate.md §2.1), not scores;
2. the submission is not the student's counted one (pa3-api.md §6.1) → `409 not-counted`.

The body is checked before them (pa3-api.md §1): a bad `score` on a lab that is not published is
`400 validation`, not `409 lab-not-published`.

### 1.1 `GET /v1/submissions/{submissionId}/score`

`200`:

```json
{
  "submissionId": 41,
  "version": 1,
  "score": 8,
  "changes": [
    {
      "scoreBefore": 7,
      "scoreAfter": 8,
      "reason": "Line 12 is dead code, so I give one point back.",
      "by": { "id": 5, "email": "ta@example.test" },
      "at": "2026-12-04T10:00:00.000Z"
    }
  ]
}
```

- `score` is the score in force: the one the student sees in `marks.score`.
- `version` is the number of `changes` plus the number of accepted appeals on this submission. It only
  goes up, by one with each, also when the score stays the same.
- `changes` holds every change made with §1.2, in the order of their turns, oldest first, and `[]` when
  there are none. A score changed by an accepted appeal is not in it: appeals.md §3.1 lists the
  appeals. So the `scoreAfter` of one entry need not be the `scoreBefore` of the next.

### 1.2 `PUT /v1/submissions/{submissionId}/score`

Body:

```json
{ "version": 0, "score": 8, "reason": "Line 12 is dead code, so I give one point back." }
```

| Field     | Rules                                                                      |
| --------- | -------------------------------------------------------------------------- |
| `version` | required, integer, at least 0: the `version` of §1.1 the TA was looking at |
| `score`   | required, integer, 0 to 10                                                 |
| `reason`  | required, string, 1 to 2000 characters after trimming (appeals.md §1)      |

A broken rule is `400 validation` with a `pointer` per problem (`/version`, `/score`,
`/reason`). After the two rules of §1, the first of these that fits decides the response:

1. The latest entry of `changes` has the same `scoreAfter` and the same `reason` (after trimming), and
   its `scoreAfter` is still the score in force → `200` with the response of §1.1, and nothing is
   logged, whatever `version` says and whichever TA of the class sends it. So a client that lost
   the answer can safely send the request again.
2. `version` is not the current one → `409 score-changed`, and nothing changes. So a TA cannot
   undo, without seeing it, a change or an accepted appeal that came in between. After this `409` the
   client reads §1.1 again and shows the new score; it does not send the change again by itself.
3. Otherwise → `200` with the response of §1.1, the new change last. The server fills in
   `scoreBefore`, the score in force just before.

A `score` equal to the score in force with another `reason` is a change like any other: it corrects
the reason the student reads.

A TA may change a score any number of times, and there is no time limit. Changes and appeal decisions
on one submission take turns: each one starts from the score the one before it left. So of two
different new changes sent at the same time with the current `version`, the first gets `200` and the
second `409 score-changed`.

## 2. The student

`marks` (pa4-human-gate.md §4) gets `scoreChange`: the latest change of §1.2, or `null` when there is
none. It is present whenever `marks` is not `null`.

```json
{
  "marks": {
    "score": 8,
    "deductions": [
      {
        "constraint": { "code": "C1", "text": "Do not call std::sort.", "deduction": 3 },
        "evidence": [{ "line": 12, "text": "std::sort(a.begin(), a.end());" }]
      }
    ],
    "appealsUntil": "2026-12-09T10:00:00.000Z",
    "scoreChange": {
      "scoreBefore": 7,
      "scoreAfter": 8,
      "reason": "Line 12 is dead code, so I give one point back.",
      "at": "2026-12-04T10:00:00.000Z"
    }
  }
}
```

- `marks.score` is the score in force. After a change it need not be 10 minus the deductions, and
  after an appeal accepted later it can be higher than `scoreChange.scoreAfter` (§3).
- `deductions` stay as they are: a change by hand changes the score, not a verdict. Each one can still
  be appealed (appeals.md §2.1).
- The student does not see which TA made the change, as for appeals (appeals.md §6, item 2).

## 3. The score in force

The **computed score** is 0 when the submission is not `accepted` (FAQ-04), otherwise 10 minus the
remaining deductions, at least 0 (FAQ-11, appeals.md §2.3).

1. No change by hand: the score in force is the computed score.
2. After a change by hand: the `scoreAfter` of the latest change. Each appeal accepted after it adds
   the points by which it raises the computed score. The score in force never goes above 10
   _(proposed: the FAQ does not say)_.

"After" and "latest" are the order of the turns in §1.2, not a comparison of `at` with `decidedAt`.

For example, C1 (3 points) and C2 (4 points) are deducted, so the score is 3. The TA changes it to 5.
An appeal on C2 is then accepted: the computed score goes from 3 to 7, so the score in force
goes from 5 to 9 and the TA's change is not lost. An appeal rejected later changes nothing.

The points added can be fewer than the deduction, or none. With C1 (6 points) and C2 (7
points) the score is 0, and the TA changes it to 1. An appeal on C1 is then accepted: the computed
score goes from 0 to 3, so the score in force goes from 1 to 4. With a third deduction, C3 (8 points),
the computed score would stay 0 and the score in force 1.

A TA who has already given the points of a deduction back by hand, and then accepts an appeal on that
deduction, gives them twice. They can change the score again.

## 4. Non-goals

- Changing a score before Publish, or the score of a submission that is not counted.
- Scores that are not whole numbers: every deduction is a whole number of points (pa3-api.md §4.1).
- Undoing a change: a TA makes another one, and both stay in the log.
- Showing the student more than the latest change, and notifications.
