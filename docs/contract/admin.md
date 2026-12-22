# LeeTKOB API: account and class administration, contract, version 1

LeeTKOB, 2026-12-21

This file adds six endpoints to [pa3-api.md](pa3-api.md). With pa3-api.md alone an admin can create
an account or a class and add a TA, but cannot list accounts, see who is in a class, or undo a
mistake, and nobody can change a password. Contract tests named `Admin §…` check an implementation
against this file. §1 of pa3-api.md (checks in order, roles, problem details) applies to every
endpoint here, with one exception. There a `403` tells nothing about the resource. Here an admin also
gets `403`, at check 6, when the account is an admin's (§1.2) or the member is a student (§2.3). It
tells them nothing new: an admin can read every role in §1.1 and every member in §2.2. A TA and a
student still get their `403` before the resource is looked up.

Problem type added by this file:

| Slug             | Status | Title          | When                                                                   |
| ---------------- | -----: | -------------- | ---------------------------------------------------------------------- |
| `wrong-password` |    422 | Wrong password | the password the caller gives to confirm is not their own (§1.2, §1.3) |

| Endpoint                                        | Who                          | Section |
| ----------------------------------------------- | ---------------------------- | ------- |
| `GET /v1/users`                                 | admin                        | §1.1    |
| `PUT /v1/users/{userId}/password`               | admin, for a TA or a student | §1.2    |
| `PUT /v1/me/password`                           | any role                     | §1.3    |
| `PATCH /v1/classes/{classId}`                   | admin                        | §2.1    |
| `GET /v1/classes/{classId}/members`             | admin, a TA of the class     | §2.2    |
| `DELETE /v1/classes/{classId}/members/{userId}` | admin, for a TA only         | §2.3    |

## 1. Accounts

### 1.1 `GET /v1/users`

`admin` only; TA and student → `403`.

