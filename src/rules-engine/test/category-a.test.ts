import { describe, expect, it } from 'vitest';
import { aAnswers, answers, fiveFive, ids, run, singleTriggers, withB } from './fixtures';

describe('Rule set v1 Category A: any B trigger, any row 70/71 Yes, and row 75 No', () => {
  it.each([
    ['CA-1', 'Yes', 'No', 'No', 'A'],
    ['CA-2', 'No', 'Yes', 'No', 'A'],
    ['CA-3', 'Yes', 'Yes', 'No', 'A'],
    ['CA-4 (Excel gives A)', 'No', 'No', 'No', 'B'],
    ['CA-5 (Excel gives A)', 'Yes', 'No', 'Yes', 'B'],
    ['CA-6', 'No', 'No', 'Yes', 'B'],
  ])('%s: row 70 %s, row 71 %s, row 75 %s gives %s', (_id, r70, r71, r75, expected) => {
    expect(run(withB(fiveFive(r70, r71, r75))).category).toBe(expected);
  });

  it.each(['Yes', 'No'])('CA-7 row 74 = %s never changes the result', (row74) => {
    expect(run(withB(fiveFive('Yes', 'No', 'No', row74))).category).toBe('A');
    expect(run(withB(fiveFive('No', 'No', 'Yes', row74))).category).toBe('B');
  });

  it.each(singleTriggers)('CA-8 A is reachable through the %s trigger alone', (_id, trigger) => {
    expect(run(answers({ ...trigger, ...aAnswers })).category).toBe('A');
  });

  it('CA-9 an A result lists the B triggers and then CATEGORY_A', () => {
    const r = run(withB({ ...aAnswers, q5_2_pollution: 'Yes' }));
    expect(ids(r)).toEqual(['SECTOR', 'POLLUTION', 'CATEGORY_A']);
    expect(r.firedRules.at(-1)!.matched).toEqual(['q5_5_irreversible', 'q5_6_standard_mitigation']);
  });
});
