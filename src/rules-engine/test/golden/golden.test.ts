import { describe, expect, it } from 'vitest';
import { answers, ids, run } from '../fixtures';
import golden from './scenarios.json';

describe(`Golden scenarios for ESG Unit sign-off (rule set v${golden.ruleSetVersion})`, () => {
  it.each(golden.scenarios.map((s) => [`${s.id} ${s.title}`, s] as const))('%s', (_name, s) => {
    const r = run(answers(s.changes));
    expect(r.ruleSetVersion).toBe(golden.ruleSetVersion);
    expect({ blocked: r.blocked, category: r.category, firedRules: ids(r) }).toEqual(s.expected);
  });
});
