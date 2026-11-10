import type { CleanAnswers, Engine, Question } from './types';

export interface AnswerIssue {
  key: string;
  message: string;
}

/** Thrown when answers contain a value the form definition does not allow. Never falls back to a category. */
export class AnswerValidationError extends Error {
  constructor(readonly issues: AnswerIssue[]) {
    super(`Invalid answers: ${issues.map((i) => `${i.key}: ${i.message}`).join('; ')}`);
    this.name = 'AnswerValidationError';
  }
}

/** Undefined, null, an empty or whitespace-only string, or an empty list. */
export function isBlank(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '') ||
    (Array.isArray(value) && value.length === 0)
  );
}

function problemWith(q: Question, value: unknown): string | null {
  const codes = q.options?.map((o) => o.code) ?? [];
  switch (q.type) {
    case 'yesno':
      return value === 'Yes' || value === 'No' ? null : 'must be "Yes" or "No"';
    case 'select':
      return typeof value === 'string' && codes.includes(value) ? null : `must be one of ${codes.join(', ')}`;
    case 'multiselect':
      return Array.isArray(value) && value.every((v) => typeof v === 'string' && codes.includes(v))
        ? null
        : `must be a list drawn from ${codes.join(', ')}`;
    case 'text':
      return typeof value === 'string' ? null : 'must be text';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value) && value >= 0
        ? null
        : 'must be a number of zero or more';
  }
}

/**
 * Checks raw answers against the form definition and returns a clean copy.
 * Unknown keys (including any category sent by the browser) are dropped; blanks are left out.
 */
export function validateAnswers(engine: Engine, raw: unknown): CleanAnswers {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new AnswerValidationError([{ key: '(answers)', message: 'must be an object of question keys to values' }]);
  }
  const input = raw as Record<string, unknown>;
  const clean: CleanAnswers = {};
  const issues: AnswerIssue[] = [];

  for (const q of engine.form.questions) {
    if (!Object.hasOwn(input, q.key)) continue;
    const value = input[q.key];
    if (isBlank(value)) continue;
    const problem = problemWith(q, value);
    if (problem) {
      issues.push({ key: q.key, message: problem });
    } else if (q.type === 'multiselect') {
      clean[q.key] = [...new Set(value as string[])];
    } else if (q.type === 'text') {
      clean[q.key] = (value as string).trim();
    } else {
      clean[q.key] = value as string | number;
    }
  }

  if (issues.length > 0) throw new AnswerValidationError(issues);
  return clean;
}
