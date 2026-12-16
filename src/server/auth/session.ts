import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { execute, query } from '../db';
import { env } from '../env';
import type { Role } from './roles';

export const SESSION_COOKIE = 'esrm_session';

export interface SessionUser {
  id: number;
  username: string;
  displayName: string;
  email: string | null;
  /** The user's branch or department: null until they have picked one. */
  branchId: number | null;
  branchName: string | null;
  roles: Role[];
}

/** Only the hash is stored, so a leaked sessions table cannot be replayed. */
export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

export async function createSession(
  userId: number,
  ip: string | null,
  userAgent: string | null,
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + env().SESSION_MAX_HOURS * 3_600_000);
  await execute('INSERT INTO sessions (id, user_id, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?)', [
    hashToken(token),
    userId,
    expiresAt,
    ip,
    userAgent,
  ]);
  return { token, expiresAt };
}

interface SessionRow {
  session_id: string;
  last_seen_at: Date;
  id: number;
  ad_username: string;
  display_name: string;
  email: string | null;
  branch_id: number | null;
  branch_name: string | null;
  roles: Role[] | string;
}

/** The signed-in user for a cookie token, or null if the session is unknown, expired or idle too long. */
export async function findSession(token: string): Promise<SessionUser | null> {
  if (!token || token.length > 100) return null;
  const id = hashToken(token);
  const [row] = await query<SessionRow>(
    `SELECT s.id AS session_id, s.last_seen_at, u.id, u.ad_username, u.display_name, u.email, u.branch_id, b.name AS branch_name, u.roles
       FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN branches b ON b.id = u.branch_id
      WHERE s.id = ? AND s.expires_at > UTC_TIMESTAMP(3) AND u.active = TRUE`,
    [id],
  );
  if (!row) return null;

  const idleMs = Date.now() - new Date(row.last_seen_at).getTime();
  if (idleMs > env().SESSION_IDLE_MINUTES * 60_000) {
    await execute('DELETE FROM sessions WHERE id = ?', [id]);
    return null;
  }
  if (idleMs > 60_000) await execute('UPDATE sessions SET last_seen_at = UTC_TIMESTAMP(3) WHERE id = ?', [id]);

  return {
    id: Number(row.id),
    username: row.ad_username,
    displayName: row.display_name,
    email: row.email,
    branchId: row.branch_id === null ? null : Number(row.branch_id),
    branchName: row.branch_name,
    roles: typeof row.roles === 'string' ? (JSON.parse(row.roles) as Role[]) : row.roles,
  };
}

export async function deleteSession(token: string): Promise<void> {
  await execute('DELETE FROM sessions WHERE id = ?', [hashToken(token)]);
}

export const sessionCookieOptions = (expires: Date) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  expires,
});
