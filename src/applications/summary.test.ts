import { describe, expect, it } from 'vitest';
import { currentEngine, evaluate } from '@/rules-engine';
import { engineInput } from './answers';
import { type DraftFields, FIELD_COLUMNS } from './fields';
import { answerText, buildSummary, formatGhs } from './summary';

const blank: DraftFields = Object.fromEntries(Object.keys(FIELD_COLUMNS).map((k) => [k, null])) as DraftFields;

const summarise = (fields: DraftFields, answers: Record<string, string | number | string[]>) => {
  const result = evaluate(currentEngine, engineInput(fields, answers));
  return buildSummary({ fields, answers, comments: {}, attachments: [], result, category: result.category, rmAttestedAt: null });
};
const titles = (s: ReturnType<typeof summarise>) => s.map((x) => x.title);

describe('formatGhs and answerText', () => {
  it('formats amounts with thousands separators and two decimals', () => {
    expect(formatGhs('1250000.5')).toBe('GHS 1,250,000.50');
    expect(formatGhs('300000')).toBe('GHS 300,000.00');
    expect(formatGhs(null)).toBe('—');
  });

  it('turns codes into labels', () => {
    expect(answerText('q5_2_activity_type', 'A')).toBe('A – Office-based and professional services');
    expect(answerText('q5_3_spread', 'MULTI_REGIONS')).toBe('Multiple Regions');
    expect(answerText('regulatory_documents', ['EPA', 'GSA'])).toBe('EPA Permit and applicable Schedule; GSA Certificate');
    expect(answerText('q5_1_epa_permit', null)).toBe('—');
  });
});

describe('buildSummary', () => {
  it('stops after section 3 for an exclusion referral', () => {
    const s = summarise({ ...blank, customerName: 'X', sector: 'SERVICES' }, { exclusion_list: 'Yes' });
    expect(titles(s)).toEqual(['1. Application / customer details', '2. Brief project / transaction description', '3. Exclusion list screening', 'Outcome']);
  });

  it('leaves out 5.5 and 5.6 and marks section 7 not applicable without a B trigger', () => {
    const s = summarise({ ...blank, sector: 'SERVICES' }, { exclusion_list: 'No' });
    expect(titles(s)).not.toContain('5.5 Reversibility of E&S risks and impacts');
    expect(s.find((x) => x.title.startsWith('7.'))?.note).toBe('Not applicable to Category C.');
  });

  it('includes 5.5, 5.6 and section 7 once a B trigger fires', () => {
    const s = summarise({ ...blank, sector: 'MANUFACTURING' }, { exclusion_list: 'No' });
    expect(titles(s)).toContain('5.5 Reversibility of E&S risks and impacts');
    expect(titles(s)).toContain('5.6 Manageability and mitigation of E&S risks and impacts');
    expect(s.find((x) => x.title.startsWith('7.'))?.rows).toHaveLength(11);
  });

  it('shows Total Exposure after Existing Exposure, and the Other document name', () => {
    const s = summarise(
      { ...blank, sector: 'SERVICES', currentFacilityAmount: '1000', existingExposure: '250.5' },
      { exclusion_list: 'No', regulatory_documents: ['OTHER_2'], reg_other_2_name: 'Mining lease' },
    );
    const s1 = s[0]!.rows.map((r) => r.label);
    expect(s1.indexOf('Total Exposure')).toBe(s1.indexOf('Existing Exposure') + 1);
    expect(s[0]!.rows.find((r) => r.label === 'Total Exposure')?.value).toBe('GHS 1,250.50');
    expect(s.find((x) => x.title.startsWith('4.'))?.rows[0]?.label).toBe('Other 2: Mining lease');
  });

  it('does not include the removed loan reference field', () => {
    const s = summarise({ ...blank, sector: 'SERVICES' }, { exclusion_list: 'No' });
    expect(s[0]?.rows.map((row) => row.label)).not.toContain('Loan / Credit Reference');
  });
});
