/** Rules for what a reviewer sends in. Shared by the form and the server, and free of server code. */

export const COMMENT_MAX = 2000;

/** How a signature reads wherever it is shown. */
export const signedLabel = (name: string): string => `${name} - Signed`;

export type SupervisorRequest =
  | { action: 'SEND_TO_ESG'; comment: string }
  | { action: 'SEND_BACK'; comment: string };

/** Checks what the supervisor sent. Sending on needs a comment and a signature; sending back needs a comment. */
export function parseSupervisorRequest(body: unknown): { ok: true; value: SupervisorRequest } | { ok: false; error: string } {
  if (typeof body !== 'object' || body === null) return { ok: false, error: 'Send an action, a comment and the signature.' };
  const { action, comment, signed } = body as Record<string, unknown>;
  if (action !== 'SEND_TO_ESG' && action !== 'SEND_BACK') return { ok: false, error: 'Unknown action.' };
  const text = typeof comment === 'string' ? comment.trim() : '';
  if (!text) return { ok: false, error: action === 'SEND_BACK' ? 'Write a comment so the RM knows what to change.' : 'Write your comment before sending it on.' };
  if (text.length > COMMENT_MAX) return { ok: false, error: `The comment can be at most ${COMMENT_MAX} characters.` };
  if (action === 'SEND_TO_ESG' && signed !== true) return { ok: false, error: 'Sign before sending it to the ESG Unit.' };
  return { ok: true, value: { action, comment: text } };
}

// ---- The ESG Unit ----

export type Category = 'A' | 'B' | 'C';
export const CATEGORIES: readonly Category[] = ['A', 'B', 'C'];

interface FieldRule {
  show: boolean;
  required: boolean;
}

/**
 * What ESG writes when completing an application, by the final category.
 * A: a comment, a response to the RM and supervisor, and the next step. B: a comment and the next step.
 * C: a comment, and it is optional.
 */
export function esgFieldRules(category: Category): { comment: FieldRule; response: FieldRule; nextStep: FieldRule } {
  const none = { show: false, required: false };
  if (category === 'A') return { comment: { show: true, required: true }, response: { show: true, required: true }, nextStep: { show: true, required: true } };
  if (category === 'B') return { comment: { show: true, required: true }, response: none, nextStep: { show: true, required: true } };
  return { comment: { show: true, required: false }, response: none, nextStep: none };
}

export type SendBackTo = 'RM' | 'SUPERVISOR' | 'BOTH';
export const SEND_BACK_TARGETS: readonly SendBackTo[] = ['RM', 'SUPERVISOR', 'BOTH'];

export type EsgRequest =
  | {
      action: 'COMPLETE';
      approvedCategory: Category;
      /** Filled in only when the final category differs from the rules engine's. */
      categoryChangeReason: string | null;
      comment: string | null;
      response: string | null;
      nextStep: string | null;
    }
  | { action: 'SEND_BACK'; to: SendBackTo; comment: string };

const FIELD_NAME = { comment: 'comment', response: 'response to the RM and supervisor', nextStep: 'next step' } as const;

/**
 * Checks what the ESG Unit sent. `recommended` is the category the rules engine recorded (null for an
 * exclusion-list referral). Changing it needs a reason; fields the final category does not use are dropped.
 */
export function parseEsgRequest(body: unknown, recommended: Category | null): { ok: true; value: EsgRequest } | { ok: false; error: string } {
  if (typeof body !== 'object' || body === null) return { ok: false, error: 'Send an action and the details.' };
  const input = body as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const tooLong = (v: string) => v.length > COMMENT_MAX;

  if (input.action === 'SEND_BACK') {
    const to = input.to as SendBackTo;
    if (!SEND_BACK_TARGETS.includes(to)) return { ok: false, error: 'Choose who to send it back to.' };
    const comment = text(input.comment);
    if (!comment) return { ok: false, error: 'Write a comment so they know what to change.' };
    if (tooLong(comment)) return { ok: false, error: `The comment can be at most ${COMMENT_MAX} characters.` };
    return { ok: true, value: { action: 'SEND_BACK', to, comment } };
  }

  if (input.action !== 'COMPLETE') return { ok: false, error: 'Unknown action.' };
  const approvedCategory = input.approvedCategory as Category;
  if (!CATEGORIES.includes(approvedCategory)) return { ok: false, error: 'Choose the final category.' };

  const changed = recommended !== null && approvedCategory !== recommended;
  const reason = changed ? text(input.categoryChangeReason) : '';
  if (changed && !reason) return { ok: false, error: `Give a reason for changing the category from ${recommended} to ${approvedCategory}.` };

  const rules = esgFieldRules(approvedCategory);
  const values: Record<'comment' | 'response' | 'nextStep', string | null> = { comment: null, response: null, nextStep: null };
  for (const key of ['comment', 'response', 'nextStep'] as const) {
    if (!rules[key].show) continue;
    const value = text(input[key]);
    if (!value && rules[key].required) return { ok: false, error: `Write the ${FIELD_NAME[key]}.` };
    values[key] = value || null;
  }
  if ([reason, ...Object.values(values)].some((v) => v !== null && tooLong(v))) return { ok: false, error: `Each text can be at most ${COMMENT_MAX} characters.` };

  return { ok: true, value: { action: 'COMPLETE', approvedCategory, categoryChangeReason: reason || null, ...values } };
}
