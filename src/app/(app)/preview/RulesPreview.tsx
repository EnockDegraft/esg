'use client';

import { useMemo, useState } from 'react';
import {
  AnswerValidationError,
  type AnswerIssue,
  type Answers,
  type EvaluationResult,
  type Question,
  currentEngine as engine,
  evaluate,
} from '@/rules-engine';
// Temporary page: reuses the test baseline and golden scenarios as starting points.
import { baselineC } from '@/rules-engine/test/fixtures';
import golden from '@/rules-engine/test/golden/scenarios.json';

const ruleText = new Map<string, string>([
  ...engine.ruleSet.block.map((r) => [r.id, r.message] as [string, string]),
  ...engine.ruleSet.triggersB.map((r) => [r.id, r.description ?? r.id] as [string, string]),
  [engine.ruleSet.categoryA.id, engine.ruleSet.categoryA.description ?? 'Category A'],
]);

const describeMatch = (m: string) => {
  const q = engine.questions.get(m);
  return q ? `row ${q.row}` : m;
};

const categoryStyle: Record<string, string> = {
  A: 'bg-red-100 text-red-800 border-red-300',
  B: 'bg-amber-100 text-amber-800 border-amber-300',
  C: 'bg-green-100 text-green-800 border-green-300',
  none: 'bg-slate-100 text-slate-600 border-slate-300',
};

type Outcome = { result: EvaluationResult; issues?: undefined } | { result?: undefined; issues: AnswerIssue[] };

export function RulesPreview() {
  const [answers, setAnswers] = useState<Answers>({});
  const [submitted, setSubmitted] = useState(false);

  const outcome: Outcome = useMemo(() => {
    try {
      return { result: evaluate(engine, answers) };
    } catch (e) {
      if (e instanceof AnswerValidationError) return { issues: e.issues };
      throw e;
    }
  }, [answers]);

  const setAnswer = (key: string, value: unknown) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
    setSubmitted(false);
  };

  const loadScenario = (id: string) => {
    if (id === 'baseline') return setAnswers(baselineC());
    const s = golden.scenarios.find((x) => x.id === id);
    if (!s) return;
    setAnswers({ ...baselineC(), ...s.changes });
    setSubmitted(false);
  };

  const result = outcome.result;
  const missing = new Set(result?.missing ?? []);
  const sections = engine.form.sections.filter((s) => engine.form.questions.some((q) => q.section === s.id));

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <header className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Temporary test page · nothing is saved
        </p>
        <h1 className="text-2xl font-bold">ESRM rules preview</h1>
        <p className="mt-1 text-sm text-slate-600">
          Answer the screening questions and watch the category, fired rules and visible sections update. Rule set v
          {engine.ruleSet.version} · form v{engine.form.version}.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <select
            className="w-full min-w-0 max-w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm sm:w-auto"
            value=""
            onChange={(e) => loadScenario(e.target.value)}
            aria-label="Load a scenario"
          >
            <option value="">Load a scenario…</option>
            <option value="baseline">Baseline: complete Category C form</option>
            {golden.scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id} {s.title} (expected {s.expected.blocked ? 'blocked' : s.expected.category})
              </option>
            ))}
          </select>
          <button
            type="button"
            className="rounded border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-100"
            onClick={() => setAnswers({})}
          >
            Clear all
          </button>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <main className="order-2 space-y-4 lg:order-1">
          {sections.map((s) => {
            const visible = result ? result.visibleSections.includes(s.id) : true;
            // Exclusion list = Yes: the form stops at section 3 and later sections are not shown at all.
            if (!visible && result?.blocked) return null;
            if (!visible) {
              return (
                <section key={s.id} className="rounded-lg border border-dashed border-slate-300 px-4 py-3 text-sm text-slate-500">
                  <span className="font-medium">{s.title}</span> · hidden (no Category B trigger yet)
                </section>
              );
            }
            return (
              <section key={s.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                <h2 className="mb-3 font-semibold">{s.title}</h2>
                <div className="space-y-4">
                  {engine.form.questions
                    .filter((q) => q.section === s.id)
                    .map((q) => (
                      <Field
                        key={q.key}
                        q={q}
                        value={answers[q.key]}
                        missing={missing.has(q.key)}
                        onChange={(v) => setAnswer(q.key, v)}
                      />
                    ))}
                </div>
              </section>
            );
          })}
          {result?.blocked && (
            <div className="flex items-center justify-end gap-3">
              {submitted && <p className="text-sm text-slate-500" role="status">Preview only: nothing is saved.</p>}
              <button
                type="button"
                className="rounded bg-green-800 px-6 py-2 text-sm font-medium text-white hover:bg-green-700"
                onClick={() => setSubmitted(true)}
              >
                Submit
              </button>
            </div>
          )}
        </main>

        <aside className="order-1 lg:order-2">
          <div className="space-y-4 lg:sticky lg:top-4">
            <ResultPanel outcome={outcome} answers={answers} />
          </div>
        </aside>
      </div>

    </div>
  );
}

