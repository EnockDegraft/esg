/** Roles and username handling. Pure functions, unit tested. */

export const ROLES = ['RM', 'SUPERVISOR', 'ESG', 'MANAGEMENT', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  RM: 'Relationship Manager',
  SUPERVISOR: 'Supervisor',
  ESG: 'ESG Officer',
  MANAGEMENT: 'Manager',
  ADMIN: 'Admin',
};

/** The role a person works in. Everyone has one. ADMIN is extra, and only another admin can give it. */
export const WORK_ROLES = ['RM', 'SUPERVISOR', 'ESG', 'MANAGEMENT'] as const;

/** The work roles a person may pick for themselves the first time they sign in. */
export const SELF_SELECT_ROLES = ['RM', 'MANAGEMENT', 'ESG'] as const;

/** A person's work role, or null if they have not picked one yet. */
export const workRoleOf = (roles: readonly Role[]): Role | null => roles.find((r) => r !== 'ADMIN') ?? null;

export function buildRoles(workRole: Role | null, isAdmin: boolean): Role[] {
  const roles: Role[] = [];
  if (workRole) roles.push(workRole);
  if (isAdmin) roles.push('ADMIN');
  return roles;
}

/** True until the person has picked a branch or department and a role. */
export const needsSetup = (user: { branchId: number | null; roles: readonly Role[] }): boolean =>
  user.branchId === null || workRoleOf(user.roles) === null;

/**
 * Accepts "jdoe", "ADB\jdoe" or "jdoe@adb.local" and returns the lower-case sAMAccountName,
 * or null when the result is not a plausible AD account name.
 */
export function normaliseUsername(input: string): string | null {
  let name = input.trim();
  const slash = name.lastIndexOf('\\');
  if (slash >= 0) name = name.slice(slash + 1);
  const at = name.indexOf('@');
  if (at >= 0) name = name.slice(0, at);
  name = name.toLowerCase();
  return /^[a-z0-9][a-z0-9._-]{0,63}$/.test(name) ? name : null;
}

export type CredentialCheck = { ok: true; username: string } | { ok: false };

/**
 * Rejects obviously invalid credentials before any LDAP call.
 * An empty password must never reach LDAP: AD treats it as an anonymous bind, which "succeeds".
 */
export function checkCredentials(username: unknown, password: unknown): CredentialCheck {
  if (typeof username !== 'string' || typeof password !== 'string') return { ok: false };
  if (password.length === 0 || password.length > 512) return { ok: false };
  const name = normaliseUsername(username);
  return name ? { ok: true, username: name } : { ok: false };
}

export const hasRole = (roles: readonly Role[], wanted: readonly Role[]): boolean =>
  wanted.some((r) => roles.includes(r));
