import 'server-only';
import { AndFilter, Client, EqualityFilter, InvalidCredentialsError, type Entry } from 'ldapts';
import { env } from '../env';
import { type Role, type RoleGroups, rolesFromGroups } from './roles';

export interface DirectoryUser {
  username: string;
  displayName: string;
  email: string | null;
  department: string | null;
  roles: Role[];
}

export type AuthOutcome =
  | { ok: true; user: DirectoryUser }
  | { ok: false; reason: 'bad_credentials' | 'no_role' | 'ldap_error' };

type Value = Entry[string];

const asStrings = (v: Value | undefined): string[] =>
  v === undefined ? [] : (Array.isArray(v) ? v : [v]).map((x) => (Buffer.isBuffer(x) ? x.toString('utf8') : String(x)));

const first = (v: Value | undefined): string | null => asStrings(v)[0] ?? null;

function roleGroups(): RoleGroups {
  const e = env();
  return {
    RM: e.ROLE_GROUPS_RM,
    SUPERVISOR: e.ROLE_GROUPS_SUPERVISOR,
    ESG: e.ROLE_GROUPS_ESG,
    MANAGEMENT: e.ROLE_GROUPS_MANAGEMENT,
    ADMIN: e.ROLE_GROUPS_ADMIN,
  };
}

function client(): Client {
  const e = env();
  return new Client({
    url: e.LDAP_URL!,
    timeout: 10_000,
    connectTimeout: 5_000,
    tlsOptions: { rejectUnauthorized: e.LDAP_TLS_REJECT_UNAUTHORIZED },
  });
}

const ACCOUNT_DISABLED = 0x2;

/**
 * Signs a user in against Active Directory:
 * 1. bind as the service account and find exactly one enabled user with this sAMAccountName;
 * 2. bind as that user with the password given (this is the password check);
 * 3. map the user's groups to roles. No role means no access.
 * `username` must already be normalised and the password non-empty (see checkCredentials).
 */
export async function authenticateWithAD(username: string, password: string): Promise<AuthOutcome> {
  if (!password) return { ok: false, reason: 'bad_credentials' };
  const e = env();

  let entry: Entry;
  const service = client();
  try {
    await service.bind(e.LDAP_BIND_DN!, e.LDAP_BIND_PASSWORD!);
    const { searchEntries } = await service.search(e.LDAP_BASE_DN!, {
      scope: 'sub',
      filter: new AndFilter({
        filters: [
          new EqualityFilter({ attribute: 'objectCategory', value: 'person' }),
          new EqualityFilter({ attribute: 'objectClass', value: 'user' }),
          new EqualityFilter({ attribute: 'sAMAccountName', value: username }), // value is escaped by ldapts
        ],
      }),
      attributes: ['sAMAccountName', 'displayName', 'mail', 'department', 'memberOf', 'userAccountControl'],
      sizeLimit: 2,
    });
    if (searchEntries.length !== 1) return { ok: false, reason: 'bad_credentials' };
    entry = searchEntries[0]!;
  } catch (err) {
    console.error('[auth] directory search failed:', err instanceof Error ? err.message : err);
    return { ok: false, reason: 'ldap_error' };
  } finally {
    await service.unbind().catch(() => undefined);
  }

  if (Number(first(entry.userAccountControl) ?? 0) & ACCOUNT_DISABLED) return { ok: false, reason: 'bad_credentials' };

  const asUser = client();
  try {
    await asUser.bind(entry.dn, password);
  } catch (err) {
    if (err instanceof InvalidCredentialsError) return { ok: false, reason: 'bad_credentials' };
    console.error('[auth] user bind failed:', err instanceof Error ? err.message : err);
    return { ok: false, reason: 'ldap_error' };
  } finally {
    await asUser.unbind().catch(() => undefined);
  }

  const roles = rolesFromGroups(asStrings(entry.memberOf), roleGroups());
  if (roles.length === 0) return { ok: false, reason: 'no_role' };

  return {
    ok: true,
    user: {
      username,
      displayName: first(entry.displayName) ?? username,
      email: first(entry.mail),
      department: first(entry.department),
      roles,
    },
  };
}
