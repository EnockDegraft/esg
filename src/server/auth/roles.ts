/** Roles, username handling and AD group mapping. Pure functions, unit tested. */

export const ROLES = ['RM', 'SUPERVISOR', 'ESG', 'MANAGEMENT', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export type RoleGroups = Record<Role, string[]>;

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

/** Lower case, and no spaces around "," and "=", so DNs from AD and from config compare equal. */
export function normaliseDn(dn: string): string {
  return dn
    .trim()
    .toLowerCase()
    .replace(/\s*([,=])\s*/g, '$1');
}

/** Roles whose configured groups appear in the user's memberOf list. Direct membership only. */
export function rolesFromGroups(memberOf: string[], mapping: RoleGroups): Role[] {
  const groups = new Set(memberOf.map(normaliseDn));
  return ROLES.filter((role) => mapping[role].some((dn) => groups.has(normaliseDn(dn))));
}

export const hasRole = (roles: readonly Role[], wanted: readonly Role[]): boolean =>
  wanted.some((r) => roles.includes(r));
