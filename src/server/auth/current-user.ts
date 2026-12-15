import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { cache } from 'react';
import { type Role, hasRole, needsSetup } from './roles';
import { SESSION_COOKIE, type SessionUser, findSession } from './session';

/** The signed-in user for this request, or null. Looked up once per request. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? findSession(token) : null;
});

/**
 * For pages and layouts: sends the visitor to sign-in, to /setup until they have picked a branch and role,
 * or to /forbidden without one of the roles.
 */
export async function requireUser(roles?: readonly Role[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (needsSetup(user)) redirect('/setup');
  if (roles && !hasRole(user.roles, roles)) redirect('/forbidden');
  return user;
}

type ApiAuth = { user: SessionUser; response?: undefined } | { user?: undefined; response: NextResponse };

/** For route handlers: returns the user, or a 401/403 JSON response to send back. */
export async function apiUser(roles?: readonly Role[]): Promise<ApiAuth> {
  const user = await getCurrentUser();
  if (!user) return { response: NextResponse.json({ error: 'Not signed in' }, { status: 401 }) };
  if (roles && !hasRole(user.roles, roles)) {
    return { response: NextResponse.json({ error: 'You do not have access to this' }, { status: 403 }) };
  }
  return { user };
}
