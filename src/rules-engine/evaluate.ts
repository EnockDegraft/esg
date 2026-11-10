import { isBlank, validateAnswers } from './answers';
import { type Truth, evalCondition } from './conditions';
import type { Category, CleanAnswers, Engine, EvaluationResult, FiredRule } from './types';

function answeredOutside(engine: Engine, answers: CleanAnswers, visible: ReadonlySet<string>): string[] {
  return engine.form.questions.filter((q) => !visible.has(q.section) && q.key in answers).map((q) => q.key);
}

/**
 * Evaluates answers against the engine's rule set. Pure: same input, same output; the input is not changed.
 *
 * Order: exclusion block → B triggers → section visibility → category.
 * The category is set only once it is certain: C needs every trigger question answered with none firing;
 * once a trigger fires, A or B is set as soon as rows 70, 71 and 75 settle the Category A rule.
 * Throws AnswerValidationError on any value the form does not allow.
 */
export function evaluate(engine: Engine, rawAnswers: unknown): EvaluationResult {
  const { ruleSet, form, questions } = engine;
  const answers = validateAnswers(engine, rawAnswers);
  const versions = { ruleSetVersion: ruleSet.version, formVersion: form.version };

  let blockTruth: Truth = 'false';
  for (const rule of ruleSet.block) {
    const r = evalCondition(rule.when, { answers, questions });
    if (r.truth === 'true') {
      const visible = new Set(form.sections.filter((s) => !s.hiddenWhenBlocked).map((s) => s.id));
      return {
        ...versions,
        blocked: true,
        blockMessage: rule.message,
        category: null,
        firedRules: [{ id: rule.id, matched: r.matched }],
        visibleSections: [...visible],
        missing: [],
        ignoredAnswers: answeredOutside(engine, answers, visible),
      };
    }
    if (r.truth === 'unknown') blockTruth = 'unknown';
  }

  const firedRules: FiredRule[] = [];
  let pending = false;
  for (const rule of ruleSet.triggersB) {
    const r = evalCondition(rule.when, { answers, questions });
    if (r.truth === 'true') firedRules.push({ id: rule.id, matched: r.matched });
    else if (r.truth === 'unknown') pending = true;
  }
  const anyB: Truth = firedRules.length > 0 ? 'true' : pending ? 'unknown' : 'false';

  const visibleSections = form.sections
    .filter((s) => {
      const show = ruleSet.show[s.id];
      return !show || evalCondition(show, { answers, questions, anyB }).truth === 'true';
    })
    .map((s) => s.id);
  const visible = new Set(visibleSections);
  const visibleAnswers: CleanAnswers = Object.fromEntries(
    Object.entries(answers).filter(([key]) => visible.has(questions.get(key)!.section)),
  );

  let category: Category | null = null;
  if (blockTruth === 'false') {
    if (anyB === 'false') {
      category = 'C';
    } else if (anyB === 'true') {
      const a = evalCondition(ruleSet.categoryA.when, { answers: visibleAnswers, questions });
      if (a.truth === 'true') {
        category = 'A';
        firedRules.push({ id: ruleSet.categoryA.id, matched: a.matched });
      } else if (a.truth === 'false') {
        category = 'B';
      }
    }
  }

  return {
    ...versions,
    blocked: false,
    blockMessage: null,
    category,
    firedRules,
    visibleSections,
    missing: form.questions
      .filter((q) => q.required && visible.has(q.section) && isBlank(answers[q.key]))
      .map((q) => q.key),
    ignoredAnswers: answeredOutside(engine, answers, visible),
  };
}
