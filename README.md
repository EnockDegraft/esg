# ESG App (ESRM)

Web app for ADB's Environmental and Social Risk Management (ESRM) screening and categorization form. Relationship Managers fill it in for each credit request, and a rules engine sets the E&S category (A, B or C) for the ESG Unit.

Built with Next.js, React, TypeScript and MySQL.

## Run locally

1. Copy `.env.example` to `.env.local` and set `DATABASE_URL`. `AUTH_MODE=dev` signs in fixed test users (e.g. `rm.test`, any password) and is for local work only.
2. `npm install`
3. `npm run db:migrate`
4. `npm run dev`, then open http://localhost:3000

## Email

Each submission and exclusion referral is emailed to `ESG_UNIT_EMAILS` with a PDF of the form. Set the `SMTP_*` and `MAIL_FROM` settings for real sending (required in production). Without `SMTP_HOST`, in development, emails are written to `storage/mail-preview/` instead. Run `npm run mail:send` every few minutes (cron or Task Scheduler) to retry any that failed.

## Checks

- `npm test` runs the unit tests, including the rules engine.
- `npm run typecheck` runs the TypeScript compiler.
