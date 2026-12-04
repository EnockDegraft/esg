import { NextResponse } from 'next/server';
import { audit } from '@/server/audit';
import { isLockedOut, recordAttempt } from '@/server/auth/attempts';
import { authenticateDev } from '@/server/auth/dev-users';
import { type AuthOutcome, authenticateWithAD } from '@/server/auth/directory';
import { checkCredentials } from '@/server/auth/roles';
import { SESSION_COOKIE, createSession, sessionCookieOptions } from '@/server/auth/session';
import { env } from '@/server/env';
import { clientIp, userAgent } from '@/server/request';
import { upsertDirectoryUser } from '@/server/users';

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });
const BAD_CREDENTIALS = 'Incorrect username or password.';

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { username?: unknown; password?: unknown } | null;
  const creds = checkCredentials(body?.username, body?.password);
  if (!creds.ok) return fail(401, BAD_CREDENTIALS);

  const { username } = creds;
  const password = body!.password as string;
  const ip = clientIp(req.headers);

  if (await isLockedOut(username, ip)) {
    await recordAttempt(username, ip, false, 'locked');
    await audit({ action: 'auth.login_locked', username, ip });
    return fail(429, `Too many failed attempts. Try again in ${env().LOGIN_WINDOW_MINUTES} minutes.`);
  }

  // const outcome = await authenticateWithAD(username, password);


  let outcome: AuthOutcome;
  if (env().AUTH_MODE === 'dev') {
    const user = authenticateDev(username);
    outcome = user ? { ok: true, user } : { ok: false, reason: 'bad_credentials' };
  } else {
    outcome = await authenticateWithAD(username, password);
  }

  if (!outcome.ok) {
    await recordAttempt(username, ip, false, outcome.reason);
    await audit({ action: 'auth.login_failed', username, ip, after: { reason: outcome.reason } });
    if (outcome.reason === 'no_role') {
      return fail(403, 'Your account is not in an ESRM access group. Ask IT to add you to the right AD group.');
    }
    if (outcome.reason === 'ldap_error') return fail(503, 'The sign-in service is not available. Try again shortly.');
    return fail(401, BAD_CREDENTIALS);
  }

  const { id, active } = await upsertDirectoryUser(outcome.user);
  if (!active) {
    await recordAttempt(username, ip, false, 'inactive');
    await audit({ action: 'auth.login_failed', userId: id, username, ip, after: { reason: 'inactive' } });
    return fail(403, 'Your ESRM account has been disabled. Contact the admin for account support.');
  }

  const session = await createSession(id, ip, userAgent(req.headers));
  await recordAttempt(username, ip, true);
  await audit({ action: 'auth.login', userId: id, username, ip, after: { roles: outcome.user.roles } });

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
  return res;
}

// export async function POST(req: Request) {
//   const body = (await req.json().catch(() => null));
//   const username = body?.username;
//   const password = body?.password;
//   if (typeof username !== 'string' || typeof password !== 'string') {
//     return fail(400, 'Missing or invalid username or password.');
//   }

//   const creds = checkCredentials(body?.username, body?.password);
//   if (!creds.ok) return fail(401, BAD_CREDENTIALS);

//   const ip = clientIp(req.headers);

//   if (await isLockedOut(username, ip)) {
//     await recordAttempt(username, ip, false, 'locked');
//     await audit({ action: 'auth.login_locked', username, ip });
//     return fail(429, `Too many failed attempts. Try again in ${env().LOGIN_WINDOW_MINUTES} minutes.`);
//   }

//   await recordAttempt(username, ip, true);

//   const res = await authenticateWithAD(username, password);

//   if (!res.ok) {};
// }