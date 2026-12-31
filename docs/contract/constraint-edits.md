# LeeTKOB API: constraints edited before Publish, contract, version 1

LeeTKOB, 2027-01-01, proposed

This file adds three endpoints to [pa3-api.md](pa3-api.md) and [pa4-human-gate.md](pa4-human-gate.md).
Before Publish, a TA rewords a constraint, lowers its deduction or removes it (FAQ-07). Every edit voids
what the checker and the TAs said about that constraint and, unless the constraint was removed, the
submissions that count are reviewed again. Students see the date of the last edit and the history. Contract tests named `Constraints §…`
check an implementation against this file. §1 of pa3-api.md (checks in order, roles, problem details)
applies to every endpoint here. In this file an edit is any of the three changes, a removal included,
unless a sentence names the removal apart.

What is decided where:

| Rule                                                                                              | Source    |
| ------------------------------------------------------------------------------------------------- | --------- |
| From the opening of the lab to Publish: reword, lower a deduction, remove; never add, never raise | FAQ-07    |
| After Publish, constraints no longer change                                                       | FAQ-07    |
| Every edit voids the old proposals of that constraint, and the system reviews again               | FAQ-07    |
| The lab shows the date of the last edit; students can read the history of every edit              | FAQ-07    |
| A rewording must keep the meaning. The system cannot check this: it is a rule for the TA          | FAQ-07    |
| An edit voids the TA's decisions on that constraint too (§3)                                      | this file |
| Only counted submissions are reviewed again (§3)                                                  | this file |
| The last constraint of a lab can be removed; `constraintsVersion`; the response shapes            | this file |

A lab takes submissions from the moment it is created, so the first row of FAQ-07's table (edit freely
before the lab opens) never applies.

Problem types added by this file:

| Slug                  | Status | Title               | When                                                                                         |
| --------------------- | -----: | ------------------- | -------------------------------------------------------------------------------------------- |
| `constraints-changed` |    409 | Constraints changed | `version` is not the lab's current `constraintsVersion`: a TA edited a constraint in between |
| `deduction-raised`    |    409 | Deduction raised    | the new deduction is higher than the current one (FAQ-07)                                    |

`lab-published` (pa4-human-gate.md) is also used here, for an edit of a published lab.

## 1. The TA

Both endpoints are for a `ta` of the lab's class; another class → `404`; student and admin → `403`.
`constraintCode` is a code the lab was created with; any other code → `404`. A code never changes. For a
removed constraint, §1.1 answers `404`, and §1.2 follows its own rules.

### 1.1 `PUT /v1/labs/{labId}/constraints/{constraintCode}`

Body:

```json
{ "version": 0, "text": "Do not call `std::sort`.", "deduction": 2 }
```

| Field       | Rules                                                                                |
| ----------- | ------------------------------------------------------------------------------------ |
| `version`   | required, integer, at least 0: the `constraintsVersion` (§2.1) the TA was looking at |
| `text`      | required, as in pa3-api.md §4.1                                                      |
| `deduction` | required, integer, 0 to 10                                                           |

A broken rule is `400 validation` with a `pointer` per problem. Then the first of these that fits
decides the response:

1. the lab is published → `409 lab-published`;
2. `text` and `deduction` are exactly the current ones → `200`, whatever `version` says. Nothing
   changes: no history entry, and nothing is voided or reviewed again. So a client that lost the answer
   can safely send the request again;
3. `version` is not the current one → `409 constraints-changed`, and nothing changes. The client reads
   the lab again and shows the new constraints; it does not send the edit again by itself;
4. `deduction` is higher than the current one → `409 deduction-raised`, and nothing changes. A deduction
   that was lowered cannot be raised back;
5. otherwise → `200`: the edit is stored, and §3 happens.

`200` has the Lab (pa3-api.md §4.2, with §2.1).

### 1.2 `DELETE /v1/labs/{labId}/constraints/{constraintCode}?version=0`

Removes the constraint for good: it cannot be added again. No body is read. `version` is required, as in
§1.1, digits only; a bad value is `400 validation` with `parameter` `version`. Then the first of
these that fits decides the response:

1. the lab is published → `409 lab-published`;
2. the constraint is already removed → `200`, whatever `version` says, and nothing changes;
3. `version` is not the current one → `409 constraints-changed`, and nothing changes;
4. otherwise → `200`: the constraint is removed, and §3 happens.

`200` has the Lab, as in §1.1. The last constraint can be removed too: `constraints` is then `[]`, and
an `accepted` submission scores 10.

### 1.3 A repeat after a Publish

