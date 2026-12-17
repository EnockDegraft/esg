import { describe, expect, it } from 'vitest';
import { COMMENT_MAX, parseSupervisorRequest, signedLabel } from './review';

describe('signedLabel', () => {
  it('reads Name - Signed', () => {
    expect(signedLabel('Ama Mensah')).toBe('Ama Mensah - Signed');
  });
});

describe('parseSupervisorRequest', () => {
  it('accepts a signed comment for sending to ESG, trimmed', () => {
    expect(parseSupervisorRequest({ action: 'SEND_TO_ESG', comment: '  Reviewed.  ', signed: true })).toEqual({
      ok: true,
      value: { action: 'SEND_TO_ESG', comment: 'Reviewed.' },
    });
  });

  it('needs a signature to send to ESG', () => {
    expect(parseSupervisorRequest({ action: 'SEND_TO_ESG', comment: 'ok', signed: false }).ok).toBe(false);
    expect(parseSupervisorRequest({ action: 'SEND_TO_ESG', comment: 'ok' }).ok).toBe(false);
  });

  it('does not need a signature to send back', () => {
    expect(parseSupervisorRequest({ action: 'SEND_BACK', comment: 'Fix section 4.' }).ok).toBe(true);
  });

  it('needs a comment for both actions, and blank counts as none', () => {
    expect(parseSupervisorRequest({ action: 'SEND_BACK', comment: '   ' }).ok).toBe(false);
    expect(parseSupervisorRequest({ action: 'SEND_TO_ESG', signed: true }).ok).toBe(false);
  });

  it('refuses a comment that is too long, and unknown actions or bodies', () => {
    expect(parseSupervisorRequest({ action: 'SEND_BACK', comment: 'x'.repeat(COMMENT_MAX + 1) }).ok).toBe(false);
    expect(parseSupervisorRequest({ action: 'DELETE', comment: 'x' }).ok).toBe(false);
    expect(parseSupervisorRequest(null).ok).toBe(false);
  });
});
