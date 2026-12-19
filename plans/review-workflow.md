# Review workflow plan: RM → Supervisor → ESG

Status: **phases 1 to 3 built.** Phases 4 and 5 are not started (parts of phase 4 came early, see the phase 3 notes). Each phase is built, tested and confirmed before the next one starts.
Items marked **(open)** need a decision before the phase that uses them.

## What exists today

- An application is `DRAFT`, `SUBMITTED` or `REFERRED` (exclusion list).
- The RM submits. The server re-runs the rules, records the category, and emails the ESG Unit a PDF.
- `applications.category` is the rules engine's category. Nothing lets anyone change it.
- Section 8 already stores `supervisor_name` and `supervisor_business_unit`.
- A supervisor can already view (read-only) non-draft applications from their own branch.
- There is no place to store comments, sign-offs, send-backs or an ESG decision.

## The flow

```
RM completes form ── picks a supervisor from their branch
   │  Submit to supervisor
   ▼
WITH_SUPERVISOR ── supervisor comments, signs ──► Submit to ESG
   │  ▲                                              ▼
   │  └──── send back to RM (any time) ◄──── WITH_ESG ── ESG reviews, may change the category
   │                                                  │
   │            exclusion-list referral goes ─────────┤  (straight to ESG, skips the supervisor)
   │            straight here                         ▼
   │                                              COMPLETED
   └─ send back ◄── ESG may send a completed application back to the RM and/or supervisor
```

