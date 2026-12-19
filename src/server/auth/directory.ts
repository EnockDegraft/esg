import 'server-only';
import { AndFilter, Client, EqualityFilter, InvalidCredentialsError, type Entry } from 'ldapts';
import { env } from '../env';

/** What AD tells us about a person. Their branch and role are chosen in the app, not taken from AD. */
export interface DirectoryUser {
  username: string;
  displayName: string;
  email: string | null;
}

export type AuthOutcome =
  | { ok: true; user: DirectoryUser }
  | { ok: false; reason: 'bad_credentials' | 'ldap_error' };

type Value = Entry[string];

const asStrings = (v: Value | undefined): string[] =>
  v === undefined ? [] : (Array.isArray(v) ? v : [v]).map((x) => (Buffer.isBuffer(x) ? x.toString('utf8') : String(x)));

const first = (v: Value | undefined): string | null => asStrings(v)[0] ?? null;

function client(): Client {
  const e = env();
  return new Client({
    url: e.LDAP_URL!,
    timeout: 10_000,
    connectTimeout: 5_000,
    // tlsOptions: { rejectUnauthorized: e.LDAP_TLS_REJECT_UNAUTHORIZED },
  });
}

const ACCOUNT_DISABLED = 0x2;

/**
 * Signs a user in against Active Directory:
 * 1. bind as the service account and find exactly one enabled user with this sAMAccountName;
 * 2. bind as that user with the password given (this is the password check).
 * `username` must already be normalised and the password non-empty (see checkCredentials).
 */


export async function authenticateWithAD(
  username: string,
  password: string
): Promise<AuthOutcome> {
  const e = env();

  if (
    !password ||
    !e.LDAP_URL ||
    !e.LDAP_BASE_DN ||
    !e.LDAP_BIND_DN ||
    !e.LDAP_BIND_PASSWORD
  ) {
    return { ok: false, reason: 'bad_credentials' };
  }

  let entry: Entry;

  // STEP 1: Find the user using the service account.
  const service = client();
  let stage = 'service-account-bind';

  try {
    console.log('[auth] Connecting to Active Directory:', e.LDAP_URL);

    await service.bind(e.LDAP_BIND_DN, e.LDAP_BIND_PASSWORD);

    console.log('[auth] Service account bind successful');

    // STEP 2: Search Active Directory.
    stage = 'directory-search';

    const { searchEntries } = await service.search(e.LDAP_BASE_DN, {
      scope: 'sub',
      filter: new AndFilter({
        filters: [
          new EqualityFilter({
            attribute: 'objectCategory',
            value: 'person',
          }),
          new EqualityFilter({
            attribute: 'objectClass',
            value: 'user',
          }),
          new EqualityFilter({
            attribute: 'sAMAccountName',
            value: username,
          }),
        ],
      }),
      attributes: [
        'sAMAccountName',
        'displayName',
        'mail',
        'userAccountControl',
      ],
      sizeLimit: 2,
    });

    console.log('[auth] Directory search completed:', {
      entriesFound: searchEntries.length,
    });

    if (searchEntries.length !== 1) {
      return { ok: false, reason: 'bad_credentials' };
    }

    entry = searchEntries[0]!;

  } catch (err) {
    const error = err as Error & { code?: string };

    console.error(`[auth] LDAP failure during ${stage}:`, {
      name: error.name,
      message: error.message,
      code: error.code,
      stack: error.stack,
    });

    return { ok: false, reason: 'ldap_error' };

  } finally {
    await service.unbind().catch((err) => {
      console.error('[auth] Service LDAP unbind failed:', err);
    });
  }

  // STEP 3: Check whether the AD account is disabled.
  if (
    Number(first(entry.userAccountControl) ?? 0) &
    ACCOUNT_DISABLED
  ) {
    return { ok: false, reason: 'bad_credentials' };
  }

  // STEP 4: Authenticate using the actual user's credentials.
  const asUser = client();

  try {
    await asUser.bind(entry.dn, password);

    console.log('[auth] User authentication successful:', username);

  } catch (err) {
    if (err instanceof InvalidCredentialsError) {
      return { ok: false, reason: 'bad_credentials' };
    }

    const error = err as Error & { code?: string };

    console.error('[auth] User authentication failed:', {
      name: error.name,
      message: error.message,
      code: error.code,
      stack: error.stack,
    });

    return { ok: false, reason: 'ldap_error' };

  } finally {
    await asUser.unbind().catch((err) => {
      console.error('[auth] User LDAP unbind failed:', err);
    });
  }

  return {
    ok: true,
    user: {
      username,
      displayName: first(entry.displayName) ?? username,
      email: first(entry.mail),
    },
  };
}


// export async function authenticateWithAD(username: string, password: string): Promise<AuthOutcome> {
//   const e = env();
//   // Without AD settings (local development) there is nobody to check against.
//   if (!password || !e.LDAP_URL || !e.LDAP_BASE_DN || !e.LDAP_BIND_DN || !e.LDAP_BIND_PASSWORD) {
//     return { ok: false, reason: 'bad_credentials' };
//   }

//   let entry: Entry;
//   const service = client();
//   try {
//     await service.bind(e.LDAP_BIND_DN, e.LDAP_BIND_PASSWORD);
//     const { searchEntries } = await service.search(e.LDAP_BASE_DN, {
//       scope: 'sub',
//       filter: new AndFilter({
//         filters: [
//           new EqualityFilter({ attribute: 'objectCategory', value: 'person' }),
//           new EqualityFilter({ attribute: 'objectClass', value: 'user' }),
//           new EqualityFilter({ attribute: 'sAMAccountName', value: username }), // value is escaped by ldapts
//         ],
//       }),
//       attributes: ['sAMAccountName', 'displayName', 'mail', 'userAccountControl'],
//       sizeLimit: 2,
//     });
//     if (searchEntries.length !== 1) return { ok: false, reason: 'bad_credentials' };
//     entry = searchEntries[0]!;
//   } catch (err) {
//     console.error('[auth] directory search failed:', err instanceof Error ? err.message : err);
//     return { ok: false, reason: 'ldap_error' };
//   } finally {
//     await service.unbind().catch(() => undefined);
//   }

//   if (Number(first(entry.userAccountControl) ?? 0) & ACCOUNT_DISABLED) return { ok: false, reason: 'bad_credentials' };

//   const asUser = client();
//   try {
//     await asUser.bind(entry.dn, password);
//   } catch (err) {
//     if (err instanceof InvalidCredentialsError) return { ok: false, reason: 'bad_credentials' };
//     console.error('[auth] user bind failed:', err instanceof Error ? err.message : err);
//     return { ok: false, reason: 'ldap_error' };
//   } finally {
//     await asUser.unbind().catch(() => undefined);
//   }

//   return {
//     ok: true,
//     user: { username, displayName: first(entry.displayName) ?? username, email: first(entry.mail) },
//   };
// }
