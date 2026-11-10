import { isBlank } from './answers';
import type { Condition } from './schema';
import type { CleanAnswers, Question } from './types';

/**
 * Three-valued result. 'unknown' means a required question the condition depends on is still blank,
 * so the outcome could go either way. Optional questions (HSE officer, documents) count as answered
 * when blank, so they give 'false' rather than 'unknown'.
 */
export type Truth = 'true' | 'false' | 'unknown';

export interface ConditionResult {
  truth: Truth;
  matched: string[];
}

export interface ConditionContext {
  answers: CleanAnswers;
  questions: ReadonlyMap<string, Question>;
  /** Whether any B trigger fired. Only set when evaluating show conditions. */
  anyB?: Truth;
}

const yes = (matched: string[]): ConditionResult => ({ truth: 'true', matched });
const no: ConditionResult = { truth: 'false', matched: [] };
const unknown: ConditionResult = { truth: 'unknown', matched: [] };

function and(results: ConditionResult[]): ConditionResult {
  if (results.some((r) => r.truth === 'false')) return no;
  if (results.every((r) => r.truth === 'true')) return yes(results.flatMap((r) => r.matched));
  return unknown;
}

function or(results: ConditionResult[]): ConditionResult {
  const hits = results.filter((r) => r.truth === 'true');
  if (hits.length > 0) return yes(hits.flatMap((r) => r.matched));
  if (results.every((r) => r.truth === 'false')) return no;
  return unknown;
}

function onQuestion(
  ctx: ConditionContext,
  key: string,
  test: (value: string | number | string[]) => boolean,
  matched: (value: string | number | string[]) => string[] = () => [key],
): ConditionResult {
  const q = ctx.questions.get(key);
  if (!q) throw new Error(`Unknown question "${key}"`);
  const value = ctx.answers[key];
  if (value === undefined || isBlank(value)) return q.required ? unknown : no;
  return test(value) ? yes(matched(value)) : no;
}

export function evalCondition(c: Condition, ctx: ConditionContext): ConditionResult {
  if ('anyB' in c) {
    if (!ctx.anyB) throw new Error('anyB can only be used in show conditions');
    return ctx.anyB === 'true' ? yes([]) : ctx.anyB === 'false' ? no : unknown;
  }
  if ('all' in c) return and(c.all.map((x) => evalCondition(x, ctx)));
  if ('any' in c) return or(c.any.map((x) => evalCondition(x, ctx)));
  if ('anyQ' in c) return or(c.anyQ.map((k) => onQuestion(ctx, k, (v) => v === c.eq)));
  if ('allQ' in c) return and(c.allQ.map((k) => onQuestion(ctx, k, (v) => v === c.eq)));
  if ('eq' in c) return onQuestion(ctx, c.q, (v) => v === c.eq);
  if ('notIn' in c) return onQuestion(ctx, c.q, (v) => typeof v === 'string' && !c.notIn.includes(v));
  if ('anyOf' in c) {
    const hits = (v: unknown) => (Array.isArray(v) ? c.anyOf.filter((code) => v.includes(code)) : []);
    return onQuestion(ctx, c.q, (v) => hits(v).length > 0, hits);
  }
  if ('filled' in c) return onQuestion(ctx, c.q, () => true);
  throw new Error(`Unsupported condition ${JSON.stringify(c)}`);
}
