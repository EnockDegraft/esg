import { describe, expect, it } from 'vitest';
import { ANSWER_QUESTIONS, answersPatchSchema, commentsPatchSchema, engineInput, previewResult } from './answers';
import { type DraftFields, FIELD_COLUMNS } from './fields';

const blank: DraftFields = Object.fromEntries(Object.keys(FIELD_COLUMNS).map((k) => [k, null])) as DraftFields;

describe('answersPatchSchema', () => {
  it('accepts Yes, No and null for the exclusion list', () => {
    expect(answersPatchSchema.parse({ exclusion_list: 'Yes' })).toEqual({ exclusion_list: 'Yes' });
    expect(answersPatchSchema.parse({ exclusion_list: null })).toEqual({ exclusion_list: null });
    expect(answersPatchSchema.safeParse({ exclusion_list: 'yes' }).success).toBe(false);
    expect(answersPatchSchema.safeParse({ exclusion_list: true }).success).toBe(false);
  });

  it('rejects section 1 questions, which are saved as section 1 fields', () => {
    expect(ANSWER_QUESTIONS.map((q) => q.key)).not.toContain('sector');
    expect(answersPatchSchema.safeParse({ sector: 'SERVICES' }).success).toBe(false);
    expect(answersPatchSchema.safeParse({ hse_officer: 'Kofi' }).success).toBe(false);
  });

  it('rejects unknown keys, including a category sent by the browser', () => {
    expect(answersPatchSchema.safeParse({ category: 'C' }).success).toBe(false);
  });

  it('checks option codes, lists and numbers by question type', () => {
    expect(answersPatchSchema.safeParse({ q5_2_activity_type: 'F' }).success).toBe(true);
    expect(answersPatchSchema.safeParse({ q5_2_activity_type: 'G' }).success).toBe(false);
    expect(answersPatchSchema.safeParse({ regulatory_documents: ['EPA', 'ESIA'] }).success).toBe(true);
    expect(answersPatchSchema.safeParse({ regulatory_documents: ['EPA', 'EPA'] }).success).toBe(false);
    expect(answersPatchSchema.safeParse({ s7_staff_count: 12 }).success).toBe(true);
    expect(answersPatchSchema.safeParse({ s7_staff_count: -1 }).success).toBe(false);
    expect(answersPatchSchema.safeParse({ s7_staff_count: '12' }).success).toBe(false);
  });
});

describe('commentsPatchSchema', () => {
  it('trims, turns blank into null and limits the length', () => {
    expect(commentsPatchSchema.parse({ exclusion_list: '  Screening form attached ' })).toEqual({ exclusion_list: 'Screening form attached' });
    expect(commentsPatchSchema.parse({ exclusion_list: '  ' })).toEqual({ exclusion_list: null });
    expect(commentsPatchSchema.safeParse({ exclusion_list: 'x'.repeat(2001) }).success).toBe(false);
    expect(commentsPatchSchema.safeParse({ nonsense: 'x' }).success).toBe(false);
  });
});

describe('engineInput', () => {
  it('takes sector and HSE officer from section 1, everything else from answers', () => {
    const fields = { ...blank, sector: 'SERVICES', hseOfficer: 'Ama Owusu' };
    expect(engineInput(fields, { exclusion_list: 'No', sector: 'MANUFACTURING' })).toEqual({
      exclusion_list: 'No',
      sector: 'SERVICES',
      sector_other: null,
      hse_officer: 'Ama Owusu',
    });
  });
});

describe('previewResult', () => {
  it('blocks the form when the exclusion list is Yes, leaving sections 1-3 visible', () => {
    const r = previewResult({ ...blank, sector: 'SERVICES' }, { exclusion_list: 'Yes' });
    expect(r.blocked).toBe(true);
    expect(r.blockMessage).toBe('Refer to ESG Unit immediately');
    expect(r.category).toBeNull();
    expect(r.visibleSections).toEqual(['s1_details', 's2_description', 's3_exclusion']);
  });

  it('does not block when the exclusion list is No or blank', () => {
    expect(previewResult(blank, { exclusion_list: 'No' }).blocked).toBe(false);
    expect(previewResult(blank, {}).blocked).toBe(false);
  });

  it('leaves out a value still being corrected instead of failing', () => {
    expect(() => previewResult(blank, { exclusion_list: 'maybe', s7_staff_count: -3 })).not.toThrow();
  });
});
