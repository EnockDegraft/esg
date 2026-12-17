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
  branchId: number | null;
  branchName: string | null;
  roles: Role[];
  active: boolean;
  lastLoginAt: Date | null;
}

interface UserRow {
  id: number;
  ad_username: string;
  display_name: string;
  email: string | null;
  branch_id: number | null;
  branch_name: string | null;
  roles: Role[] | string; // MySQL may return the JSON column as text
  active: number;
  last_login_at: Date | null;
}

const SELECT_USER = `SELECT u.id, u.ad_username, u.display_name, u.email, u.branch_id, b.name AS branch_name,
                            u.roles, u.active, u.last_login_at
                       FROM users u LEFT JOIN branches b ON b.id = u.branch_id`;

const toRecord = (row: UserRow): UserRecord => ({
  id: Number(row.id),
  username: row.ad_username,
  displayName: row.display_name,
  email: row.email,
  branchId: row.branch_id === null ? null : Number(row.branch_id),
  branchName: row.branch_name,
  roles: typeof row.roles === 'string' ? (JSON.parse(row.roles) as Role[]) : row.roles,
  active: Boolean(row.active),
  lastLoginAt: row.last_login_at,
});

export async function getUser(id: number): Promise<UserRecord | null> {
  const [row] = await query<UserRow>(`${SELECT_USER} WHERE u.id = ?`, [id]);
  return row ? toRecord(row) : null;
}

export async function listUsers(): Promise<UserRecord[]> {
  const rows = await query<UserRow>(`${SELECT_USER} ORDER BY u.display_name LIMIT 1000`);
  return rows.map(toRecord);
}

/**
 * Saves the user at sign-in. A new user is created with the name and email from the directory.
 * A returning user only gets name, email and last sign-in refreshed, so the branch and role
 * they or an admin chose are kept. `start` gives a new user a branch (by name) and roles (demo users);
 * without it they pick their own on the setup page.
 */
export async function saveSignIn(
  user: DirectoryUser,
  start: { branchName: string | null; roles: Role[] } = { branchName: null, roles: [] },
): Promise<{ id: number; active: boolean }> {
  await execute(
    `INSERT INTO users (ad_username, display_name, email, branch_id, roles, last_login_at)
     VALUES (?, ?, ?, (SELECT id FROM branches WHERE name = ?), ?, UTC_TIMESTAMP(3))
     ON DUPLICATE KEY UPDATE
       display_name = VALUES(display_name),
       email = VALUES(email),
       last_login_at = VALUES(last_login_at)`,
    [user.username, user.displayName, user.email, start.branchName, JSON.stringify(start.roles)],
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

  const branchId = changes.branchId ?? before.branchId;
  const active = changes.active ?? before.active;
  const isAdmin = changes.isAdmin ?? before.roles.includes('ADMIN');
  const roles = buildRoles(changes.workRole ?? workRoleOf(before.roles), isAdmin);

  await execute('UPDATE users SET branch_id = ?, roles = ?, active = ? WHERE id = ?', [branchId, JSON.stringify(roles), active, id]);
  const after = await getUser(id);
  return after ? { before, after } : null;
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

export interface SupervisorOption {
  id: number;
  displayName: string;
  email: string | null;
}

/** Active supervisors in a branch: the people an RM of that branch can submit to. */
export async function listSupervisors(branchId: number): Promise<SupervisorOption[]> {
  const rows = await query<{ id: number; display_name: string; email: string | null }>(
    `SELECT id, display_name, email FROM users
      WHERE active = 1 AND branch_id = ? AND JSON_CONTAINS(roles, '"SUPERVISOR"') ORDER BY display_name`,
    [branchId],
  );
  return rows.map((r) => ({ id: Number(r.id), displayName: r.display_name, email: r.email }));
}

/** Ids of the active users who have a role, for example everyone in the ESG Unit. */
export async function listUserIdsWithRole(role: Role): Promise<number[]> {
  const rows = await query<{ id: number }>('SELECT id FROM users WHERE active = 1 AND JSON_CONTAINS(roles, JSON_QUOTE(?))', [role]);
  return rows.map((r) => Number(r.id));
}
