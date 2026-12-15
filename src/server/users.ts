import 'server-only';
import type { DirectoryUser } from './auth/directory';
import { type Role, buildRoles, workRoleOf } from './auth/roles';
import { execute, query } from './db';
import type { UserChanges } from './user-input';

export interface UserRecord {
  id: number;
  username: string;
  displayName: string;
  email: string | null;
  department: string | null;
  roles: Role[];
  active: boolean;
  lastLoginAt: Date | null;
}

interface UserRow {
  id: number;
  ad_username: string;
  display_name: string;
  email: string | null;
  department: string | null;
  roles: Role[] | string; // MySQL may return the JSON column as text
  active: number;
  last_login_at: Date | null;
}

const COLUMNS = 'id, ad_username, display_name, email, department, roles, active, last_login_at';

const toRecord = (row: UserRow): UserRecord => ({
  id: Number(row.id),
  username: row.ad_username,
  displayName: row.display_name,
  email: row.email,
  department: row.department,
  roles: typeof row.roles === 'string' ? (JSON.parse(row.roles) as Role[]) : row.roles,
  active: Boolean(row.active),
  lastLoginAt: row.last_login_at,
});

export async function getUser(id: number): Promise<UserRecord | null> {
  const [row] = await query<UserRow>(`SELECT ${COLUMNS} FROM users WHERE id = ?`, [id]);
  return row ? toRecord(row) : null;
}

export async function listUsers(): Promise<UserRecord[]> {
  const rows = await query<UserRow>(`SELECT ${COLUMNS} FROM users ORDER BY display_name LIMIT 1000`);
  return rows.map(toRecord);
}

/**
 * Saves the user at sign-in. A new user is created with the name and email from the directory.
 * A returning user only gets name, email and last sign-in refreshed, so the branch and role
 * they or an admin chose are kept. `start` gives a new user a branch and roles (demo users);
 * without it they pick their own on the setup page.
 */
export async function saveSignIn(
  user: DirectoryUser,
  start: { department: string | null; roles: Role[] } = { department: null, roles: [] },
): Promise<{ id: number; active: boolean }> {
  await execute(
    `INSERT INTO users (ad_username, display_name, email, department, roles, last_login_at)
     VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(3))
     ON DUPLICATE KEY UPDATE
       display_name = VALUES(display_name),
       email = VALUES(email),
       last_login_at = VALUES(last_login_at)`,
    [user.username, user.displayName, user.email, start.department, JSON.stringify(start.roles)],
  );
  const [row] = await query<{ id: number; active: number }>('SELECT id, active FROM users WHERE ad_username = ?', [
    user.username,
  ]);
  if (!row) throw new Error(`user ${user.username} missing after sign-in`);
  return { id: Number(row.id), active: Boolean(row.active) };
}

/** Applies the changes and returns the user before and after, or null if there is no such user. */
export async function updateUser(
  id: number,
  changes: UserChanges,
): Promise<{ before: UserRecord; after: UserRecord } | null> {
  const before = await getUser(id);
  if (!before) return null;

  const department = changes.department ?? before.department;
  const active = changes.active ?? before.active;
  const isAdmin = changes.isAdmin ?? before.roles.includes('ADMIN');
  const roles = buildRoles(changes.workRole ?? workRoleOf(before.roles), isAdmin);

  await execute('UPDATE users SET department = ?, roles = ?, active = ? WHERE id = ?', [
    department,
    JSON.stringify(roles),
    active,
    id,
  ]);
  return { before, after: { ...before, department, roles, active } };
}

/**
 * Makes the AD username an admin. A person who has never signed in gets an empty account, which
 * is filled in from AD at their first sign-in. Returns the user's id.
 */
export async function addAdmin(username: string): Promise<number> {
  const [existing] = await query<{ id: number }>('SELECT id FROM users WHERE ad_username = ?', [username]);
  if (existing) {
    await updateUser(Number(existing.id), { isAdmin: true });
    return Number(existing.id);
  }
  const result = await execute('INSERT INTO users (ad_username, display_name, roles) VALUES (?, ?, ?)', [
    username,
    username,
    JSON.stringify(buildRoles(null, true)),
  ]);
  return result.insertId;
}
