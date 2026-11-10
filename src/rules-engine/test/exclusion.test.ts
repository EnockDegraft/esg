import { describe, expect, it } from 'vitest';
import { aAnswers, allTriggers, answers, baselineC, ids, run } from './fixtures';

describe('Exclusion list (row 25)', () => {
  it('EX-1 Yes blocks the form with the referral message', () => {
    const r = run(answers({ exclusion_list: 'Yes' }));
    expect(r.blocked).toBe(true);
    expect(r.blockMessage).toBe('Refer to ESG Unit immediately');
    expect(r.category).toBeNull();
    expect(ids(r)).toEqual(['EXCLUSION']);
  });

  it('EX-2 the block wins over every Category A trigger', () => {
    const r = run(answers({ ...allTriggers, ...aAnswers, exclusion_list: 'Yes' }));
    expect(r.blocked).toBe(true);
    expect(r.category).toBeNull();
    expect(ids(r)).toEqual(['EXCLUSION']);
  });

  it('EX-3 blocks even when nothing else is answered, and asks for nothing more', () => {
    const r = run({ exclusion_list: 'Yes' });
    expect(r.blocked).toBe(true);
    expect(r.missing).toEqual([]);
  });

  it('EX-4 No lets the form carry on to a normal result', () => {
    const r = run(baselineC());
    expect(r.blocked).toBe(false);
    expect(r.blockMessage).toBeNull();
    expect(r.category).toBe('C');
  });

  it('EX-5 blank does not block but leaves the category open', () => {
    const r = run(answers({ exclusion_list: undefined }));
    expect(r.blocked).toBe(false);
    expect(r.category).toBeNull();
    expect(r.missing).toContain('exclusion_list');
  });

  it('EX-6 a blocked form shows only sections 1 to 3', () => {
    const r = run(answers({ exclusion_list: 'Yes' }));
    expect(r.visibleSections).toEqual(['s1_details', 's2_description', 's3_exclusion']);
  });

  it('EX-7 answers already given after section 3 are reported as ignored', () => {
    const r = run(answers({ exclusion_list: 'Yes' }));
    expect(r.ignoredAnswers).toContain('q5_1_epa_permit');
    expect(r.ignoredAnswers).not.toContain('sector');
    expect(r.ignoredAnswers).not.toContain('exclusion_list');
  });
});
