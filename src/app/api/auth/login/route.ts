import { NextResponse } from 'next/server';
import { audit } from '@/server/audit';
import { isLockedOut, recordAttempt } from '@/server/auth/attempts';
import { authenticateDev } from '@/server/auth/dev-users';
import { type AuthOutcome, authenticateWithAD } from '@/server/auth/directory';
import { checkCredentials } from '@/server/auth/roles';
import { SESSION_COOKIE, createSession, sessionCookieOptions } from '@/server/auth/session';
import { env } from '@/server/env';
import { clientIp, userAgent } from '@/server/request';
import { saveSignIn } from '@/server/users';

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

  // Demo users (AUTH_MODE=dev only) sign in with any password. Everyone else is checked against Active Directory.
  const demoUser = env().AUTH_MODE === 'dev' ? authenticateDev(username) : null;
  const outcome: AuthOutcome = demoUser ? { ok: true, user: demoUser } : await authenticateWithAD(username, password);

  if (!outcome.ok) {
    await recordAttempt(username, ip, false, outcome.reason);
    await audit({ action: 'auth.login_failed', username, ip, after: { reason: outcome.reason } });
    if (outcome.reason === 'ldap_error') return fail(503, 'The sign-in service is not available. Try again shortly.');
    return fail(401, BAD_CREDENTIALS);
  }

  // A demo user starts with their listed branch and role. An AD user starts with neither and picks them on /setup.
  const start = demoUser ? { branchName: demoUser.branchName, roles: demoUser.roles } : undefined;
  const { id, active } = await saveSignIn(outcome.user, start);
  if (!active) {
    await recordAttempt(username, ip, false, 'inactive');
    await audit({ action: 'auth.login_failed', userId: id, username, ip, after: { reason: 'inactive' } });
    return fail(403, 'Your ESRM account has been disabled. Contact the admin for account support.');
  }

  const session = await createSession(id, ip, userAgent(req.headers));
  await recordAttempt(username, ip, true);
  await audit({ action: 'auth.login', userId: id, username, ip });

  const res = NextResponse.json({ ok: true , Message: 'Signed In Successfully', userId: id, username, sessionExpiresAt: session.expiresAt });
  res.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt));
  return res;
}
