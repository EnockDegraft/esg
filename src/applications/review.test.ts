import { describe, expect, it } from 'vitest';
import { COMMENT_MAX, esgFieldRules, parseEsgRequest, parseSupervisorRequest, signedLabel } from './review';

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

describe('esgFieldRules', () => {
  it('Category A needs a comment, a response and the next step', () => {
    const r = esgFieldRules('A');
    expect([r.comment, r.response, r.nextStep].every((f) => f.show && f.required)).toBe(true);
  });

  it('Category B needs a comment and the next step, with no response', () => {
    const r = esgFieldRules('B');
    expect(r.comment).toEqual({ show: true, required: true });
    expect(r.nextStep).toEqual({ show: true, required: true });
    expect(r.response.show).toBe(false);
  });

  it('Category C has an optional comment only', () => {
    const r = esgFieldRules('C');
    expect(r.comment).toEqual({ show: true, required: false });
    expect(r.response.show || r.nextStep.show).toBe(false);
  });
});

describe('parseEsgRequest: completing', () => {
  const complete = { action: 'COMPLETE' as const };

  it('accepts Category A with everything filled in', () => {
    const parsed = parseEsgRequest({ ...complete, approvedCategory: 'A', comment: ' c ', response: 'r', nextStep: 'n' }, 'A');
    expect(parsed).toEqual({ ok: true, value: { action: 'COMPLETE', approvedCategory: 'A', categoryChangeReason: null, comment: 'c', response: 'r', nextStep: 'n' } });
  });

  it('refuses Category A without a response or next step, and Category B without a next step', () => {
    expect(parseEsgRequest({ ...complete, approvedCategory: 'A', comment: 'c', nextStep: 'n' }, 'A').ok).toBe(false);
    expect(parseEsgRequest({ ...complete, approvedCategory: 'A', comment: 'c', response: 'r' }, 'A').ok).toBe(false);
    expect(parseEsgRequest({ ...complete, approvedCategory: 'B', comment: 'c' }, 'B').ok).toBe(false);
    expect(parseEsgRequest({ ...complete, approvedCategory: 'B', nextStep: 'n' }, 'B').ok).toBe(false);
  });

  it('accepts Category B with a comment and next step, and drops a response it does not use', () => {
    const parsed = parseEsgRequest({ ...complete, approvedCategory: 'B', comment: 'c', nextStep: 'n', response: 'ignored' }, 'B');
    expect(parsed).toEqual({ ok: true, value: { action: 'COMPLETE', approvedCategory: 'B', categoryChangeReason: null, comment: 'c', response: null, nextStep: 'n' } });
  });

  it('accepts Category C with no comment at all', () => {
    const parsed = parseEsgRequest({ ...complete, approvedCategory: 'C' }, 'C');
    expect(parsed).toEqual({ ok: true, value: { action: 'COMPLETE', approvedCategory: 'C', categoryChangeReason: null, comment: null, response: null, nextStep: null } });
  });

  it('needs a reason to change the category, and judges the fields by the final category', () => {
    expect(parseEsgRequest({ ...complete, approvedCategory: 'C' }, 'B').ok).toBe(false);
    expect(parseEsgRequest({ ...complete, approvedCategory: 'C', categoryChangeReason: '  ' }, 'B').ok).toBe(false);
    const parsed = parseEsgRequest({ ...complete, approvedCategory: 'C', categoryChangeReason: 'Low risk on review' }, 'B');
    expect(parsed).toMatchObject({ ok: true, value: { approvedCategory: 'C', categoryChangeReason: 'Low risk on review', comment: null } });
    // Raised to A, so A's fields are now required.
    expect(parseEsgRequest({ ...complete, approvedCategory: 'A', categoryChangeReason: 'Sensitive area', comment: 'c' }, 'B').ok).toBe(false);
  });

  it('does not ask for a reason when there was no recommendation (exclusion-list referral), and ignores a stray one', () => {
    expect(parseEsgRequest({ ...complete, approvedCategory: 'C', categoryChangeReason: 'x' }, null)).toMatchObject({ ok: true, value: { categoryChangeReason: null } });
  });

  it('keeps no reason when the category was not changed', () => {
    expect(parseEsgRequest({ ...complete, approvedCategory: 'C', categoryChangeReason: 'x' }, 'C')).toMatchObject({ ok: true, value: { categoryChangeReason: null } });
  });

  it('refuses a missing or invalid category and over-long text', () => {
    expect(parseEsgRequest(complete, 'B').ok).toBe(false);
    expect(parseEsgRequest({ ...complete, approvedCategory: 'D' }, 'B').ok).toBe(false);
    expect(parseEsgRequest({ ...complete, approvedCategory: 'C', comment: 'x'.repeat(COMMENT_MAX + 1) }, 'C').ok).toBe(false);
  });
});

describe('parseEsgRequest: sending back', () => {
  it('needs a target and a comment', () => {
    expect(parseEsgRequest({ action: 'SEND_BACK', to: 'RM', comment: ' Fix it ' }, 'B')).toEqual({ ok: true, value: { action: 'SEND_BACK', to: 'RM', comment: 'Fix it' } });
    for (const to of ['SUPERVISOR', 'BOTH']) expect(parseEsgRequest({ action: 'SEND_BACK', to, comment: 'x' }, null).ok).toBe(true);
    expect(parseEsgRequest({ action: 'SEND_BACK', to: 'CUSTOMER', comment: 'x' }, 'B').ok).toBe(false);
    expect(parseEsgRequest({ action: 'SEND_BACK', to: 'RM', comment: ' ' }, 'B').ok).toBe(false);
  });
});

describe('parseEsgRequest: anything else', () => {
  it('refuses unknown actions and bad bodies', () => {
    expect(parseEsgRequest({ action: 'DELETE' }, 'B').ok).toBe(false);
    expect(parseEsgRequest('x', 'B').ok).toBe(false);
    expect(parseEsgRequest(null, 'B').ok).toBe(false);
  });
});
