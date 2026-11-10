import type { z } from 'zod';
import type { formSchema, ruleSetSchema } from './schema';

export type RuleSet = z.infer<typeof ruleSetSchema>;
export type FormDefinition = z.infer<typeof formSchema>;
export type Question = FormDefinition['questions'][number];
export type QuestionType = Question['type'];

export type Category = 'A' | 'B' | 'C';

/** Raw answers keyed by question key, as sent by the browser or loaded from the database. */
export type Answers = Record<string, unknown>;

/** Answers after validation: known keys only, blanks removed. */
export type CleanAnswers = Record<string, string | number | string[]>;

/** A validated rule set paired with the form definition it was written for. */
export interface Engine {
  readonly ruleSet: RuleSet;
  readonly form: FormDefinition;
  readonly questions: ReadonlyMap<string, Question>;
}

export interface FiredRule {
  id: string;
  /** Question keys that matched, or option codes for multi-select (e.g. the permits ticked). */
  matched: string[];
}

export interface EvaluationResult {
  ruleSetVersion: number;
  formVersion: number;
  /** True when the exclusion list stopped the form. */
  blocked: boolean;
  blockMessage: string | null;
  /** Null until the answers make the category certain, and whenever the form is blocked. */
  category: Category | null;
  /** Every rule that fired, in rule-set order; CATEGORY_A last when it applies. */
  firedRules: FiredRule[];
  /** Section ids to show, in form order. */
  visibleSections: string[];
  /** Required questions in visible sections that are still blank. Empty when blocked. */
  missing: string[];
  /** Answered questions in hidden sections. They play no part in the result. */
  ignoredAnswers: string[];
}
