import { describe, expect, it } from 'vitest';
import { currentEngine, evaluate } from '..';
import { answers, withB } from './fixtures';

const category = (input: Parameters<typeof evaluate>[1]) => evaluate(currentEngine, input).category;

describe('Current Category A rule', () => {
  it('uses rule set v2', () => {
    expect(currentEngine.ruleSet.version).toBe(2);
  });

  it('uses No on either 5.6 question when a 5.5 answer is Yes and a B trigger applies', () => {
    expect(category(withB({
      q5_5_irreversible: 'Yes',
      q5_5_persists: 'No',
      q5_6_standard_controls: 'No',
      q5_6_standard_mitigation: 'Yes',
    }))).toBe('A');
    expect(category(withB({
      q5_5_irreversible: 'Yes',
      q5_5_persists: 'No',
      q5_6_standard_controls: 'Yes',
      q5_6_standard_mitigation: 'No',
    }))).toBe('A');
  });

  it('still requires a Yes in 5.5 and a Category B trigger', () => {
    expect(category(withB({
      q5_5_irreversible: 'No',
      q5_5_persists: 'No',
      q5_6_standard_controls: 'No',
      q5_6_standard_mitigation: 'Yes',
    }))).toBe('B');
    expect(category(answers({
      q5_5_irreversible: 'Yes',
      q5_5_persists: 'No',
      q5_6_standard_controls: 'No',
      q5_6_standard_mitigation: 'Yes',
    }))).toBe('C');
  });

  it('remains Category B when both 5.6 answers are Yes', () => {
    expect(category(withB({
      q5_5_irreversible: 'Yes',
      q5_5_persists: 'No',
      q5_6_standard_controls: 'Yes',
      q5_6_standard_mitigation: 'Yes',
    }))).toBe('B');
  });
});
