import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/server/auth/current-user';
import { ROLE_LABELS, WORK_ROLES, workRoleOf } from '@/server/auth/roles';
import { listBranches } from '@/server/branches';
import { getUser } from '@/server/users';
import { EditUserForm } from './EditUserForm';

export const metadata: Metadata = { title: 'Edit user · ESRM' };

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(['ADMIN']);

  const id = Number((await params).id);
  const user = Number.isInteger(id) ? await getUser(id) : null;
  if (!user) notFound();

  const branches = await listBranches();
  // A user's current branch may no longer be in the list. Keep it selectable so saving does not clear it.
  if (user.department && !branches.includes(user.department)) branches.unshift(user.department);
  const roles = WORK_ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }));

  return (
    <main className="mx-auto max-w-xl px-4 py-6">
      <Link href="/users" className="text-sm text-green-800 hover:underline">
        ← Users
      </Link>
      <h1 className="mt-2 text-2xl font-bold">{user.displayName}</h1>
      <p className="text-sm text-slate-500">
        {user.username}
        {user.email ? ` · ${user.email}` : ''}
      </p>

      <EditUserForm
        user={{
          id: user.id,
          department: user.department ?? '',
          workRole: workRoleOf(user.roles) ?? '',
          isAdmin: user.roles.includes('ADMIN'),
          active: user.active,
        }}
        isMe={user.id === me.id}
        branches={branches}
        roles={roles}
      />
    </main>
  );
}
