import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/server/auth/current-user';
import { ROLE_LABELS, WORK_ROLES, workRoleOf } from '@/server/auth/roles';
import { listBranches } from '@/server/branches';
import { listUsers } from '@/server/users';
import { filterUsers } from '@/server/user-filter';

export const metadata: Metadata = { title: 'Users · ESRM' };

const inputClass = 'h-10 rounded border border-slate-300 bg-white px-3 text-sm';
const notSet = <span className="text-slate-400">N/A</span>;

type SearchParams = Promise<{ q?: string; role?: string; branch?: string }>;

/** A read-only list of users with filters. Changes are made from the Actions menu on each row. */
export default async function UsersPage({ searchParams }: { searchParams: SearchParams }) {
  await requireUser(['ADMIN']);
  const { q = '', role = '', branch = '' } = await searchParams;
  const [allUsers, branches] = await Promise.all([listUsers(), listBranches()]);
  const users = filterUsers(allUsers, { search: q, role, branchId: branch });
  const isFiltered = Boolean(q || role || branch);

  return (
    <main className="mx-auto max-w-[96rem] px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Users</h1>
        <p className="text-sm text-slate-600">Home › Administration › Users</p>
      </div>

      <Link
        href="/users/new"
        className="mt-4 inline-block min-h-9 rounded bg-green-800 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
      >
        + Add admin
      </Link>
      <p className="mt-2 text-sm text-slate-600">People are added when they first sign in with their AD account.</p>

      <form method="get" className="mt-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search by name, username or email" className={`${inputClass} w-72`} />
        <select name="role" defaultValue={role} className={inputClass}>
          <option value="">Select role</option>
          {[...WORK_ROLES, 'ADMIN' as const].map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
        <select name="branch" defaultValue={branch} className={`${inputClass} max-w-64`}>
          <option value="">Select branch</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <button type="submit" className={`${inputClass} font-medium hover:bg-slate-100`}>
          Filter
        </button>
        {isFiltered && (
          <Link href="/users" className={`${inputClass} flex items-center hover:bg-slate-100`}>
            Clear
          </Link>
        )}
      </form>

      <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full whitespace-nowrap text-left text-sm">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium text-green-800">Actions</th>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Username</th>
              <th className="px-4 py-3 font-medium">Email</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Is Admin</th>
              <th className="px-4 py-3 font-medium">Is Active</th>
              <th className="px-4 py-3 font-medium">Last Login</th>
              <th className="px-4 py-3 font-medium">Branch</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const workRole = workRoleOf(u.roles);
              return (
                <tr key={u.id} className="border-t border-slate-100">
                  <td className="px-4 py-3">
                    <details className="relative">
                      <summary
                        aria-label={`Actions for ${u.displayName}`}
                        className="flex size-8 cursor-pointer list-none items-center justify-center rounded-full border border-slate-200 text-green-800 hover:bg-slate-100"
                      >
                        •••
                      </summary>
                      <div className="absolute left-0 z-10 mt-1 w-28 rounded border border-slate-200 bg-white py-1 shadow-md">
                        <Link href={`/users/${u.id}`} className="block px-3 py-1.5 hover:bg-slate-100">
                          Edit
                        </Link>
                      </div>
                    </details>
                  </td>
                  <td className="px-4 py-3 font-medium">{u.displayName}</td>
                  <td className="px-4 py-3">{u.username}</td>
                  <td className="px-4 py-3">{u.email ?? notSet}</td>
                  <td className="px-4 py-3">{workRole ? ROLE_LABELS[workRole] : notSet}</td>
                  <td className="px-4 py-3">{u.roles.includes('ADMIN') ? 'Yes' : 'No'}</td>
                  <td className="px-4 py-3">
                    <span className={u.active ? 'text-green-800' : 'font-medium text-red-700'}>{u.active ? 'Yes' : 'No'}</span>
                  </td>
                  <td className="px-4 py-3">
                    {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' }) : notSet}
                  </td>
                  <td className="px-4 py-3">{u.branchName ?? notSet}</td>
                </tr>
              );
            })}
            {users.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-6 text-center text-slate-500">
                  No users found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-slate-600">
        Displaying {users.length} of {allUsers.length} total user(s)
      </p>
    </main>
  );
}
