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
