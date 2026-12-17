import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/server/auth/current-user';
import { ROLE_LABELS, workRoleOf } from '@/server/auth/roles';
import { listUsers } from '@/server/users';

export const metadata: Metadata = { title: 'Users · ESRM' };

const buttonClass = 'min-h-9 rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100';

/** A read-only list of users. Changes are made on each user's Edit page. */
export default async function UsersPage() {
  await requireUser(['ADMIN']);
  const users = await listUsers();

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Users</h1>
          <p className="mt-1 text-sm text-slate-600">
            People are added when they first sign in with their AD account. Use Edit to change a user, or add an admin.
          </p>
        </div>
        <Link href="/users/new" className="min-h-9 rounded bg-green-800 px-4 py-1.5 text-sm font-medium text-white hover:bg-green-700">
          Add admin
        </Link>
      </div>

      <div className="mt-6 overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-2">Name</th>
              <th className="px-4 py-2">Username </th>
              <th className="px-4 py-2">Email</th>
              <th className="px-4 py-2">Branch or department</th>
              <th className="px-4 py-2">Role</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Last sign-in</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const workRole = workRoleOf(u.roles);
              return (
                <tr key={u.id} className="border-t border-slate-100">
                  <td className="px-4 py-2">
                    <p className="font-medium">
                      {u.displayName}
                      {u.roles.includes('ADMIN') && (
                        <span className="ml-2 rounded border border-green-200 bg-green-100 px-1.5 py-0.5 text-xs font-semibold text-green-900">
                          Admin
                        </span>
                      )}
                    </p>
                  </td>
                  <td className="px-4 py-2">{u.username}</td>
                  <td className="px-4 py-2">{u.email ?? <span className="text-slate-400">Not set</span>}</td>
                  <td className="px-4 py-2">{u.branchName ?? <span className="text-slate-400">Not set</span>}</td>
                  <td className="px-4 py-2">{workRole ? ROLE_LABELS[workRole] : <span className="text-slate-400">Not set</span>}</td>
                  <td className="px-4 py-2">
                    <span className={u.active ? 'text-green-800' : 'font-medium text-red-700'}>{u.active ? 'Active' : 'Disabled'}</span>
                  </td>
                  <td className="px-4 py-2 text-slate-600">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('en-GB') : 'Never'}</td>
                  <td className="px-4 py-2 text-right">
                    <Link href={`/users/${u.id}`} className={buttonClass}>
                      Edit
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}
