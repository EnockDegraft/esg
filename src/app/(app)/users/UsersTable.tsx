'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export interface UserItem {
  id: number;
  username: string;
  displayName: string;
  email: string | null;
  department: string | null;
  workRole: string | null;
  isAdmin: boolean;
  active: boolean;
  lastSignIn: string;
}

interface Option {
  value: string;
  label: string;
}

/** Sends a change to the server. Returns an error message, or null when it worked. */
async function changeUser(id: number, changes: object): Promise<string | null> {
  try {
    const res = await fetch(`/api/users/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(changes),
    });
    if (res.ok) return null;
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    return body.error ?? 'Could not save the change.';
  } catch {
    return 'Could not reach the server. Try again.';
  }
}

const selectClass = 'min-h-9 rounded border border-slate-300 px-2 py-1 text-sm disabled:opacity-50';
const buttonClass = 'min-h-9 rounded border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100 disabled:opacity-50';

interface TableProps {
  users: UserItem[];
  myId: number;
  branches: readonly string[];
  roles: Option[];
}

export function UsersTable({ users, myId, branches, roles }: TableProps) {
  return (
    <div className="mt-6 overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-2">Name</th>
            <th className="px-4 py-2">Branch or department</th>
            <th className="px-4 py-2">Role</th>
            <th className="px-4 py-2">Status</th>
            <th className="px-4 py-2">Last sign-in</th>
            <th className="px-4 py-2" />
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <UserRow key={u.id} user={u} isMe={u.id === myId} branches={branches} roles={roles} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface RowProps {
  user: UserItem;
  isMe: boolean;
  branches: readonly string[];
  roles: Option[];
}

function UserRow({ user, isMe, branches, roles }: RowProps) {
  const router = useRouter();
  const [department, setDepartment] = useState(user.department ?? '');
  const [workRole, setWorkRole] = useState(user.workRole ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const changed = department !== (user.department ?? '') || workRole !== (user.workRole ?? '');

  async function apply(changes: object) {
    setBusy(true);
    setError('');
    const problem = await changeUser(user.id, changes);
    if (problem) setError(problem);
    else router.refresh();
    setBusy(false);
  }

  const save = () => apply({ ...(department && { department }), ...(workRole && { workRole }) });

  return (
    <tr className="border-t border-slate-100 align-top">
      <td className="px-4 py-2">
        <p className="font-medium">
          {user.displayName}
          {user.isAdmin && (
            <span className="ml-2 rounded border border-green-200 bg-green-100 px-1.5 py-0.5 text-xs font-semibold text-green-900">
              Admin
            </span>
          )}
        </p>
        <p className="text-xs text-slate-500">
          {user.username}
          {user.email ? ` · ${user.email}` : ''}
        </p>
      </td>
      <td className="px-4 py-2">
        <select value={department} onChange={(e) => setDepartment(e.target.value)} disabled={busy} className={selectClass}>
          <option value="">Not set</option>
          {branches.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </td>
      <td className="px-4 py-2">
        <select value={workRole} onChange={(e) => setWorkRole(e.target.value)} disabled={busy} className={selectClass}>
          <option value="">Not set</option>
          {roles.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </td>
      <td className="px-4 py-2">
        <span className={user.active ? 'text-green-800' : 'font-medium text-red-700'}>{user.active ? 'Active' : 'Disabled'}</span>
      </td>
      <td className="px-4 py-2 text-slate-600">{user.lastSignIn}</td>
      <td className="px-4 py-2">
        <div className="flex flex-wrap gap-2">
          {changed && (
            <button type="button" onClick={save} disabled={busy} className="min-h-9 rounded bg-green-800 px-3 py-1 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50">
              Save
            </button>
          )}
          {!isMe && (
            <button type="button" onClick={() => apply({ active: !user.active })} disabled={busy} className={buttonClass}>
              {user.active ? 'Disable' : 'Enable'}
            </button>
          )}
          {!isMe && user.isAdmin && (
            <button type="button" onClick={() => apply({ isAdmin: false })} disabled={busy} className={buttonClass}>
              Remove admin
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-1 text-xs text-red-700">
            {error}
          </p>
        )}
      </td>
    </tr>
  );
}
