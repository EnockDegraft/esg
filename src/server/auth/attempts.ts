import 'server-only';
import { execute, query } from '../db';
import { env } from '../env';

/** True when this username or IP has too many recent wrong-password attempts. */
export async function isLockedOut(username: string, ip: string | null): Promise<boolean> {
  const e = env();
  const [row] = await query<{ by_user: number; by_ip: number }>(
    `SELECT
       SUM(username = ?) AS by_user,
       SUM(ip <=> ?)     AS by_ip
     FROM login_attempts
     WHERE succeeded = FALSE
       AND reason = 'bad_credentials'
       AND created_at > UTC_TIMESTAMP(3) - INTERVAL ? MINUTE`,
    [username, ip, e.LOGIN_WINDOW_MINUTES],
  );
  const byUser = Number(row?.by_user ?? 0);
  const byIp = ip ? Number(row?.by_ip ?? 0) : 0;
  return byUser >= e.LOGIN_MAX_FAILURES_PER_USER || byIp >= e.LOGIN_MAX_FAILURES_PER_IP;
}

export async function recordAttempt(
  username: string,
  ip: string | null,
  succeeded: boolean,
  reason: string | null = null,
): Promise<void> {
  await execute('INSERT INTO login_attempts (username, ip, succeeded, reason) VALUES (?, ?, ?, ?)', [
    username.slice(0, 64),
    ip,
    succeeded,
    reason,
  ]);
}
