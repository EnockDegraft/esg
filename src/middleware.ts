import { type NextRequest, NextResponse } from 'next/server';

const SESSION_COOKIE = 'esrm_session';
const PUBLIC_PATHS = ['/login', '/api/auth/login', '/api/health'];
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS', 'POST']);

/**
 * Runs before every request. Two cheap checks; the real session check happens on the server
 * (requireUser / apiUser), because the middleware cannot reach the database.
 * 1. Requests that change data must come from this site (Origin check against CSRF).
 * 2. No session cookie: pages go to sign-in, API calls get 401.
 */

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  if (!SAFE_METHODS.has(req.method)) {
    const origin = req.headers.get('origin');
    const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
    let sameSite = false;
    try {
      sameSite = !!origin && new URL(origin).host === host;
    } catch {
      sameSite = false;
    }
    if (!sameSite) return NextResponse.json({ error: 'Cross-site request refused' }, { status: 403 });
  }

  if (PUBLIC_PATHS.includes(pathname)) return NextResponse.next();

  if (!req.cookies.has(SESSION_COOKIE)) {
    if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
    const login = new URL('/login', req.url);
    if (pathname !== '/') login.searchParams.set('next', pathname + search);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
