/**
 * Sends queued ESG Unit emails that are due, including retries of failed ones.
 * Run every few minutes (cron / Task Scheduler) as a safety net; submissions also trigger it.
 *
 *   npm run mail:send
 */
import { pool } from '../src/server/db';
import { deliverDueEmails } from '../src/server/mail';

async function main() {
  let total = { sent: 0, failed: 0 };
  for (;;) {
    const r = await deliverDueEmails(20);
    total = { sent: total.sent + r.sent, failed: total.failed + r.failed };
    if (r.sent + r.failed < 20) break;
  }
  console.log(`emails sent: ${total.sent}, failed: ${total.failed}`);
  await pool().end();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
