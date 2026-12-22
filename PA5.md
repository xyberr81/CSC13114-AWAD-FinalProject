# PA#5 — final build and operations

Team: 23120024 — Nguyễn Thanh Bình · 23120046 — Hồ Thùy Hương · 23120061 — Nguyễn Thị Ánh Ngọc

## 2. Publishing, appeals and real-time results

The accounts are in `ACCESS.md`. The rules come from the product owners' FAQ. The API contract for
appeals is [`docs/contract/appeals.md`](docs/contract/appeals.md), and Publish is
[`docs/contract/pa4-human-gate.md`](docs/contract/pa4-human-gate.md) §3.

### The six steps, page by page

| Step | Who       | Page                                                                                 | What you see                                                                                                                                                                                                                   |
| ---- | --------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | TA        | class → **New lab** (`/ta/classes/:classId/labs/new`)                                | Tests and constraints, each with a deduction.                                                                                                                                                                                  |
| 2    | student   | lab → **Submit** → result (`/student/submissions/:submissionId`)                     | The status changes from `queued` through `judging` to the final result without a reload: the page reads the submission every 1.5 s until judging ends. Before Publish the student sees only the test results (FAQ-02, FAQ-08). |
| 2    | student 2 | the same result page                                                                 | Before Publish there is no **Appeal** button. The page says "Not published yet". The API refuses the appeal with `409 lab-not-published` ([below](#the-refusals-in-step-2-and-step-6)).                                        |
| 3    | TA        | lab → **Review queue** → **Publish marks** → **Confirm publish** (`/ta/labs/:labId`) | Publish works only after the deadline, once every item in the queue has a TA decision (FAQ-12).                                                                                                                                |
| 4    | student   | result page                                                                          | The mark (10 minus the deductions, at least 0; FAQ-11) and each deduction: the constraint, its deduction and the lines of evidence (FAQ-08). There is no separate reason ([below](#faq-entries-we-rely-on)).                   |
| 5    | student 2 | result page → **Appeal** on a deduction                                              | A reason of at least 10 characters. The appeal shows as pending.                                                                                                                                                               |
| 5    | TA        | lab → **Appeals** tab → **Review & decide**                                          | The code with the evidence on the left. On the right, **Accept** or **Reject**, and a response, which is required either way (FAQ-13).                                                                                         |
| 5    | student 2 | result page, without a reload                                                        | While an appeal is pending, the page reads it every 30 s. A rejected appeal shows the TA's response. An accepted one removes the deduction and shows the new mark (FAQ-12), with the old deduction shown as removed.           |
| 6    | student 1 | student 2's result page (`/student/submissions/<their id>`)                          | "Not found": `404 not-found`, the same answer as for a submission that does not exist (pa3-api.md §1, check 3). The appeal is refused with the same `404`.                                                                     |

```mermaid
stateDiagram-v2
    direction LR
    [*] --> pending: student appeals, after Publish, within 7 days
    pending --> accepted: TA accepts, with a response
    pending --> rejected: TA rejects, with a response
    accepted --> [*]: deduction removed, mark recomputed
    rejected --> [*]: mark unchanged
```

### Step 5: reopening a rejected appeal

**FAQ-14 does not allow reopening, so this deployment does not reopen an appeal.** The student
cannot reopen it, and each deduction can be appealed only once. A second appeal on the same
deduction is `409 appeal-exists`, whatever the status of the first. A decision is final: a
different decision on a decided appeal is `409 appeal-decided` (appeals.md §3.2).

FAQ-14 also lets a TA correct their own mistake later by changing the mark by hand (FAQ-12). This
version does not have that hand edit (appeals.md §5).

To see an accepted appeal in the walkthrough, use a solution in step 2 that breaks both
constraints. Then appeal both deductions: reject one and accept the other.

### Who decided, when and why

- The TA's **Appeals** tab shows, for each decided appeal, the decision, the response, who decided
  (`decidedBy`) and when (`decidedAt`) (appeals.md §3.1).
- The student sees the decision, the response and the time, but not who decided (appeals.md §6.2).
- Every change of a score is stored with the score before and after, who made it and when
  (FAQ-12). It is kept in the `appeals` table (`score_before`, `score_after`, `decided_by`,
  `decided_at`). No endpoint returns it (appeals.md §2.3).

### The refusals in step 2 and step 6

The page shows no **Appeal** button before Publish, so the refusal of an early appeal is seen
through the API. Replace `$BASE`, the student's email and password, and `$SUBMISSION` with the
values from `ACCESS.md` and the result page:

```bash
TOKEN=$(curl -s "$BASE/v1/auth/login" -H 'content-type: application/json' \
  -d '{"email":"<student 2>","password":"<password>"}' | jq -r .token)
curl -s "$BASE/v1/submissions/$SUBMISSION/appeals" -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"constraintCode":"C1","reason":"Line 12 is in a comment the compiler never sees."}'
```

| When                                              | Answer                              |
| ------------------------------------------------- | ----------------------------------- |
| step 2: student 2, before Publish                 | `409 lab-not-published`             |
| step 6: student 1's token, student 2's submission | `404 not-found`                     |
| the same deduction again                          | `409 appeal-exists`                 |
| more than 7 × 24 hours after Publish              | `409 appeal-window-closed`          |
| a constraint that is not a deduction of this mark | `409 not-deducted`                  |
| a reason under 10 characters after trimming       | `400 validation`, pointer `/reason` |

### FAQ entries we rely on

| FAQ    | What it decides here                                                                                                                                |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| FAQ-02 | The student sees the result of each submission at once; the counted submission is the last one before the deadline.                                 |
| FAQ-08 | Before Publish the student sees only the test results; after Publish, each deduction with its evidence and reason; never a verdict.                 |
| FAQ-11 | Mark = 10 minus the deductions, at least 0; each constraint deducts at most once.                                                                   |
| FAQ-12 | Publish the whole lab once, after the deadline and when the queue has no open item; a changed mark shows at once; the old score is kept.            |
| FAQ-13 | An appeal on each deduction separately, after Publish, within 7 days, with a reason; pending → accepted or rejected, with a TA response either way. |
| FAQ-14 | One appeal per deduction, and a rejected appeal cannot be reopened; the TA corrects their own mistake by changing the mark by hand.                 |

Where the FAQ is silent, these are our own choices (appeals.md §6):

1. A reason needs at least 10 characters after trimming. FAQ-13 asks for at least one sentence.
2. The student does not see which TA decided.
3. The appeal window is exactly 7 × 24 hours after `publishedAt`, not 7 calendar days in a time
   zone.
4. FAQ-08 lists a reason with each deduction. A deduction here shows the constraint's text, its
   deduction and the lines of evidence, with no separate reason (pa4-human-gate.md §4).
