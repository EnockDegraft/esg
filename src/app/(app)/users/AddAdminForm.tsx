'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** Admins cannot pick themselves on first sign-in. An existing admin adds them here by AD username. */
export function AddAdminForm() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        setMessage({ ok: true, text: `${username} is now an admin.` });
        setUsername('');
        router.refresh();
      } else {
        setMessage({ ok: false, text: body.error ?? 'Could not add the admin.' });
      }
    } catch {
      setMessage({ ok: false, text: 'Could not reach the server. Try again.' });
    }
    setBusy(false);
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 rounded-lg border border-slate-200 bg-white p-4">
      <label htmlFor="admin-username" className="block text-sm font-medium">
        Add an admin
      </label>
      <p className="text-xs text-slate-500">Enter their AD username. They fill in their name and email when they first sign in.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          id="admin-username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="e.g. jmensah"
          required
          className="min-h-10 w-64 rounded border border-slate-300 px-3 py-1 text-sm"
        />
        <button
          type="submit"
          disabled={busy}
          className="min-h-10 rounded bg-green-800 px-4 py-1 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
        >
          {busy ? 'Adding…' : 'Add admin'}
        </button>
      </div>
      {message && (
        <p role="alert" className={`mt-2 text-sm ${message.ok ? 'text-green-800' : 'text-red-700'}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}