function Field({
  q,
  value,
  missing,
  onChange,
}: {
  q: Question;
  value: unknown;
  missing: boolean;
  onChange: (v: unknown) => void;
}) {
  const id = `q-${q.key}`;
  return (
    <div id={id} className={`rounded p-2 ${missing ? 'bg-amber-50 ring-1 ring-amber-300' : ''}`}>
      <label htmlFor={q.type === 'yesno' || q.type === 'multiselect' ? undefined : `${id}-input`} className="block text-sm">
        <span className="mr-2 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">row {q.row}</span>
        {q.label}
        {q.required && <span className="text-red-600"> *</span>}
      </label>
      <div className="mt-2">
        {q.type === 'yesno' && (
          <div className="flex gap-2" role="radiogroup" aria-label={q.label}>
            {['Yes', 'No'].map((opt) => (
              <button
                key={opt}
                type="button"
                role="radio"
                aria-checked={value === opt}
                onClick={() => onChange(value === opt ? undefined : opt)}
                className={`rounded border px-4 py-1.5 text-sm ${
                  value === opt ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white hover:bg-slate-100'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        )}
        {q.type === 'select' && (
          <select
            id={`${id}-input`}
            className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => onChange(e.target.value || undefined)}
          >
            <option value="">Select…</option>
            {q.options?.map((o) => (
              <option key={o.code} value={o.code}>
                {o.label}
              </option>
            ))}
          </select>
        )}
        {q.type === 'multiselect' && (
          <div className="grid gap-1 sm:grid-cols-2">
            {q.options?.map((o) => {
              const list = Array.isArray(value) ? (value as string[]) : [];
              const checked = list.includes(o.code);
              return (
                <label key={o.code} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onChange(checked ? list.filter((c) => c !== o.code) : [...list, o.code])}
                  />
                  {o.label}
                </label>
              );
            })}
          </div>
        )}
        {q.type === 'text' && (
          <input
            id={`${id}-input`}
            type="text"
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
        {q.type === 'number' && (
          <input
            id={`${id}-input`}
            type="number"
            min={0}
            className="w-40 rounded border border-slate-300 px-3 py-2 text-sm"
            value={typeof value === 'number' ? value : ''}
            onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
          />
        )}
      </div>
    </div>
  );
}

function ResultPanel({ outcome, answers }: { outcome: Outcome; answers: Answers }) {
  if (outcome.issues) {
    return (
      <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800">
        <p className="font-semibold">Invalid answers</p>
        <ul className="mt-2 list-disc pl-5">
          {outcome.issues.map((i) => (
            <li key={i.key}>
              {i.key}: {i.message}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const r = outcome.result;
  const cat = r.category ?? 'none';

  return (
    <>
      <div className={`rounded-lg border p-4 ${r.blocked ? categoryStyle.A : categoryStyle[cat]}`}>
        <p className="text-xs font-semibold uppercase tracking-wide opacity-80">Initial categorization</p>
        <p className="mt-1 text-3xl font-bold">
          {r.blocked ? 'Blocked' : r.category ? `Category ${r.category}` : 'Not yet determined'}
        </p>
        {!r.blocked && !r.category && (
          <p className="mt-1 text-sm">Answer the highlighted questions to settle the category.</p>
        )}
      </div>

      <PanelBox title={`Rules fired (${r.firedRules.length})`}>
        {r.firedRules.length === 0 ? (
          <p className="text-slate-500">None</p>
        ) : (
          <ul className="space-y-2">
            {r.firedRules.map((f) => (
              <li key={f.id}>
                <span className="font-mono text-xs font-semibold">{f.id}</span>
                <span className="block text-slate-600">{ruleText.get(f.id)}</span>
                {f.matched.length > 0 && (
                  <span className="block text-xs text-slate-500">matched: {f.matched.map(describeMatch).join(', ')}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </PanelBox>

      <PanelBox title={`Still to answer (${r.missing.length})`}>
        {r.missing.length === 0 ? (
          <p className="text-slate-500">Nothing missing</p>
        ) : (
          <ul className="flex flex-wrap gap-1">
            {r.missing.map((k) => (
              <li key={k}>
                <a href={`#q-${k}`} className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs text-amber-900 hover:underline">
                  {describeMatch(k)}
                </a>
              </li>
            ))}
          </ul>
        )}
      </PanelBox>

      {r.ignoredAnswers.length > 0 && (
        <PanelBox title={`Ignored, in hidden sections (${r.ignoredAnswers.length})`}>
          <p className="text-slate-600">{r.ignoredAnswers.map(describeMatch).join(', ')}</p>
        </PanelBox>
      )}

      <PanelBox title="Raw result">
        <details>
          <summary className="cursor-pointer text-slate-600">Engine output and answers (JSON)</summary>
          <pre className="mt-2 max-h-80 overflow-auto rounded bg-slate-900 p-2 text-xs text-slate-100">
            {JSON.stringify({ result: r, answers }, null, 2)}
          </pre>
        </details>
      </PanelBox>
    </>
  );
}

function PanelBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm shadow-sm">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
      {children}
    </div>
  );
}
