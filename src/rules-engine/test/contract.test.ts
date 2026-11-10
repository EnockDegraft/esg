import { describe, expect, it } from 'vitest';
import formV1 from '../definitions/form.v1.json';
import rulesV1 from '../definitions/rules.v1.json';
import { AnswerValidationError } from '../answers';
import { evaluate } from '../evaluate';
import { createEngine } from '../validate';
import { aAnswers, answers, baselineC, engine, run, withB } from './fixtures';

describe('Engine contract', () => {
  it('ENG-1 is deterministic and does not change its input', () => {
    const input = withB({ ...aAnswers, regulatory_documents: ['EPA', 'EPA'] });
    const before = structuredClone(input);
    const first = run(input);
    expect(run(input)).toEqual(first);
    expect(input).toEqual(before);
  });

  it('ENG-2 reports the rule set version, and a different version can judge differently', () => {
    const v2: any = structuredClone(rulesV1);
    v2.version = 2;
    v2.triggersB.push({ id: 'DAM', when: { q: 'q5_2_dam', eq: 'Yes' } });
    const engineV2 = createEngine(v2, formV1);
    const input = answers({ q5_2_dam: 'Yes', q5_5_irreversible: 'No', q5_5_persists: 'No' });

    const r1 = evaluate(engine, input);
    const r2 = evaluate(engineV2, input);
    expect([r1.ruleSetVersion, r1.formVersion, r1.category]).toEqual([1, 1, 'C']);
    expect([r2.ruleSetVersion, r2.category]).toEqual([2, 'B']);
  });

  it('ENG-3 a category sent with the answers is ignored', () => {
    expect(run({ ...baselineC(), category: 'A' }).category).toBe('C');
  });

  it.each([
    ['row 49 = "G"', { q5_2_activity_type: 'G' }],
    ['row 51 = "maybe"', { q5_2_pollution: 'maybe' }],
    ['row 51 = "yes" (wrong case)', { q5_2_pollution: 'yes' }],
    ['an unknown sector code', { sector: 'MINING' }],
    ['an unknown document code', { regulatory_documents: ['EPA', 'XYZ'] }],
    ['documents not given as a list', { regulatory_documents: 'EPA' }],
    ['HSE officer not text', { hse_officer: 42 }],
    ['a negative staff count', { s7_staff_count: -3 }],
    ['a staff count given as text', { s7_staff_count: 'ten' }],
  ])('ENG-4 rejects %s instead of falling back to C', (_label, bad) => {
    expect(() => run(answers(bad))).toThrow(AnswerValidationError);
  });

  it.each([[null], [[]], ['Yes'], [undefined]])('ENG-4 rejects answers that are not an object (%j)', (bad) => {
    expect(() => run(bad as never)).toThrow(AnswerValidationError);
  });

  it('ENG-4 lists every invalid answer at once', () => {
    try {
      run(answers({ sector: 'MINING', q5_2_pollution: 'maybe' }));
      expect.unreachable();
    } catch (e) {
      expect((e as AnswerValidationError).issues.map((i) => i.key)).toEqual(['sector', 'q5_2_pollution']);
    }
  });

  it('ENG-5 unknown answer keys are ignored', () => {
    expect(run({ ...baselineC(), foo: 'bar' }).category).toBe('C');
  });
});
