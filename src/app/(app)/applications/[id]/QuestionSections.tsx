'use client';

import { type AnswerValue, COMMENT_MAX } from '@/applications/answers';
import { type Question, currentEngine } from '@/rules-engine';

/**
 * Sections of yes/no, choice and number questions, each with a "Comments / Details" box, as in the
 * Excel (Question | Response | Comments / Details). Questions and labels come from the form definition.
 * Used for sections 5.1-5.6 and 7.
 */
interface Props {
  sectionIds: readonly string[];
  answers: Readonly<Record<string, AnswerValue>>;
  comments: Readonly<Record<string, string | null>>;
  errors: Readonly<Record<string, string>>;
  /** Required questions still blank, from the rules engine. */
  missing: ReadonlySet<string>;
  readOnly: boolean;
  setAnswer: (key: string, value: AnswerValue) => void;
  setComment: (key: string, value: string) => void;
  /** Text shown under a section heading, keyed by section id. */
  notes?: Readonly<Record<string, string>>;
}

export function QuestionSections({ sectionIds, notes, ...rest }: Props) {
  return (
    <>
      {sectionIds.map((sectionId) => {
        const section = currentEngine.form.sections.find((s) => s.id === sectionId);
        const questions = currentEngine.form.questions.filter((q) => q.section === sectionId);
        if (!section || questions.length === 0) return null;
        const required = questions.filter((q) => q.required);
        const answered = required.filter((q) => !rest.missing.has(q.key)).length;
        return (
          <section key={sectionId} className="mt-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold">{section.title}</h2>
              {required.length > 0 && (
                <span className={`text-xs ${answered === required.length ? 'text-green-800' : 'text-slate-500'}`}>
                  {answered} of {required.length} answered
                </span>
              )}
            </div>
            {notes?.[sectionId] && <p className="mt-1 text-sm text-slate-600">{notes[sectionId]}</p>}
            <ol className="mt-2">
              {questions.map((q) => (
                <QuestionRow key={q.key} question={q} {...rest} />
              ))}
            </ol>
          </section>
        );
      })}
    </>
  );
}

type RowProps = Omit<Props, 'sectionIds' | 'notes'> & { question: Question };

function QuestionRow({ question: q, answers, comments, errors, readOnly, setAnswer, setComment }: RowProps) {
  const value = answers[q.key] ?? null;
  const labelId = `q-${q.key}`;
  const error = errors[`a:${q.key}`];
  const commentError = errors[`c:${q.key}`];

  return (
    <li className="grid gap-3 border-t border-slate-100 py-3 first:border-t-0 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-6">
      <div>
        <p id={labelId} className="text-sm">
          {q.label}
          <span className="ml-2 font-mono text-xs text-slate-400">row {q.row}</span>
        </p>
        <div className="mt-2">
          {q.type === 'yesno' && <YesNo name={q.key} labelId={labelId} value={value} readOnly={readOnly} onChange={(v) => setAnswer(q.key, v)} />}
          {q.type === 'select' && (
            <select
              aria-labelledby={labelId}
              className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-50"
              value={typeof value === 'string' ? value : ''}
              disabled={readOnly}
              onChange={(e) => setAnswer(q.key, e.target.value || null)}
            >
              <option value="">Select…</option>
              {q.options?.map((o) => (
                <option key={o.code} value={o.code}>
                  {o.label}
                </option>
              ))}
            </select>
          )}
          {q.type === 'number' && (
            <input
              type="number"
              inputMode="decimal"
              min={0}
              aria-labelledby={labelId}
              className="w-full max-w-48 rounded border border-slate-300 px-3 py-2 text-sm tabular-nums disabled:bg-slate-50"
              value={typeof value === 'number' ? value : ''}
              disabled={readOnly}
              onChange={(e) => setAnswer(q.key, e.target.value === '' ? null : Number(e.target.value))}
            />
          )}
          {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
        </div>
      </div>
      <div>
        <label htmlFor={`c-${q.key}`} className="block text-xs font-medium text-slate-600">
          Comments / details
        </label>
        <textarea
          id={`c-${q.key}`}
          rows={2}
          maxLength={COMMENT_MAX}
          className={`mt-1 w-full rounded border px-3 py-1.5 text-sm disabled:bg-slate-50 ${commentError ? 'border-red-400 bg-red-50' : 'border-slate-300'}`}
          value={comments[q.key] ?? ''}
          disabled={readOnly}
          onChange={(e) => setComment(q.key, e.target.value)}
        />
        {commentError && <p className="mt-1 text-xs text-red-700">{commentError}</p>}
      </div>
    </li>
  );
}

function YesNo({
  name,
  labelId,
  value,
  readOnly,
  onChange,
}: {
  name: string;
  labelId: string;
  value: AnswerValue;
  readOnly: boolean;
  onChange: (v: 'Yes' | 'No' | null) => void;
}) {
  return (
    <div role="radiogroup" aria-labelledby={labelId} className="flex flex-wrap items-center gap-2">
      {(['Yes', 'No'] as const).map((option) => {
        const checked = value === option;
        return (
          <label
            key={option}
            className={`flex min-h-11 min-w-20 items-center gap-2 rounded border px-4 py-1.5 text-sm ${
              checked ? 'border-green-700 bg-green-50 font-medium' : 'border-slate-300 bg-white'
            } ${readOnly ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
          >
            <input type="radio" name={name} value={option} checked={checked} disabled={readOnly} onChange={() => onChange(option)} />
            {option}
          </label>
        );
      })}
      {value !== null && !readOnly && (
        <button type="button" onClick={() => onChange(null)} className="min-h-11 px-2 text-xs text-slate-500 underline hover:text-slate-700">
          Clear
        </button>
      )}
    </div>
  );
}
