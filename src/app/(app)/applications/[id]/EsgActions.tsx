'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CATEGORIES, COMMENT_MAX, type Category, type SendBackTo, esgFieldRules, parseEsgRequest } from '@/applications/review';

interface Props {
  id: number;
  /** COMPLETED applications can only be sent back. */
  status: 'WITH_ESG' | 'REFERRED' | 'COMPLETED';
  /** The category the form's rules produced. Null for an exclusion-list referral. */
  recommended: Category | null;
  /** An exclusion-list referral has no supervisor to send it back to. */
  hasSupervisor: boolean;
}

const area = 'mt-1 w-full rounded border border-slate-300 bg-white p-3 text-sm';

/** The ESG Unit's decision: the final category and what goes with it, or send it back. */
export function EsgActions({ id, status, recommended, hasSupervisor }: Props) {
  const router = useRouter();
  const [category, setCategory] = useState<Category | ''>(recommended ?? '');
  const [reason, setReason] = useState('');
  const [comment, setComment] = useState('');
  const [response, setResponse] = useState('');
  const [nextStep, setNextStep] = useState('');
  const [backTo, setBackTo] = useState<SendBackTo>('RM');
  const [backComment, setBackComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const completeBody = { action: 'COMPLETE', approvedCategory: category, categoryChangeReason: reason, comment, response, nextStep };
  const backBody = { action: 'SEND_BACK', to: backTo, comment: backComment };
  // The same rules the server applies, so the button is only enabled when the server will accept it.
  const completeCheck = parseEsgRequest(completeBody, recommended);
  const backCheck = parseEsgRequest(backBody, recommended);
  const changed = recommended !== null && category !== '' && category !== recommended;
  const rules = category ? esgFieldRules(category) : null;

  async function send(body: object, question: string) {
    if (!window.confirm(question)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/applications/${id}/esg-review`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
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

  return (
    <section aria-labelledby="esg-review" className="space-y-6 rounded-lg border border-green-200 bg-green-50/50 p-4">
      <h2 id="esg-review" className="text-lg font-semibold">
        ESG Unit review
      </h2>

      {status !== 'COMPLETED' && (
        <div>
          <h3 className="font-medium">Decision</h3>
          <p className="mt-1 text-sm text-slate-600">
            {recommended ? `The form’s rules recommend Category ${recommended}.` : 'This was referred because of the exclusion list, so there is no recommended category.'} Choose the final category.
          </p>

          <label htmlFor="esg-category" className="mt-3 block text-sm font-medium">
            Final category <span className="text-red-700">*</span>
          </label>
          <select id="esg-category" value={category} onChange={(e) => setCategory(e.target.value as Category | '')} className="mt-1 min-h-10 rounded border border-slate-300 bg-white px-3 text-sm">
            <option value="">Choose a category</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                Category {c}
                {c === recommended ? ' (recommended)' : ''}
              </option>
            ))}
          </select>

          {changed && (
            <div className="mt-3">
              <label htmlFor="esg-reason" className="block text-sm font-medium">
                Reason for changing the category <span className="text-red-700">*</span>
              </label>
              <textarea id="esg-reason" rows={2} maxLength={COMMENT_MAX} value={reason} onChange={(e) => setReason(e.target.value)} className={area} />
            </div>
          )}

          {rules?.comment.show && (
            <div className="mt-3">
              <label htmlFor="esg-comment" className="block text-sm font-medium">
                Your comment {rules.comment.required ? <span className="text-red-700">*</span> : '(optional)'}
              </label>
              <textarea id="esg-comment" rows={3} maxLength={COMMENT_MAX} value={comment} onChange={(e) => setComment(e.target.value)} className={area} />
            </div>
          )}
          {rules?.response.show && (
            <div className="mt-3">
              <label htmlFor="esg-response" className="block text-sm font-medium">
                Response to the RM and supervisor <span className="text-red-700">*</span>
              </label>
              <textarea id="esg-response" rows={3} maxLength={COMMENT_MAX} value={response} onChange={(e) => setResponse(e.target.value)} className={area} />
            </div>
          )}
          {rules?.nextStep.show && (
            <div className="mt-3">
              <label htmlFor="esg-next-step" className="block text-sm font-medium">
                Next step <span className="text-red-700">*</span>
              </label>
              <textarea id="esg-next-step" rows={2} maxLength={COMMENT_MAX} value={nextStep} onChange={(e) => setNextStep(e.target.value)} className={area} />
            </div>
          )}

          <button
            type="button"
            disabled={busy || !completeCheck.ok}
            onClick={() => send(completeBody, `Complete this application as Category ${category}? The RM${hasSupervisor ? ' and supervisor' : ''} will be told.`)}
            className="mt-4 min-h-10 rounded bg-green-800 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Complete
          </button>
          {!completeCheck.ok && <p className="mt-2 text-xs text-slate-600">{completeCheck.error}</p>}
        </div>
      )}

      <div className={status !== 'COMPLETED' ? 'border-t border-green-200 pt-4' : ''}>
        <h3 className="font-medium">Send back</h3>
        <p className="mt-1 text-sm text-slate-600">{status === 'COMPLETED' ? 'This application is completed. You can still send it back, which withdraws the decision.' : 'Not ready to decide? Send it back with a comment.'}</p>

        <label htmlFor="esg-back-to" className="mt-3 block text-sm font-medium">
          Send back to
        </label>
        <select id="esg-back-to" value={backTo} onChange={(e) => setBackTo(e.target.value as SendBackTo)} className="mt-1 min-h-10 rounded border border-slate-300 bg-white px-3 text-sm">
          <option value="RM">The RM</option>
          {hasSupervisor && <option value="SUPERVISOR">The supervisor</option>}
          {hasSupervisor && <option value="BOTH">The RM and the supervisor</option>}
        </select>

        <label htmlFor="esg-back-comment" className="mt-3 block text-sm font-medium">
          Comment <span className="text-red-700">*</span>
        </label>
        <textarea id="esg-back-comment" rows={3} maxLength={COMMENT_MAX} value={backComment} onChange={(e) => setBackComment(e.target.value)} className={area} />

        <button
          type="button"
          disabled={busy || !backCheck.ok}
          onClick={() => send(backBody, 'Send this application back?')}
          className="mt-3 min-h-10 rounded border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Send back
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
    </section>
  );
}
