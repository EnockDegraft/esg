import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/server/auth/current-user';
import { DEV_USERS } from '@/server/auth/dev-users';
import { env } from '@/server/env';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Sign in · ESRM' };

/** Only same-site relative paths, so ?next= cannot send users to another site. */
const safeNext = (next: string | undefined) =>
  next && next.startsWith('/') && !next.startsWith('//') ? next : '/applications';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect(safeNext(next));
  const devMode = env().AUTH_MODE === 'dev';

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-green-800">Agricultural Development Bank</p>
        <h1 className="mt-1 text-2xl font-bold">ESRM screening</h1>
        <p className="mt-1 text-sm text-slate-600">Sign in with your bank (Active Directory) account.</p>
        <LoginForm next={safeNext(next)} />
        {devMode && (
          <div className="mt-6 rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-semibold">Development sign-in (AUTH_MODE=dev)</p>
            <p className="mt-1">Demo users sign in with any password. AD accounts sign in as normal. Demo users:</p>
            <ul className="mt-1 space-y-0.5 font-mono">
              {DEV_USERS.map((u) => (
                <li key={u.username}>
                  {u.username} <span className="text-amber-700">({u.roles.join(', ')})</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </main>
  );
}
