import { describe, expect, it } from 'vitest';
import { PENDING, aAnswers, answers, baselineC, engine, run, settledB, withB } from './fixtures';

describe('Incomplete answers', () => {
  it('INC-1 an empty form has no category and lists every required screening question', () => {
    const r = run({});
    expect(r.category).toBeNull();
    expect(r.blocked).toBe(false);
    expect(r.missing).toEqual(
      expect.arrayContaining([
        'exclusion_list',
        'sector',
        'q5_1_epa_permit',
        'q5_1_critical_sector',
        'q5_1_regulated_sector',
        'q5_1_history_of_issues',
        'q5_2_activity_type',
        'q5_2_pollution',
        'q5_3_sensitive_area',
        'q5_4_loss_of_life',
        'q5_4_major_pollution',
        'q5_4_reputational',
      ]),
    );
    expect(r.missing).not.toContain('hse_officer');
    expect(r.missing).not.toContain('regulatory_documents');
  });

  it('INC-2 a triggered form waits for rows 70, 71 and 75', () => {
    const r = run(withB());
    expect(r.category).toBeNull();
    expect(r.missing).toEqual(
      expect.arrayContaining(['q5_5_irreversible', 'q5_5_persists', 'q5_6_standard_mitigation']),
    );
  });

  it(`INC-3 ${PENDING} rows 70 and 71 both No settle it as B before row 75 is answered`, () => {
    const r = run(withB({ q5_5_irreversible: 'No', q5_5_persists: 'No' }));
    expect(r.category).toBe('B');
    expect(r.missing).toContain('q5_6_standard_mitigation');
  });

  it(`INC-4 ${PENDING} row 75 Yes settles it as B before rows 70 and 71 are answered`, () => {
    expect(run(withB({ q5_6_standard_mitigation: 'Yes' })).category).toBe('B');
  });

  it('INC-5 C needs every trigger question answered', () => {
    const r = run(answers({ q5_3_sensitive_area: undefined }));
    expect(r.category).toBeNull();
    expect(r.missing).toContain('q5_3_sensitive_area');
  });

  it('INC-6 a category can be set while unrelated questions are still missing', () => {
    const r = run(withB({ ...aAnswers, q5_3_sensitive_area: undefined }));
    expect(r.category).toBe('A');
    expect(r.missing).toContain('q5_3_sensitive_area');
  });

  it('INC-7 a complete Category C form has nothing missing', () => {
    expect(run(baselineC()).missing).toEqual([]);
  });

  it('INC-8 a Category B form still needs every Section 7 answer', () => {
    const section7 = engine.form.questions.filter((q) => q.section === 's7_preliminary').map((q) => q.key);
    expect(section7).toHaveLength(11);
    const r = run(withB({ ...settledB }));
    expect(r.category).toBe('B');
    expect(r.missing).toEqual(section7);
  });
});