What ESG must write depends on the **final** category (the one ESG settles on, not only the rules engine's).
The RM and supervisor are the audience, not the customer. No customer is involved in this app.

| Final category | ESG comment | ESG also writes |
|---|---|---|
| A | Required | A response to the RM and supervisor, and the next step |
| B | Required | The next step. The RM and supervisor are told by email and in their inbox |
| C | Optional | Nothing more |

## Decisions made

1. **Send back.** Anyone in the chain can send an application back, always with a comment:
   the supervisor to the RM, ESG to the RM and/or the supervisor. ESG can also send back one it has
   already completed. A sent-back application is edited or re-signed by its owner and submitted again.
2. **Exclusion-list referrals** go straight to ESG, as today. No supervisor step.
3. **Supervisor.** The RM picks one from the supervisors in their own branch when submitting.
   Only the chosen supervisor can comment, sign and submit. Other supervisors in the branch can view.
4. **Signing.** A tick box. The signed field shows **"Name - Signed"** with the date and time.
5. **No customer.** Everything ESG writes is for the RM and supervisor.
6. **Notifications.** Email **and** an in-app inbox (unread count in the header, list page, opens the application).

7. **Category change reason.** ESG must give a reason when it changes the category. (Confirmed.)
8. **No recall.** After submitting, the RM cannot pull an application back or edit it. Corrections happen only when
   the supervisor or ESG sends it back. (Decided: send-back alone.)

## Data changes (migration 005 onwards)

- `applications.status` becomes `DRAFT, WITH_SUPERVISOR, WITH_ESG, COMPLETED, REFERRED`.
  Existing `SUBMITTED` rows become `WITH_ESG`, because they were already emailed to ESG.
  A send-back moves the status back (to `DRAFT` for the RM, or `WITH_SUPERVISOR`), so no extra status is needed.
- `applications.supervisor_user_id`: the supervisor the RM picked.
- `applications.category` stays as the **rules engine's recommendation**.
  New `applications.approved_category` holds the ESG-approved category. It is empty until ESG decides.
  Everyone sees `approved_category` once it exists, and the recommendation before that.
- New table `application_reviews`, one row per sign-off, send-back or decision:
  `application_id`, `stage` (SUPERVISOR or ESG), `action` (SIGNED, SENT_BACK, COMPLETED), `user_id`, `comment`,
  `signed_at`, plus for ESG `approved_category`, `category_change_reason`, `response`, `next_step`.
- New table `notifications`: `user_id`, `application_id`, `message`, `read_at`, `created_at`.
- Every step is written to the existing `audit_log`. Emails use the existing `email_outbox`.

## Phases

Each phase ends with typecheck, tests, build and a local commit. I push only when you say "push".

1. **RM submits to supervisor, and the inbox. (Built, migration 005.)** New statuses and migration. The RM picks a supervisor and
   submits. The form locks, the supervisor gets an email and an inbox item. The inbox (header count and list
   page) is built here because every later step uses it. This phase no longer emails ESG on submit
   (except exclusion-list referrals, which still go straight to ESG).
2. **Supervisor review. (Built, migration 006.)** The supervisor opens it, adds a comment, signs ("Name - Signed") and submits to ESG
   (sends the existing ESG email and PDF), or sends it back to the RM with a comment.
   The comment and signature show on the application and in the PDF.
3. **ESG review. (Built, migration 007.)** ESG sees `WITH_ESG` applications and can change the category with a reason. The form follows
   the table above, and ESG can complete the application or send it back to the RM and/or supervisor.
   Category B and the Category A response notify the RM and supervisor by email and inbox.
4. **What RM and supervisor see.** The approved category, ESG comments, next step and a short history
   (who did what, when) on the application page. Lists get a status column and filter.
5. **Clean-up.** PDF and email wording, audit entries, tests for every status change and who may do it,
   README update.

## Phase 1 notes

- Section 8 now has a supervisor picker (active supervisors in the RM's branch) instead of free-text fields.
  The server fills in the supervisor's name and branch on submit.
- ESG does not see an application until the supervisor has sent it on. Admins and the picked supervisor see it at once.
- Demo supervisors: `supervisor2.test` (ABEKA LAPAZ, for `rm.test`) and `supervisor3.test` (KUMASI ADUM, for `rm2.test`).

## Phase 2 notes

- The picked supervisor sees a "Supervisor review" panel on the application: a required comment, a tick box, and a
  read-only **Signed** field that shows "Name - Signed" once ticked. Two buttons: **Sign and send to ESG Unit**
  (comment and signature required) and **Send back to RM** (comment required).
- Sending on: status `WITH_ESG`; the ESG Unit gets the email with the PDF and an inbox message; the RM is told.
- Sending back: status `DRAFT`, so the RM can edit again. The RM gets an email and an inbox message, and sees the
  supervisor's comment at the top of the application. The supervisor picked last time is preselected on resubmit.
- Every step is recorded in `application_reviews` and `audit_log`. The history shows on the application, and in the PDF.
- Only the supervisor the RM picked can act. Other supervisors in the branch can view only.
- Once sent back, the application is the RM's draft again, so the supervisor can no longer open it until it is resubmitted.
  Their comment stays in the history.

## Phase 3 notes

- ESG sees "ESG Unit review" on an application that is `WITH_ESG`, `REFERRED` or `COMPLETED`.
- **Complete:** the final category is chosen (the rules engine's recommendation is preselected). Changing it needs a reason.
  What else is required follows the final category: A needs a comment, a response and the next step; B a comment and
  the next step; C nothing (the comment is optional). Fields the final category does not use are not stored.
  The status becomes `COMPLETED` and `approved_category` is set. The RM and supervisor get an inbox message and an email
  (with the PDF) with the category, comment, response and next step. An exclusion-list referral has no recommendation,
  so no reason is needed to set its category.
- **Send back:** to the RM, the supervisor, or both, always with a comment. To the supervisor alone: status
  `WITH_SUPERVISOR`, theirs to review again. To the RM, or both: status `DRAFT` (the RM edits and resubmits; a
  supervisor who is also told can read it). Sending back withdraws an earlier decision (`approved_category` is cleared).
  It works from `WITH_ESG`, `REFERRED` and `COMPLETED`. An exclusion-list referral has no supervisor, so only "the RM".
- A draft that was sent back keeps its submitted date, so its supervisor can still open it (read-only).
- Came early from phase 4: the approved category and the ESG comments show at the top of the application for everyone
  who can see it, and the list shows the approved category (or the recommendation until then).

## Added after phase 3

- **Review before you submit (built).** The RM's last button is now "Review and submit". It opens a full-screen review:
  a warning that the application cannot be edited afterwards, the recommended category, who it goes to, and every answer
  as it will be sent. "Back to the form" returns to editing; "Submit to supervisor" (or "to the ESG Unit" for an
  exclusion-list referral) submits. The attestation tick box and the supervisor choice stay on page 6.
- **Decided, not built yet:** no withdraw option; reminders for applications that wait too long (configurable).
- **Waiting for answers before building:** RM picks any AD user as supervisor; re-opening; the ESG officer editing the form;
  reminder settings.

## Who may do what

| Action | Who | When |
|---|---|---|
| Edit the form, pick a supervisor, submit | The RM who owns it | `DRAFT` |
| Comment, sign, submit to ESG, send back to RM | The supervisor the RM picked | `WITH_SUPERVISOR` |
| Comment, change category, complete, send back | ESG | `WITH_ESG` (send back also from `COMPLETED`) |
| View | RM (own), supervisors (own branch), ESG and admin (all) | Not drafts, except the owner |

The server checks the role, the branch and the current status on every change. Nothing is trusted from the browser.
