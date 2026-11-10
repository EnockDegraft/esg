import type { z } from 'zod';
import { type Condition, formSchema, ruleSetSchema } from './schema';
import type { Engine, FormDefinition, Question, QuestionType, RuleSet } from './types';

/** Thrown when a rule set or form definition is malformed or the two do not fit together. */
export class RuleSetError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid rule set or form definition:\n- ${problems.join('\n- ')}`);
    this.name = 'RuleSetError';
  }
}

function zodProblems(label: string, error: z.ZodError): string[] {
  return error.issues.map((i) => `${label}: ${i.path.join('.') || '(root)'}: ${i.message}`);
}

function duplicates(values: string[]): string[] {
  return [...new Set(values.filter((v, i) => values.indexOf(v) !== i))];
}

function checkForm(form: FormDefinition): string[] {
  const problems: string[] = [];
  const sectionIds = form.sections.map((s) => s.id);
  for (const id of duplicates(sectionIds)) problems.push(`form: duplicate section id "${id}"`);
  for (const k of duplicates(form.questions.map((q) => q.key))) problems.push(`form: duplicate question key "${k}"`);

  for (const q of form.questions) {
    if (!sectionIds.includes(q.section)) problems.push(`form: "${q.key}" is in unknown section "${q.section}"`);
    const hasOptions = (q.options?.length ?? 0) > 0;
    if ((q.type === 'select' || q.type === 'multiselect') && !hasOptions) {
      problems.push(`form: ${q.type} question "${q.key}" needs options`);
    }
    if (q.type !== 'select' && q.type !== 'multiselect' && q.options) {
      problems.push(`form: ${q.type} question "${q.key}" must not have options`);
    }
    for (const c of duplicates(q.options?.map((o) => o.code) ?? [])) {
      problems.push(`form: duplicate option "${c}" in "${q.key}"`);
    }
  }
  return problems;
}

const operatorTypes: Record<'eq' | 'notIn' | 'anyOf' | 'filled', QuestionType[]> = {
  eq: ['yesno', 'select'],
  notIn: ['select'],
  anyOf: ['multiselect'],
  filled: ['text', 'number'],
};

function checkRuleSet(ruleSet: RuleSet, form: FormDefinition): string[] {
  const problems: string[] = [];
  const questions = new Map<string, Question>(form.questions.map((q) => [q.key, q]));
  const sectionIds = new Set(form.sections.map((s) => s.id));
  const conditionalSections = new Set(Object.keys(ruleSet.show));

  if (ruleSet.formVersion !== form.version) {
    problems.push(`rules: formVersion ${ruleSet.formVersion} does not match form version ${form.version}`);
  }
  const ids = [...ruleSet.block.map((r) => r.id), ...ruleSet.triggersB.map((r) => r.id), ruleSet.categoryA.id];
  for (const id of duplicates(ids)) problems.push(`rules: duplicate rule id "${id}"`);
  for (const id of conditionalSections) {
    if (!sectionIds.has(id)) problems.push(`rules: show: "${id}" is not a section`);
  }

  const checkRef = (where: string, strict: boolean, key: string, op: keyof typeof operatorTypes, codes: string[]) => {
    const q = questions.get(key);
    if (!q) {
      problems.push(`${where}: unknown question "${key}"`);
      return;
    }
    if (strict && conditionalSections.has(q.section)) {
      problems.push(`${where}: "${key}" is in conditionally shown section "${q.section}", which this rule helps decide`);
    }
    if (!operatorTypes[op].includes(q.type)) {
      problems.push(`${where}: "${op}" cannot be used on ${q.type} question "${key}"`);
      return;
    }
    const allowed = q.type === 'yesno' ? ['Yes', 'No'] : (q.options?.map((o) => o.code) ?? []);
    for (const code of codes) {
      if (op !== 'filled' && !allowed.includes(code)) problems.push(`${where}: "${code}" is not an option of "${key}"`);
    }
  };

  /** strict: the rule decides visibility, so it may not read conditionally shown questions or use anyB. */
  const walk = (c: Condition, where: string, strict: boolean, allowAnyB: boolean) => {
    if ('anyB' in c) {
      if (!allowAnyB) problems.push(`${where}: anyB can only be used in show conditions`);
    } else if ('all' in c) c.all.forEach((x) => walk(x, where, strict, allowAnyB));
    else if ('any' in c) c.any.forEach((x) => walk(x, where, strict, allowAnyB));
    else if ('anyQ' in c) c.anyQ.forEach((k) => checkRef(where, strict, k, 'eq', [c.eq]));
    else if ('allQ' in c) c.allQ.forEach((k) => checkRef(where, strict, k, 'eq', [c.eq]));
    else if ('eq' in c) checkRef(where, strict, c.q, 'eq', [c.eq]);
    else if ('notIn' in c) checkRef(where, strict, c.q, 'notIn', c.notIn);
    else if ('anyOf' in c) checkRef(where, strict, c.q, 'anyOf', c.anyOf);
    else if ('filled' in c) checkRef(where, strict, c.q, 'filled', []);
  };

  for (const r of ruleSet.block) walk(r.when, `block.${r.id}`, true, false);
  for (const r of ruleSet.triggersB) walk(r.when, `triggersB.${r.id}`, true, false);
  walk(ruleSet.categoryA.when, 'categoryA', false, false);
  for (const [id, c] of Object.entries(ruleSet.show)) walk(c, `show.${id}`, true, true);
  return problems;
}

/** Validates a rule set and a form definition, checks they fit together, and returns an engine. */
export function createEngine(rawRuleSet: unknown, rawForm: unknown): Engine {
  const form = formSchema.safeParse(rawForm);
  const rules = ruleSetSchema.safeParse(rawRuleSet);
  const problems = [
    ...(form.success ? [] : zodProblems('form', form.error)),
    ...(rules.success ? [] : zodProblems('rules', rules.error)),
  ];
  if (!form.success || !rules.success) throw new RuleSetError(problems);

  problems.push(...checkForm(form.data), ...checkRuleSet(rules.data, form.data));
  if (problems.length > 0) throw new RuleSetError(problems);

  return {
    ruleSet: rules.data,
    form: form.data,
    questions: new Map(form.data.questions.map((q) => [q.key, q])),
  };
}
