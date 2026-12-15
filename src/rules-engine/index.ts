/**
 * ESRM rules engine. Framework-free so the same code runs in client components (live preview)
 * and in API route handlers (final result on submit). Never trust a category sent by the browser.
 */
export { evaluate } from './evaluate';
export { createEngine, RuleSetError } from './validate';
export { AnswerValidationError, type AnswerIssue } from './answers';
export { engineV1, engineV2, currentEngine } from './definitions';
export type { Condition } from './schema';
export type {
  Answers,
  Category,
  Engine,
  EvaluationResult,
  FiredRule,
  FormDefinition,
  Question,
  RuleSet,
} from './types';
