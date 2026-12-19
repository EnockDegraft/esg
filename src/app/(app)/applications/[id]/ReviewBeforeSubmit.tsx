'use client';

import { useEffect, useRef } from 'react';
import type { SummarySection } from '@/applications/summary';

interface Props {
  sections: SummarySection[];
  /** For example "Category B", or that it is referred to the ESG Unit. */
  categoryText: string;
  /** Who it goes to: the chosen supervisor, or the ESG Unit for an exclusion-list referral. */
  goesTo: string;
  submitting: boolean;
  error: string;
  submitLabel: string;
  onBack: () => void;
  onSubmit: () => void;
}

/**
 * The last look before submitting: the whole form as it will be sent, the category it gives, who it goes to,
 * and a clear warning that it cannot be edited afterwards. Covers the page until the RM goes back or submits.
 */
export function ReviewBeforeSubmit({ sections, categoryText, goesTo, submitting, error, submitLabel, onBack, onSubmit }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Read the latest values inside the key handler, so the effect below runs once and focus is not pulled back on every render.
  const live = useRef({ onBack, submitting });
  live.current = { onBack, submitting };

  useEffect(() => {
    heading.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !live.current.submitting) live.current.onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="review-heading" className="fixed inset-0 z-50 overflow-y-auto bg-slate-50">
      <div className="mx-auto max-w-4xl px-4 py-6">
        <h2 id="review-heading" ref={heading} tabIndex={-1} className="text-2xl font-bold outline-none">
          Review before you submit
        </h2>

        <div role="alert" className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">You cannot edit this application after you submit it.</p>
          <p className="mt-1">Read every answer below. If something is wrong, go back and fix it now. Once it is submitted, only your supervisor or the ESG Unit can send it back to you.</p>
        </div>

        <dl className="mt-4 grid gap-3 rounded-lg border border-slate-200 bg-white p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-600">Recommended category</dt>
            <dd className="text-lg font-semibold">{categoryText}</dd>
          </div>
          <div>
            <dt className="text-slate-600">It goes to</dt>
            <dd className="text-lg font-semibold">{goesTo}</dd>
          </div>
        </dl>

        <div className="mt-4 space-y-4">
          {sections.map((s) => (
            <section key={s.title} className="rounded-lg border border-slate-200 bg-white p-4">
              <h3 className="font-semibold">{s.title}</h3>
              {s.note && <p className="mt-1 text-sm italic text-slate-600">{s.note}</p>}
              <dl className="mt-3 space-y-2 text-sm">
                {s.rows.map((r, i) => (
                  <div key={`${r.label}-${i}`}>
                    <dt className="text-slate-600">
                      {r.row ? `Row ${r.row}. ` : ''}
                      {r.label}
                    </dt>
                    <dd className="whitespace-pre-wrap font-medium">{r.value}</dd>
                    {r.comment && <dd className="whitespace-pre-wrap italic text-slate-600">Comments: {r.comment}</dd>}
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>

        <div className="sticky bottom-0 -mx-4 mt-6 border-t border-slate-200 bg-slate-50 px-4 py-3">
          {error && (
            <p role="alert" className="mb-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            <button type="button" onClick={onBack} disabled={submitting} className="inline-flex min-h-11 items-center justify-center rounded border border-slate-300 bg-white px-4 py-2 text-sm hover:bg-slate-100 disabled:opacity-50">
              ← Back to the form
            </button>
            <button type="button" onClick={onSubmit} disabled={submitting} className="inline-flex min-h-11 items-center justify-center rounded bg-green-800 px-6 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50">
              {submitting ? 'Submitting…' : submitLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