If the lab was published after an edit was stored but before its request was sent again, the repeat gets
`409 lab-published` although the edit is in force. The client reads the lab again to see it.

## 2. The TA and the student

### 2.1 The Lab

The Lab of pa3-api.md §4.2, also in the answer of §4.1, gets two fields:

```json
{
  "constraints": [{ "code": "C1", "text": "Do not call `std::sort`.", "deduction": 2 }],
  "constraintsVersion": 2,
  "constraintsEditedAt": "2026-12-01T10:05:00.000Z"
}
```

- `constraints` holds the current text and deduction, without the removed ones, still in the order they
  were sent when the lab was created. An edit keeps the constraint's id, so every order by constraint id
  and the sample of passes (pa4-human-gate.md §1) use the same id as before.
- `constraintsVersion` is the number of entries of §2.2: 0 for a new lab. In one answer it and
  `constraints` are of the same moment.
- `constraintsEditedAt` is the `at` of the last entry of §2.2, or `null` when there is none.

### 2.2 `GET /v1/labs/{labId}/constraint-edits`

A TA or a student of the lab's class; another class → `404`; admin → `403`. It also works after
Publish, so a student can compare before an appeal. `200`:

```json
{
  "items": [
    {
      "code": "C1",
      "before": { "text": "Do not call sort.", "deduction": 3 },
      "after": { "text": "Do not call `std::sort`.", "deduction": 2 },
      "at": "2026-12-01T10:00:00.000Z"
    },
    {
      "code": "C2",
      "before": { "text": "Implement merge sort yourself.", "deduction": 4 },
      "after": null,
      "at": "2026-12-01T10:05:00.000Z"
    }
  ]
}
```

- `items` holds every edit and removal of the lab, in the order they were made, oldest first, and `[]`
  when there are none. `after` is `null` for a removal.
- Which TA made the edit is logged, but this version does not return it, to a TA either.

## 3. What an edit does to the review

1. **The verdicts of that constraint are void**, on every submission of the lab, together with the TA
   decisions on them. They stay stored, but no endpoint returns them and they no longer count: not in the
   review queue, not in the sample, not for Publish. The other constraints keep their verdicts and
   decisions.
2. **A constraint that was reworded or got a lower deduction is reviewed again**, with the
   new text, on every submission that is `accepted` and counted (pa3-api.md §6.1) at the moment of the
   edit. This also happens when
   only the deduction changed: FAQ-07 says every edit. Other submissions are not reviewed again because
   of the edit. If a submission is still being judged when the edit comes, or its first review is
   waiting or running, its verdict comes from the new text, whether it counts or not.
3. **A removed constraint is not reviewed again**, and Publish does not wait for it.

The sample of passes (pa4-human-gate.md §1) is drawn from the passes that are left. So after an edit, a
pass of another constraint can enter the queue and need a decision.

Until the new verdict is there, the submission has none for this constraint: it is missing from
pa3-api.md §6.1 and §6.2, and a decision on it is `404` (pa4-human-gate.md §2.1). While a counted
submission is in this state, rule 2 of §3.1 there refuses Publish with `409 review-pending`; before the
deadline, rule 1 there answers first with `409 lab-open`. The TA then decides the new verdict like any
other. A submission that does not count and was already reviewed need not get a new verdict for this
constraint. It may still get one, from the current text, when a review of it was already waiting or
running. Either way it does not hold up Publish.

A verdict from a review that started before an edit is never stored for the edited constraint, also when
the text is the same: only the deduction changed, or a TA wrote the old text back.

Edits, TA decisions and Publish on one lab take turns. An edit is either before the Publish, which then
follows pa4-human-gate.md §3.1 with the verdicts the edit left, or after it, and gets
`409 lab-published`.

Reviewing again costs model calls, and they count towards the lab's cost cap. Over the cap, a
verdict that needs the model is `unsure` with `cost_limit`, and a TA decides it. Hard rules cost nothing
and still decide.

## 4. Non-goals

- Adding a constraint, changing a code, or raising a deduction after the lab is created (FAQ-07).
- Editing the title, the statement, the deadline, the limits or the tests.
- Changing a constraint after Publish: the marks then change through an appeal or by hand
  (FAQ-07, FAQ-12).
- Undoing an edit. A TA can write the old text back, which is another edit; a lower deduction and a
  removal stay.
- Returning voided verdicts and decisions.
- Protecting a TA decision from an old screen. `PUT …/decision` does not say which text the TA was
  looking at, so a decision sent after the new verdict is stored applies to the new verdict.