| Query      | Rules                                                                                         |
| ---------- | --------------------------------------------------------------------------------------------- |
| `q`        | optional, 1 to 254 characters. Keeps the accounts whose email contains it, in any letter case |
| `role`     | optional, `admin`, `ta` or `student`. Keeps the accounts with this role                       |
| `page`     | as in [pa3-api.md §6.1](pa3-api.md#61-get-v1labslabidreview-queue): integer ≥ 1, default 1    |
| `pageSize` | as in pa3-api.md §6.1: 1 to 100, default 20                                                   |

`q` is plain text: `%` and `_` match only themselves. With `q` and `role`, an account must match both.
A bad value is a `validation` problem whose entry has `parameter` instead of `pointer`; every bad
parameter is listed.

Order: newest first, by id descending, so that an account just created is on the first page. `200`:

```json
{
  "items": [
    {
      "id": 12,
      "email": "student@example.test",
      "role": "student",
      "createdAt": "2026-11-24T02:00:00.000Z"
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 1
}
```

`total` counts all pages of the filtered list. A page past the end is `200` with no items. No response
holds a password or its hash.

### 1.2 `PUT /v1/users/{userId}/password`

`admin` only; TA and student → `403`. An admin sets a new password for a TA or a student, and confirms
with their own password, so that an admin session left open is not enough. No such account → `404`.

| Field           | Rules                                                                     |
| --------------- | ------------------------------------------------------------------------- |
| `adminPassword` | required, string, 1 to 200 characters: the password of the admin who asks |
| `newPassword`   | required, string, 8 to 200 characters (pa3-api.md §2.3): for the account  |

After the body, in this order (pa3-api.md §1, check 6):

1. The account is an admin's → `403 forbidden`, so that one admin cannot take over another. Admins
   change their own password with §1.3.
2. `adminPassword` is wrong → `422 wrong-password`, and nothing changes. It is not a `401`: the token
   is valid, and a client signs the user out on `401`.

Otherwise `204` without a body. From then on, login accepts the new password and refuses the old one.

The server logs each change: the id of the admin, the id of the account and the time, never the
password. An admin who signs in with a password they set acts under that account's name, and this line
is the trace of it. The line cannot be seen over HTTP: its test reads the log of the server.

Tokens issued before the change stay valid until their `exp`, at most 8 hours after login
(pa3-api.md §2.1). §1.4 says what that means.

### 1.3 `PUT /v1/me/password`

Any role. The caller changes their own password. After an admin sets one (§1.2), this is how its owner
replaces it with one the admin does not know.

| Field             | Rules                                                   |
| ----------------- | ------------------------------------------------------- |
| `currentPassword` | required, string, 1 to 200 characters                   |
| `newPassword`     | required, string, 8 to 200 characters (pa3-api.md §2.3) |

`currentPassword` is wrong → `422 wrong-password`, and nothing changes. Otherwise `204` without a
body. Login and older tokens then behave as in §1.2, so the caller stays signed in, and so does anyone
else who has a token of the account (§1.4).

### 1.4 Known risks

This version accepts two risks:

- A new password does not end a session. Somebody with a stolen token, or an admin who signed in
  with a password they set, can go on using the account after its owner changes the password, for up to
  8 hours after that login. To end these sessions, the server would have to store when each password
  changed and refuse older tokens.
- Nothing limits the attempts on `wrong-password`. Somebody at an open session, or with a stolen
  token, can guess the password of its account through §1.3, and an admin's also through §1.2. Login has
  no limit either (pa3-api.md §8). When it gets one, each `wrong-password` must count as a failed login of
  the caller, or the limit can be avoided here.

## 2. Classes

### 2.1 `PATCH /v1/classes/{classId}`

`admin` only; TA and student → `403`. No such class → `404`. Body: `name` (required, 1 to 200 characters,
with a character that is not whitespace). `200` with `{ id, code, name }`. The code cannot be changed: a
`code` in the body is ignored like any unknown field.

### 2.2 `GET /v1/classes/{classId}/members`

An admin, or a `ta` of the class. A TA of another class → `404`; student → `403`; no such class → `404`.
`200` with every member, TAs first, then students, each group by user id:

```json
{
  "items": [
    { "id": 3, "email": "ta@example.test", "role": "ta" },
    { "id": 12, "email": "student@example.test", "role": "student" }
  ]
}
```

A class without members is `200` with no items. The list is not paged: it is one class.

### 2.3 `DELETE /v1/classes/{classId}/members/{userId}`

`admin` only; TA and student → `403`. No such class, or `userId` is not a member of it → `404`, so a
second identical request is `404`. A client that repeats the request because the answer was lost can look
in §2.2 whether the TA is gone. The member is a student → `403 forbidden` (pa3-api.md §1, check 6): an
admin adds and removes TAs, not students (pa3-api.md §3.3).

`204` without a body, and no request body is read. The removed TA loses access to the class, its labs
and its review queue from their next request. Their account, their other classes, and the labs and
decisions they made stay. Adding the TA again (pa3-api.md §3.3) gives the access back.

The last TA of a class may be removed. Until an admin adds another, nobody can add students to the
class, decide a verdict or publish its labs: an admin may do none of these (pa3-api.md §3.3,
[pa4-human-gate.md](pa4-human-gate.md) §2 and §3).

## 3. Non-goals

- Deleting an account or a class: submissions, marks and decisions refer to them.
- Disabling an account, ending its open sessions when its password changes, and making its owner choose
  a new password at the next login.
- Changing the email or the role of an account, or the code of a class.
- Removing a student from a class.
- Password reset by email.

## 4. Decisions the FAQ leaves to us

The FAQ says who creates classes and accounts and who adds members (FAQ-01). We decided the rest:

1. A TA of the class may list its members, because the TA adds its students (FAQ-01) and has no other
   way to see who is already in.
2. An admin sets a new password directly, because the system sends no email. The owner can then change
   it (§1.3).
