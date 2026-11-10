import { describe, expect, it } from 'vitest';
import formV1 from '../definitions/form.v1.json';
import rulesV1 from '../definitions/rules.v1.json';
import { RuleSetError, createEngine } from '../validate';

const rules = (): any => structuredClone(rulesV1);
const form = (): any => structuredClone(formV1);

/** Expect createEngine to fail with a problem matching `pattern`. */
function expectProblem(r: unknown, f: unknown, pattern: RegExp) {
  try {
    createEngine(r, f);
  } catch (e) {
    expect(e).toBeInstanceOf(RuleSetError);
    expect((e as RuleSetError).problems.join('\n')).toMatch(pattern);
    return;
  }
  expect.unreachable('createEngine should have thrown');
}

describe('Rule set and form definition checks', () => {
  it('SCH-1 the v1 rule set and form load and pass the cross-check', () => {
    const e = createEngine(rulesV1, formV1);
    expect(e.ruleSet.version).toBe(1);
    expect(e.form.version).toBe(1);
  });

  it('SCH-2 rejects an unknown operator', () => {
    const r = rules();
    r.triggersB[0].when = { q: 'sector', gt: 'X' };
    expectProblem(r, formV1, /triggersB/);
  });

  it('SCH-2 rejects a duplicate rule id', () => {
    const r = rules();
    r.triggersB[1].id = 'SECTOR';
    expectProblem(r, formV1, /duplicate rule id "SECTOR"/);
  });

  it('SCH-2 rejects a rule pointing at a missing question', () => {
    const r = rules();
    r.triggersB.push({ id: 'GHOST', when: { q: 'no_such_question', eq: 'Yes' } });
    expectProblem(r, formV1, /unknown question "no_such_question"/);
  });

  it('SCH-2 rejects an option code the form does not have', () => {
    const r = rules();
    r.triggersB[0].when.notIn = ['COMMERCE_FINANCE', 'MINING'];
    expectProblem(r, formV1, /"MINING" is not an option of "sector"/);
  });

  it('SCH-2 rejects an operator used on the wrong question type', () => {
    const r = rules();
    r.triggersB.push({ id: 'BAD_OP', when: { q: 'q5_2_dam', anyOf: ['Yes'] } });
    expectProblem(r, formV1, /"anyOf" cannot be used on yesno question "q5_2_dam"/);
  });

  it('SCH-2 rejects anyB outside the show conditions', () => {
    const r = rules();
    r.triggersB.push({ id: 'LOOP', when: { anyB: true } });
    expectProblem(r, formV1, /anyB can only be used in show conditions/);
  });

  it('SCH-2 rejects a trigger that reads a conditionally shown question', () => {
    const r = rules();
    r.triggersB.push({ id: 'CIRCULAR', when: { q: 'q5_5_irreversible', eq: 'Yes' } });
    expectProblem(r, formV1, /"q5_5_irreversible" is in conditionally shown section/);
  });

  it('SCH-2 rejects a show key that is not a section', () => {
    const r = rules();
    r.show.s99_nowhere = { anyB: true };
    expectProblem(r, formV1, /show: "s99_nowhere" is not a section/);
  });

  it('SCH-2 rejects a rule set written for another form version', () => {
    const r = rules();
    r.formVersion = 2;
    expectProblem(r, formV1, /formVersion 2 does not match form version 1/);
  });

  it('SCH-3 rejects a duplicate question key in the form', () => {
    const f = form();
    f.questions.push({ ...f.questions[0] });
    expectProblem(rulesV1, f, /duplicate question key "sector"/);
  });

  it('SCH-3 rejects a question in an unknown section', () => {
    const f = form();
    f.questions[0].section = 's0_missing';
    expectProblem(rulesV1, f, /"sector" is in unknown section "s0_missing"/);
  });

  it('SCH-3 rejects a select question without options', () => {
    const f = form();
    delete f.questions[0].options;
    expectProblem(rulesV1, f, /select question "sector" needs options/);
  });
});
