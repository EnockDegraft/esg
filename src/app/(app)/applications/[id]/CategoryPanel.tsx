'use client';

import { type Category, type EvaluationResult, type FiredRule, currentEngine } from '@/rules-engine';
import type { PageNo } from './pages';

const engine = currentEngine;
const RULE_TEXT = new Map<string, string>([
  ...engine.ruleSet.triggersB.map((r) => [r.id, r.description ?? r.id] as [string, string]),
  [engine.ruleSet.categoryA.id, engine.ruleSet.categoryA.description ?? 'Category A'],
]);
const OPTION_LABEL = new Map(engine.form.questions.flatMap((q) => (q.options ?? []).map((o) => [o.code, o.label] as [string, string])));

/** "row 51" for a question key, the option's label for a ticked document, otherwise the code. */
const describeMatch = (m: string) => {
  const q = engine.questions.get(m);
  return q ? `row ${q.row}` : (OPTION_LABEL.get(m) ?? m);
};

const BADGE: Record<string, string> = {
  A: 'bg-rose-100 text-rose-900 border-rose-200',
  B: 'bg-amber-100 text-amber-900 border-amber-200',
  C: 'bg-green-100 text-green-900 border-green-200',
};

/** The result the server recorded on submit, sent to the browser with ISO dates. */
export interface OfficialView {
  category: Category | null;
  blocked: boolean;
  ruleSetVersion: number;
  firedRules: FiredRule[];
  computedAt: string;
}

interface Props {
  result: EvaluationResult;
  /** Once submitted, the recorded result is shown instead of the live preview. */
  official: OfficialView | null;
  /** Required questions still blank, per page that has any. */
  missingByPage: readonly { page: PageNo; short: string; count: number }[];
  go: (page: PageNo) => void;
}

/**
 * Live "Recommended initial categorization (automated)" (row 78). A preview only: the server works the
 * category out again from the saved answers on submit, and that is the one recorded.
 */
export function CategoryPanel({ result: live, official, missingByPage, go }: Props) {
  const result = official ? { ...live, category: official.category, firedRules: official.firedRules, ruleSetVersion: official.ruleSetVersion } : live;
  const triggers = result.firedRules.filter((f) => f.id !== engine.ruleSet.categoryA.id);
  const headline = result.category
    ? `Category ${result.category}`
    : triggers.length > 0
      ? 'Category A or B'
      : 'Not yet determined';
  const explanation = result.category
    ? result.category === 'C'
      ? 'Activities with minimal or no material adverse E&S risks and impacts. Sections 5.5, 5.6 and the preliminary E&S information do not apply.'
      : null
    : triggers.length > 0
      ? 'A "Category B" trigger applies. Sections 5.5 and 5.6 decide between A and B.'
      : 'Answer the screening questions to settle the category.';

  const totalMissing = missingByPage.reduce((n, m) => n + m.count, 0);

  const details = (
    <>
      {explanation && <p className="mt-2 text-slate-600">{explanation}</p>}

      {missingByPage.length > 0 && (
        <div className="mt-2">
          <p className="text-slate-600">Still to answer:</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {missingByPage.map((m) => (
              <button
                key={m.page}
                type="button"
                onClick={() => go(m.page)}
                className="inline-flex min-h-10 items-center rounded border border-slate-300 bg-white px-3 text-green-800 hover:bg-slate-50"
              >
                Page {m.page} {m.short} ({m.count})
              </button>
            ))}
          </div>
        </div>
      )}

      <details className="mt-2">
        <summary className="flex min-h-10 cursor-pointer items-center text-slate-600 hover:text-slate-900">Why this result?</summary>
        {result.firedRules.length === 0 ? (
          <p className="mt-2 text-slate-600">No Category B trigger has been found so far.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {result.firedRules.map((f) => (
              <li key={f.id}>
                <span className="text-slate-800">{RULE_TEXT.get(f.id) ?? f.id}</span>
                {f.matched.length > 0 && <span className="block text-xs text-slate-500">Matched: {f.matched.map(describeMatch).join(', ')}</span>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-slate-500">
          {official
            ? `Recorded by the system when the form was submitted on ${new Date(official.computedAt).toLocaleString('en-GB')} (rule set version ${official.ruleSetVersion}).`
            : `This is a preview. The category is worked out again from the saved answers when the form is submitted (rule set version ${result.ruleSetVersion}).`}
        </p>
      </details>
    </>
  );

  return (
    <aside aria-label="Recommended initial categorization" className="mt-4 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm sm:py-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          <span className="sm:hidden">Category (automated){official ? ', recorded' : ''}</span>
          <span className="hidden sm:inline">Recommended initial categorization (automated){official ? ', recorded' : ''}</span>
        </span>
        <span
          role="status"
          aria-live="polite"
          className={`rounded border px-2.5 py-0.5 font-semibold ${result.category ? BADGE[result.category] : 'border-slate-200 bg-slate-100 text-slate-700'}`}
        >
          {headline}
        </span>
      </div>

      {/* Larger screens: everything shown. Phones: one line, details on tap, so the questions stay near the top. */}
      <div className="hidden sm:block">{details}</div>
      <details className="sm:hidden">
        <summary className="flex min-h-10 cursor-pointer items-center text-slate-600">
          {totalMissing > 0 ? `${totalMissing} still to answer · Details` : 'Details'}
        </summary>
        {details}
      </details>
    </aside>
  );
}
