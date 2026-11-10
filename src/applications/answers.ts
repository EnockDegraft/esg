/**
 * Answers to sections 3-7 (stored in the `answers` table, one row per question key), and the bridge
 * from a saved application to the rules engine's input. Shared by the browser form and the API.
 * No framework or database imports.
 *
 * Section 1 questions the engine reads (sector, sector_other, hse_officer) live in applications
 * columns, so they are not accepted here: they are saved as section 1 fields.
 */
import { z } from 'zod';
import { type Answers, currentEngine, evaluate, type EvaluationResult, type Question } from '@/rules-engine';
import type { DraftFields } from './fields';

/** Questions kept in applications columns, keyed by the engine question key. */
const COLUMN_QUESTIONS = { sector: 'sector', sector_other: 'sectorOther', hse_officer: 'hseOfficer' } as const satisfies Record<
  string,
  keyof DraftFields
>;

const isColumnQuestion = (key: string) => Object.hasOwn(COLUMN_QUESTIONS, key);

/** Every question saved in the answers table. */
export const ANSWER_QUESTIONS: readonly Question[] = currentEngine.form.questions.filter((q) => !isColumnQuestion(q.key));

export const COMMENT_MAX = 2000;

/** The value one question accepts. Null clears it. */
function valueSchema(q: Question): z.ZodType<AnswerValue> {
  const codes = (q.options ?? []).map((o) => o.code) as [string, ...string[]];
  switch (q.type) {
    case 'yesno':
      return z.enum(['Yes', 'No']).nullable();
    case 'select':
      return z.enum(codes).nullable();
    case 'multiselect':
      return z
        .array(z.enum(codes))
        .refine((list) => new Set(list).size === list.length, 'Each item can be chosen once')
        .nullable();
    case 'text':
      return z
        .string()
        .trim()
        .max(2000, 'Must be 2000 characters or fewer')
        .transform((v) => (v === '' ? null : v))
        .nullable();
    case 'number':
      return z.number().min(0, 'Must be zero or more').max(1e15, 'Too large').nullable();
  }
}

/** Answers the page can save: only known answers-table keys, each with its own type check. */
export const answersPatchSchema = z
  .object(Object.fromEntries(ANSWER_QUESTIONS.map((q) => [q.key, valueSchema(q)])))
  .partial()
  .strict();

const comment = z
  .string()
  .trim()
  .max(COMMENT_MAX, `Must be ${COMMENT_MAX} characters or fewer`)
  .transform((v) => (v === '' ? null : v))
  .nullable();

/** Free-text comment or evidence note next to a question. */
export const commentsPatchSchema = z
  .object(Object.fromEntries(ANSWER_QUESTIONS.map((q) => [q.key, comment])))
  .partial()
  .strict();

export type AnswerValue = string | number | string[] | null;
export type AnswersPatch = Partial<Record<string, AnswerValue>>;
export type CommentsPatch = Partial<Record<string, string | null>>;

/** What the rules engine reads: section 1 columns plus the answers table. */
export function engineInput(fields: DraftFields, answers: Readonly<Record<string, AnswerValue>>): Answers {
  const input: Answers = {};
  for (const [key, value] of Object.entries(answers)) if (!isColumnQuestion(key)) input[key] = value;
  for (const [key, field] of Object.entries(COLUMN_QUESTIONS)) input[key] = fields[field];
  return input;
}

/**
 * The live result for the page. Values the RM is still correcting are left out rather than
 * failing the whole preview; the server evaluates only saved, validated answers.
 */
export function previewResult(fields: DraftFields, answers: Readonly<Record<string, AnswerValue>>): EvaluationResult {
  const usable: Record<string, AnswerValue> = {};
  for (const [key, value] of Object.entries(answers)) {
    if (answersPatchSchema.safeParse({ [key]: value }).success) usable[key] = value;
  }
  const sectorOk = fields.sector === null || currentEngine.questions.get('sector')?.options?.some((o) => o.code === fields.sector);
  return evaluate(currentEngine, engineInput(sectorOk ? fields : { ...fields, sector: null }, usable));
}
