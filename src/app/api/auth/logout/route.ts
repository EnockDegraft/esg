import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { audit } from '@/server/audit';
import { getCurrentUser } from '@/server/auth/current-user';
import { SESSION_COOKIE, deleteSession } from '@/server/auth/session';
import { clientIp } from '@/server/request';

/** Ends the session. Called from the sign-out form, so it redirects back to the sign-in page. */
export async function POST(req: Request) {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const user = await getCurrentUser();
    await deleteSession(token);
    if (user) await audit({ action: 'auth.logout', userId: user.id, username: user.username, ip: clientIp(req.headers) });
  }
  const res = NextResponse.redirect(new URL('/login', req.url), 303);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
