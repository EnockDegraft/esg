import type { Metadata } from 'next';
import { requireUser } from '@/server/auth/current-user';
import { ROLE_LABELS, WORK_ROLES, workRoleOf } from '@/server/auth/roles';
import { BRANCHES } from '@/server/branches';
import { listUsers } from '@/server/users';
import { AddAdminForm } from './AddAdminForm';
import { UsersTable } from './UsersTable';

export const metadata: Metadata = { title: 'Users · ESRM' };

export default async function UsersPage() {
  const me = await requireUser(['ADMIN']);

  const users = (await listUsers()).map((u) => ({
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    email: u.email,
    department: u.department,
    workRole: workRoleOf(u.roles),
    isAdmin: u.roles.includes('ADMIN'),
    active: u.active,
    lastSignIn: u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('en-GB') : 'Never',
  }));
  const roles = WORK_ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }));

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="text-2xl font-bold">Users</h1>
      <p className="mt-1 text-sm text-slate-600">
        People are added when they first sign in with their AD account. They pick their own branch and role once; you
        can change them here, disable an account at any time, and add admins.
      </p>

      <AddAdminForm />
      <UsersTable users={users} myId={me.id} branches={BRANCHES} roles={roles} />
    </main>
  );
}
