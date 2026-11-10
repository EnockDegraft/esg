'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** Starts a draft on the server, then opens it. */
export function NewApplicationButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const start = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/applications', { method: 'POST' });
      const body = (await res.json().catch(() => ({}))) as { id?: number; error?: string };
      if (!res.ok || !body.id) throw new Error(body.error ?? 'Could not start a new application.');
      router.push(`/applications/${body.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start a new application.');
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={start}
        disabled={busy}
        className="min-h-11 rounded bg-green-800 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
      >
        {busy ? 'Starting…' : 'New application'}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
