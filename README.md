# ESG App (ESRM)

Web app for ADB's Environmental and Social Risk Management (ESRM) screening and categorization form. Relationship Managers fill it in for each credit request, and a rules engine sets the E&S category (A, B or C) for the ESG Unit.

Built with Next.js, React, TypeScript and MySQL.

## Run locally

1. Copy `.env.example` to `.env.local` and set `DATABASE_URL`. `AUTH_MODE=dev` signs in fixed test users (e.g. `rm.test`, any password) and is for local work only.
2. `npm install`
3. `npm run db:migrate`
4. `npm run dev`, then open http://localhost:3000

## Users and roles

- AD only proves who the person is. A new user is saved automatically at first sign-in with the name and email from AD, then picks their branch or department and a role (Relationship Manager, Manager or ESG Officer) on the setup page. The branch and department list is the `branches` table (created by migration 003). Add or rename one by changing that table. Each user is linked to one branch (`users.branch_id`), and each application keeps the branch its RM was in when it was started (`applications.branch_id`).
- Who sees which application: an RM sees their own. Admins see every submitted one. The ESG Unit sees the ones that have reached it (with the ESG Unit, completed, or referred). A supervisor sees the submitted ones from their own branch, and any the RM picked them for, read-only. Drafts stay private to the RM. Managers see only their own.
- Admins are never chosen by the user. An admin adds another admin by AD username on the Users page, where admins can also change a user's branch or role and disable or enable accounts. A disabled user loses access on their next request.
- To create the first admin, insert it once: `INSERT INTO users (ad_username, display_name, roles) VALUES ('your.ad.username', 'your.ad.username', '["ADMIN"]');`. In dev mode `admin.test` is already an admin.

## Review workflow (planned)

Phases 1 to 3 are built (RM submits to a supervisor, the inbox, the supervisor's comment, signature, send-on and send-back, and the ESG Unit's decision). The plan for RM → Supervisor → ESG review is in [plans/review-workflow.md](plans/review-workflow.md). It is built one phase at a time.

## Email

When an RM submits, the supervisor they picked is emailed (with a PDF) and gets an inbox message. An exclusion-list referral goes straight to `ESG_UNIT_EMAILS` with a PDF, and the ESG Unit gets an inbox message too. Set the `SMTP_*` and `MAIL_FROM` settings for real sending (required in production). Without `SMTP_HOST`, in development, emails are written to `storage/mail-preview/` instead. Run `npm run mail:send` every few minutes (cron or Task Scheduler) to retry any that failed.

## Checks

- `npm test` runs the unit tests, including the rules engine.
- `npm run typecheck` runs the TypeScript compiler.
