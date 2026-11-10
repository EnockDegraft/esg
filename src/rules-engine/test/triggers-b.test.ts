import { describe, expect, it } from 'vitest';
import type { Answers } from '../types';
import { PENDING, allTriggers, answers, engine, ids, run, settledB, singleTriggers } from './fixtures';

/** Category for the baseline plus overrides, with 5.5/5.6 answered so a triggered form settles as B. */
const categoryOf = (overrides: Answers) => run(answers({ ...settledB, ...overrides })).category;

describe(`Sector (row 11) ${PENDING}: Commerce and Finance and Services are both exempt`, () => {
  const cases: Array<[string, 'B' | 'C']> = [
    ['AGRI_FORESTRY', 'B'],
    ['CONSTRUCTION_REAL_ESTATE', 'B'],
    ['OIL_GAS_MINING', 'B'],
    ['MANUFACTURING', 'B'],
    ['POWER_ENERGY', 'B'],
    ['TRANSPORT_STORAGE_COMMS', 'B'],
    ['WASTE_MANAGEMENT', 'B'],
    ['OTHER', 'B'],
    ['COMMERCE_FINANCE', 'C'],
    ['SERVICES', 'C'],
  ];

  it('covers every sector in the form definition', () => {
    const codes = engine.questions.get('sector')!.options!.map((o) => o.code);
    expect(cases.map(([code]) => code).sort()).toEqual([...codes].sort());
  });

  it.each(cases)('SEC-1 %s gives %s', (sector, expected) => {
    expect(categoryOf({ sector })).toBe(expected);
  });

  it('SEC-1 a triggering sector fires SECTOR', () => {
    expect(ids(run(answers({ sector: 'MANUFACTURING' })))).toEqual(['SECTOR']);
  });

  it('SEC-2 blank sector leaves the category open', () => {
    const r = run(answers({ sector: undefined }));
    expect(r.category).toBeNull();
    expect(r.missing).toContain('sector');
  });
});

describe('HSE officer (row 15)', () => {
  it('HSE-1 a named officer gives B', () => {
    const r = run(answers({ ...settledB, hse_officer: 'A. Mensah (HSE Manager)' }));
    expect(r.category).toBe('B');
    expect(ids(r)).toEqual(['HSE_OFFICER']);
  });

  it.each([[''], ['   ']])('HSE-2 blank or whitespace (%j) does not trigger', (hse_officer) => {
    expect(categoryOf({ hse_officer })).toBe('C');
  });

  it(`HSE-3 ${PENDING} "N/A" currently counts as a named officer`, () => {
    expect(categoryOf({ hse_officer: 'N/A' })).toBe('B');
  });
});

describe('Regulatory documents (rows 29-38)', () => {
  const triggerPermits = ['EPA', 'ESIA', 'ESMP', 'FDA', 'NPA', 'GSA', 'FACTORY_SAFETY'];
  const allCodes = engine.questions.get('regulatory_documents')!.options!.map((o) => o.code);
  const otherDocs = allCodes.filter((c) => !triggerPermits.includes(c));

  it('has 7 trigger permits and 13 other documents', () => {
    expect(triggerPermits.every((c) => allCodes.includes(c))).toBe(true);
    expect(otherDocs).toHaveLength(13);
  });

  it.each(triggerPermits)('PER-1 %s alone gives B', (code) => {
    const r = run(answers({ ...settledB, regulatory_documents: [code] }));
    expect(r.category).toBe('B');
    expect(r.firedRules).toEqual([{ id: 'PERMITS', matched: [code] }]);
  });

  it.each(otherDocs)('PER-2 %s alone stays C', (code) => {
    expect(categoryOf({ regulatory_documents: [code] })).toBe('C');
  });

  it('PER-3 several trigger permits fire PERMITS once and list the matches', () => {
    const r = run(answers({ regulatory_documents: ['NPA', 'TAX_CLEARANCE', 'EPA'] }));
    expect(r.firedRules).toEqual([{ id: 'PERMITS', matched: ['EPA', 'NPA'] }]);
  });

  it('PER-4 nothing ticked stays C', () => {
    expect(categoryOf({ regulatory_documents: [] })).toBe('C');
  });
});

describe('5.1 permit and regulations check (rows 43-46)', () => {
  it.each(['q5_1_epa_permit', 'q5_1_critical_sector', 'q5_1_regulated_sector', 'q5_1_history_of_issues'])(
    'REG-1 %s Yes gives B',
    (key) => {
      const r = run(answers({ ...settledB, [key]: 'Yes' }));
      expect(r.category).toBe('B');
      expect(r.firedRules).toEqual([{ id: 'REG_CHECKS', matched: [key] }]);
    },
  );
});

describe('Physical activity (row 49)', () => {
  it.each(['A', 'B'])('ACT-1 option %s does not trigger', (opt) => {
    expect(categoryOf({ q5_2_activity_type: opt })).toBe('C');
  });

  it.each(['C', 'D', 'E', 'F'])('ACT-2 option %s gives B', (opt) => {
    expect(categoryOf({ q5_2_activity_type: opt })).toBe('B');
  });

  it('ACT-3 blank leaves the category open', () => {
    expect(run(answers({ q5_2_activity_type: undefined })).category).toBeNull();
  });
});

describe('Rows 51 and 57', () => {
  it('POL-1 row 51 Yes gives B', () => {
    expect(categoryOf({ q5_2_pollution: 'Yes' })).toBe('B');
  });

  it('SEN-1 row 57 Yes gives B', () => {
    expect(categoryOf({ q5_3_sensitive_area: 'Yes' })).toBe('B');
  });
});

describe('Severity (rows 63-65 all Yes together)', () => {
  const [l, p, r] = ['q5_4_loss_of_life', 'q5_4_major_pollution', 'q5_4_reputational'];

  it('SEV-1 all three Yes gives B', () => {
    expect(categoryOf({ [l]: 'Yes', [p]: 'Yes', [r]: 'Yes' })).toBe('B');
  });

  it.each([[[l]], [[p]], [[r]], [[l, p]], [[l, r]], [[p, r]]])('SEV-2 only %j Yes stays C', (keys) => {
    const overrides = Object.fromEntries(keys.map((k) => [k, 'Yes']));
    expect(categoryOf(overrides)).toBe('C');
  });

  it('SEV-3 two Yes and one blank leaves the category open', () => {
    expect(run(answers({ [l]: 'Yes', [p]: 'Yes', [r]: undefined })).category).toBeNull();
  });
});

describe(`Questions that do not trigger B ${PENDING}`, () => {
  it('NON-1 rows 50, 52, 55, 56, 58, 59, 60, 66 and 67 at their riskiest answers stay C', () => {
    expect(
      categoryOf({
        q5_2_dam: 'Yes',
        q5_2_hazardous_materials: 'Yes',
        q5_3_spread: 'MULTI_COUNTRIES',
        q5_3_land_area: 'Yes',
        q5_3_communities: 'Yes',
        q5_3_cultural_sites: 'Yes',
        q5_3_land_loss: 'Yes',
        q5_4_climate_hazards: 'Yes',
        q5_4_climate_transition: 'Yes',
      }),
    ).toBe('C');
  });
});

describe('Several triggers', () => {
  it('MUL-1 every trigger at once is listed, in rule-set order', () => {
    expect(ids(run(answers(allTriggers)))).toEqual(singleTriggers.map(([id]) => id));
  });
});
