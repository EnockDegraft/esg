'use client';

import type { ReactNode } from 'react';
import { COMMENT_MAX } from '@/applications/answers';
import { currentEngine } from '@/rules-engine';

const question = currentEngine.questions.get('exclusion_list');

interface Props {
  value: string | number | string[] | null;
  comment: string;
  error?: string;
  commentError?: string;
  readOnly: boolean;
  onChange: (value: 'Yes' | 'No' | null) => void;
  onCommentChange: (value: string) => void;
  /** Attach control for the exclusion list screening form. */
  upload: ReactNode;
}

/** Section 3 (rows 24-26): exclusion list screening. Yes closes the rest of the form; the RM then submits it as a referral to the ESG Unit. */
export function ExclusionSection({ value, comment, error, commentError, readOnly, onChange, onCommentChange, upload }: Props) {
  return (
    <section className="mt-2 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="font-semibold">3. Exclusion list screening</h2>
      <p className="mt-1 text-sm text-slate-600">
        If Yes, refer to the ESG Unit. Exclusion screening applies to every request, including Category C.
      </p>

      <fieldset className="mt-4">
        <legend className="text-sm font-medium">
          {question?.label}
          <span className="ml-2 font-mono text-xs font-normal text-slate-400">row 25</span>
        </legend>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {(['Yes', 'No'] as const).map((option) => {
            const checked = value === option;
            return (
              <label
                key={option}
                className={`flex min-h-11 min-w-20 cursor-pointer items-center gap-2 rounded border px-4 py-2 text-sm ${
                  checked ? 'border-green-700 bg-green-50 font-medium' : 'border-slate-300 bg-white'
                } ${readOnly ? 'cursor-not-allowed opacity-70' : ''}`}
              >
                <input type="radio" name="exclusion_list" value={option} checked={checked} disabled={readOnly} onChange={() => onChange(option)} />
                {option}
              </label>
            );
          })}
          {value !== null && !readOnly && (
            <button type="button" onClick={() => onChange(null)} className="min-h-11 px-2 text-sm text-slate-500 underline hover:text-slate-700">
              Clear
            </button>
          )}
        </div>
        {value === null && <p className="mt-1 text-xs text-amber-700">An answer is needed.</p>}
        {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
      </fieldset>

      <div className="mt-4">
        <label htmlFor="c-exclusion_list" className="block text-sm font-medium">
          Comments / evidence
        </label>
        <textarea
          id="c-exclusion_list"
          rows={4}
          maxLength={COMMENT_MAX}
          className={`mt-1 w-full rounded border px-3 py-2 text-sm disabled:bg-slate-50 ${commentError ? 'border-red-400 bg-red-50' : 'border-slate-300'}`}
          value={comment}
          disabled={readOnly}
          onChange={(e) => onCommentChange(e.target.value)}
        />
        {commentError && <p className="mt-1 text-xs text-red-700">{commentError}</p>}
      </div>

      <div className="mt-4">
        <p className="text-sm font-medium">Exclusion list screening form</p>
        {upload}
      </div>
    </section>
  );
}
