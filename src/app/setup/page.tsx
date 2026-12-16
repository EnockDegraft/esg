import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/server/auth/current-user';
import { ROLE_LABELS, SELF_SELECT_ROLES, needsSetup } from '@/server/auth/roles';
import { listBranches } from '@/server/branches';
import { SetupForm } from './SetupForm';

export const metadata: Metadata = { title: 'Set up your account · ESRM' };

/** Shown on first sign-in, until the user has picked a branch or department and a role. */
export default async function SetupPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!needsSetup(user)) redirect('/applications');

  const roles = SELF_SELECT_ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }));

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-green-800">Agricultural Development Bank</p>
        <h1 className="mt-1 text-2xl font-bold">Welcome, {user.displayName}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Tell us where you work and what you do. You can only choose this once. After that, ask an admin to change it.
        </p>
        <SetupForm branches={await listBranches()} roles={roles} />
      </div>
    </main>
  );
}
