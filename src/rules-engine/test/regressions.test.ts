import { describe, expect, it } from 'vitest';
import { aAnswers, answers, fiveFive, run, settledB, withB } from './fixtures';

/** Places where the Excel workbook differs from the email spec, plus the Excel bug (docs/02). */
describe('Regressions against the Excel workbook', () => {
  it('RG-1 Power & Energy as the only trigger shows 5.5/5.6 and the category calculates (Excel lock bug)', () => {
    const asA = run(answers({ sector: 'POWER_ENERGY', ...aAnswers }));
    expect(asA.visibleSections).toEqual(expect.arrayContaining(['s5_5_reversibility', 's5_6_manageability']));
    expect(asA.category).toBe('A');
    expect(run(answers({ sector: 'POWER_ENERGY', ...settledB })).category).toBe('B');
  });

  it('RG-2 Factory / Workplace Safety permit alone gives B (Excel misses it)', () => {
    expect(run(answers({ regulatory_documents: ['FACTORY_SAFETY'], ...settledB })).category).toBe('B');
  });

  it('RG-3 Category A uses AND, not the Excel OR', () => {
    expect(run(withB(fiveFive('No', 'No', 'No'))).category).toBe('B');
    expect(run(withB(fiveFive('Yes', 'No', 'Yes'))).category).toBe('B');
  });

  it.each(['TRANSPORT_STORAGE_COMMS', 'WASTE_MANAGEMENT', 'OTHER'])(
    'RG-4 sector %s gives B (Excel gives C)',
    (sector) => {
      expect(run(answers({ sector, ...settledB })).category).toBe('B');
    },
  );
});
