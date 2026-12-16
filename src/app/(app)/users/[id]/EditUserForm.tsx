'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

interface Props {
  user: { id: number; branchId: number | null; workRole: string; isAdmin: boolean; active: boolean };
  /** An admin cannot disable themselves or remove their own admin access. */
  isMe: boolean;
  branches: { id: number; name: string }[];
  roles: { value: string; label: string }[];
}

const fieldClass = 'mt-1 w-full rounded border border-slate-300 px-3 py-2 text-sm';

export function EditUserForm({ user, isMe, branches, roles }: Props) {
  const router = useRouter();
  const [branchId, setBranchId] = useState(String(user.branchId ?? ''));
  const [workRole, setWorkRole] = useState(user.workRole);
  const [isAdmin, setIsAdmin] = useState(user.isAdmin);
  const [active, setActive] = useState(user.active);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();

    // Send only what changed, so an unchanged field can never fail validation.
    const changes: Record<string, string | number | boolean> = {};
    if (branchId !== String(user.branchId ?? '')) changes.branchId = Number(branchId);
    if (workRole !== user.workRole) changes.workRole = workRole;
    if (isAdmin !== user.isAdmin) changes.isAdmin = isAdmin;
    if (active !== user.active) changes.active = active;
    if (Object.keys(changes).length === 0) {
      router.push('/users');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes),
      });
      if (res.ok) {
        router.push('/users');
        router.refresh();
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? 'Could not save the changes.');
    } catch {
      setError('Could not reach the server. Try again.');
    }
    setBusy(false);
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4 rounded-lg border border-slate-200 bg-white p-4">
      <div>
        <label htmlFor="branch" className="block text-sm font-medium">
          Branch or department
        </label>
        <select id="branch" value={branchId} onChange={(e) => setBranchId(e.target.value)} className={fieldClass}>
          {user.branchId === null && <option value="">Not set</option>}
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="role" className="block text-sm font-medium">
          Role
        </label>
        <select id="role" value={workRole} onChange={(e) => setWorkRole(e.target.value)} className={fieldClass}>
          {!user.workRole && <option value="">Not set</option>}
          {roles.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={isAdmin} onChange={(e) => setIsAdmin(e.target.checked)} disabled={isMe} />
        Admin access
      </label>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} disabled={isMe} />
        Account active (untick to block this user from the system)
      </label>

      {isMe && <p className="text-xs text-slate-500">You cannot disable your own account or remove your own admin access.</p>}

      {error && (
        <p role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      )}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={busy}
          className="min-h-10 rounded bg-green-800 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-60"
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
        <Link href="/users" className="min-h-10 rounded border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100">
          Cancel
        </Link>
      </div>
    </form>
  );
}
