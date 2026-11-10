import { describe, expect, it } from 'vitest';
import { aAnswers, answers, ids, run } from './fixtures';

describe('Answers left in hidden sections', () => {
  it('HID-1 leftover 5.5/5.6 answers on a Category C form are ignored', () => {
    const r = run(answers(aAnswers));
    expect(r.category).toBe('C');
    expect(ids(r)).not.toContain('CATEGORY_A');
    expect(r.ignoredAnswers).toEqual([
      'q5_5_irreversible',
      'q5_5_persists',
      'q5_6_standard_controls',
      'q5_6_standard_mitigation',
    ]);
  });

  it('HID-2 leftover Section 7 answers on a Category C form are ignored', () => {
    const r = run(answers({ s7_hr_policy: 'Yes', s7_staff_count: 12 }));
    expect(r.category).toBe('C');
    expect(r.ignoredAnswers).toEqual(['s7_staff_count', 's7_hr_policy']);
    expect(r.missing).toEqual([]);
  });
});
