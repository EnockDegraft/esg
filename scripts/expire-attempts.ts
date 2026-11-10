/**
 * Housekeeping, run daily (cron / Task Scheduler):
 * deletes expired sessions and sign-in attempts older than 30 days.
 *
 *   npm run attempts:expire
 */
import { execute, pool } from '../src/server/db';

async function main() {
  const sessions = await execute('DELETE FROM sessions WHERE expires_at <= UTC_TIMESTAMP(3)');
  const attempts = await execute('DELETE FROM login_attempts WHERE created_at < UTC_TIMESTAMP(3) - INTERVAL 30 DAY');
  console.log(`removed ${sessions.affectedRows} expired sessions and ${attempts.affectedRows} old sign-in attempts`);
  await pool().end();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
