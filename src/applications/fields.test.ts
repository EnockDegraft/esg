import { describe, expect, it } from 'vitest';
import {
  type DraftFields,
  FIELD_COLUMNS,
  SDG_OPTIONS,
  SECTOR_OPTIONS,
  draftPatchSchema,
  formatReference,
  missingFields,
  totalExposure,
} from './fields';

const blank: DraftFields = Object.fromEntries(Object.keys(FIELD_COLUMNS).map((k) => [k, null])) as DraftFields;

describe('draftPatchSchema', () => {
  it('accepts a partial patch and turns blank text into null', () => {
    expect(draftPatchSchema.parse({ customerName: '  Acme Farms  ', purposeOfFacility: '   ', tenor: null })).toEqual({
      customerName: 'Acme Farms',
      purposeOfFacility: null,
      tenor: null,
    });
  });

  it('rejects unknown fields, so nothing outside sections 1-2 can be written', () => {
    expect(draftPatchSchema.safeParse({ status: 'SUBMITTED' }).success).toBe(false);
    expect(draftPatchSchema.safeParse({ category: 'C' }).success).toBe(false);
  });

  it('accepts sector codes from the form definition only', () => {
    expect(SECTOR_OPTIONS.map((o) => o.code)).toContain('COMMERCE_FINANCE');
    expect(draftPatchSchema.safeParse({ sector: 'COMMERCE_FINANCE' }).success).toBe(true);
    expect(draftPatchSchema.safeParse({ sector: 'Commerce and Finance' }).success).toBe(false);
  });

  it.each([
    ['250000', '250000'],
    ['250,000.50', '250000.50'],
    [1500.5, '1500.5'],
    ['', null],
  ])('normalises amount %j to %j', (input, expected) => {
    expect(draftPatchSchema.parse({ currentFacilityAmount: input }).currentFacilityAmount).toBe(expected);
  });

  it.each(['-1', '12.345', 'abc', '1e6'])('rejects amount %j', (input) => {
    expect(draftPatchSchema.safeParse({ existingExposure: input }).success).toBe(false);
  });

  it('limits SDGs to 3 distinct known codes', () => {
    expect(SDG_OPTIONS).toHaveLength(17);
    expect(draftPatchSchema.safeParse({ sdgs: ['SDG_1', 'SDG_2', 'SDG_13'] }).success).toBe(true);
    expect(draftPatchSchema.safeParse({ sdgs: ['SDG_1', 'SDG_2', 'SDG_3', 'SDG_4'] }).success).toBe(false);
    expect(draftPatchSchema.safeParse({ sdgs: ['SDG_1', 'SDG_1'] }).success).toBe(false);
    expect(draftPatchSchema.safeParse({ sdgs: ['SDG_18'] }).success).toBe(false);
  });

  it('checks dates and years against the Excel limits', () => {
    expect(draftPatchSchema.safeParse({ dateOfRequest: '2026-11-09' }).success).toBe(true);
    expect(draftPatchSchema.safeParse({ dateOfRequest: '1899-12-31' }).success).toBe(false);
    expect(draftPatchSchema.safeParse({ dateOfRequest: '09/11/2026' }).success).toBe(false);
    expect(draftPatchSchema.safeParse({ customerSinceYear: 1999 }).success).toBe(true);
    expect(draftPatchSchema.safeParse({ customerSinceYear: 1999.5 }).success).toBe(false);
  });

  it('enforces column lengths', () => {
    expect(draftPatchSchema.safeParse({ customerName: 'x'.repeat(200) }).success).toBe(true);
    expect(draftPatchSchema.safeParse({ customerName: 'x'.repeat(201) }).success).toBe(false);
  });
});

describe('missingFields', () => {
  it('lists the customer name and sector when blank', () => {
    expect(missingFields(blank)).toEqual(['customerName', 'sector']);
  });

  it('asks for "If Other, State" only when the sector is Other', () => {
    expect(missingFields({ ...blank, customerName: 'Acme', sector: 'SERVICES' })).toEqual([]);
    expect(missingFields({ ...blank, customerName: 'Acme', sector: 'OTHER' })).toEqual(['sectorOther']);
    expect(missingFields({ ...blank, customerName: 'Acme', sector: 'OTHER', sectorOther: 'Fishing' })).toEqual([]);
  });
});

describe('totalExposure', () => {
  it('adds the two amounts exactly', () => {
    expect(totalExposure('0.10', '0.20')).toBe('0.30');
    expect(totalExposure('250000', '1500.5')).toBe('251500.50');
    expect(totalExposure('9999999999999999.99', '0.01')).toBe('10000000000000000.00');
  });

  it('is blank until both amounts are filled, as in the Excel', () => {
    expect(totalExposure('100', null)).toBeNull();
    expect(totalExposure(null, '100')).toBeNull();
  });
});

describe('formatReference', () => {
  it('pads the sequence to six digits', () => {
    expect(formatReference(2026, 1)).toBe('ESRM-2026-000001');
    expect(formatReference(2026, 123456)).toBe('ESRM-2026-123456');
  });

  it('refuses sequences that would not fit', () => {
    expect(() => formatReference(2026, 0)).toThrow();
    expect(() => formatReference(2026, 1_000_000)).toThrow();
  });
});
