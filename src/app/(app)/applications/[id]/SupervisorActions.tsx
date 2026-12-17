'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { COMMENT_MAX, signedLabel } from '@/applications/review';

/** The supervisor's comment, signature and the two ways to finish: send to the ESG Unit, or back to the RM. */
export function SupervisorActions({ id, supervisorName }: { id: number; supervisorName: string }) {
  const router = useRouter();
  const [comment, setComment] = useState('');
  const [signed, setSigned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(action: 'SEND_TO_ESG' | 'SEND_BACK') {
    const question = action === 'SEND_TO_ESG' ? 'Sign and send this application to the ESG Unit?' : 'Send this application back to the RM?';
    if (!window.confirm(question)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/applications/${id}/supervisor-review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, comment, signed }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error ?? 'Something went wrong. Please try again.');
        return;
      }
      router.refresh();
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const hasComment = comment.trim().length > 0;

  return (
    <section aria-labelledby="supervisor-review" className="rounded-lg border border-green-200 bg-green-50/50 p-4">
      <h2 id="supervisor-review" className="text-lg font-semibold">
        Supervisor review
      </h2>
      <p className="mt-1 text-sm text-slate-600">Read the application, add your comment and sign. Then send it to the ESG Unit, or back to the RM to be changed.</p>

      <label htmlFor="supervisor-comment" className="mt-4 block text-sm font-medium">
        Your comment <span className="text-red-700">*</span>
      </label>
      <textarea
        id="supervisor-comment"
        value={comment}
        maxLength={COMMENT_MAX}
        rows={4}
        onChange={(e) => setComment(e.target.value)}
        className="mt-1 w-full rounded border border-slate-300 bg-white p-3 text-sm"
      />

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={signed} onChange={(e) => setSigned(e.target.checked)} className="mt-1 size-4" />
          <span>I have reviewed this application and sign it as {supervisorName}.</span>
        </label>
        <div>
          <label htmlFor="supervisor-signature" className="block text-sm font-medium">
            Signed
          </label>
          <input
            id="supervisor-signature"
            readOnly
            value={signed ? signedLabel(supervisorName) : ''}
            placeholder="Not signed yet"
            className="mt-1 min-h-10 w-full rounded border border-slate-300 bg-slate-100 px-3 text-sm"
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || !hasComment || !signed}
          onClick={() => send('SEND_TO_ESG')}
          className="min-h-10 rounded bg-green-800 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Sign and send to ESG Unit
        </button>
        <button
          type="button"
          disabled={busy || !hasComment}
          onClick={() => send('SEND_BACK')}
          className="min-h-10 rounded border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Send back to RM
        </button>
      </div>
    </section>
  );
}
