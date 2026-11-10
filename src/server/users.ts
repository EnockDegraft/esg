import 'server-only';
import type { DirectoryUser } from './auth/directory';
import { execute, query } from './db';

/** Creates or refreshes the user from the directory at sign-in. Returns the user id and whether the account is active. */
export async function upsertDirectoryUser(u: DirectoryUser): Promise<{ id: number; active: boolean }> {
  await execute(
    `INSERT INTO users (ad_username, display_name, email, department, roles, last_login_at)
     VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(3))
     ON DUPLICATE KEY UPDATE
       display_name = VALUES(display_name),
       email = VALUES(email),
       department = VALUES(department),
       roles = VALUES(roles),
       last_login_at = VALUES(last_login_at)`,
    [u.username, u.displayName, u.email, u.department, JSON.stringify(u.roles)],
  );
  const [row] = await query<{ id: number; active: number }>('SELECT id, active FROM users WHERE ad_username = ?', [
    u.username,
  ]);
  if (!row) throw new Error(`user ${u.username} missing after upsert`);
  return { id: Number(row.id), active: Boolean(row.active) };
}
