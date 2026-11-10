import { describe, expect, it } from 'vitest';
import { CONDITIONAL_SECTIONS, PENDING, aAnswers, answers, baselineC, run, withB } from './fixtures';

describe('Section visibility', () => {
  it('VIS-1 Category C hides 5.5, 5.6 and Section 7 but keeps sections 6 and 8', () => {
    const r = run(baselineC());
    expect(r.category).toBe('C');
    for (const s of CONDITIONAL_SECTIONS) expect(r.visibleSections).not.toContain(s);
    expect(r.visibleSections).toEqual(expect.arrayContaining(['s6_recommendation', 's8_attestation']));
  });

  it(`VIS-2 ${PENDING} any B trigger shows 5.5, 5.6 and Section 7 before A or B is settled`, () => {
    const r = run(withB());
    expect(r.category).toBeNull();
    expect(r.visibleSections).toEqual(expect.arrayContaining(CONDITIONAL_SECTIONS));
  });

  it('VIS-3 Category A shows them all', () => {
    const r = run(withB(aAnswers));
    expect(r.category).toBe('A');
    expect(r.visibleSections).toEqual(expect.arrayContaining(CONDITIONAL_SECTIONS));
  });

  it('VIS-4 removing the only trigger hides them again', () => {
    expect(run(withB()).visibleSections).toContain('s5_5_reversibility');
    expect(run(answers()).visibleSections).not.toContain('s5_5_reversibility');
  });

  it('VIS-5 they stay hidden while no trigger has fired and some are still unanswered', () => {
    const r = run(answers({ q5_3_sensitive_area: undefined }));
    for (const s of CONDITIONAL_SECTIONS) expect(r.visibleSections).not.toContain(s);
  });
});
