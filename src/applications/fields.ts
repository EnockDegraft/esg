/**
 * Sections 1 and 2 of the RM Screening Form (build step 4). Shared by the browser form and the API,
 * so both validate the same way. No framework or database imports.
 *
 * Row numbers refer to sheet "RM Screening Form"; option lists come from its "Lists" sheet.
 * Sector options come from the form definition, because the rules engine reads the sector.
 */
import { z } from 'zod';
import { currentEngine } from '@/rules-engine';

export interface Option {
  code: string;
  label: string;
}

const sectorQuestion = currentEngine.questions.get('sector');
if (!sectorQuestion?.options) throw new Error('Form definition has no sector options');

export const SECTOR_OPTIONS: readonly Option[] = sectorQuestion.options;

/** Lists!B2:B10 (dropdown F6). */
export const FACILITY_TYPE_OPTIONS: readonly Option[] = [
  { code: 'TERM_LOAN', label: 'Term Loan' },
  { code: 'OVERDRAFT', label: 'Overdraft' },
  { code: 'CONTINGENT_LIABILITY', label: 'Contingent Liability' },
  { code: 'LOAN_AND_OVERDRAFT', label: 'Loan and Overdraft' },
  { code: 'LOAN_AND_CONTINGENT_LIABILITY', label: 'Loan and Contingent Liability' },
  { code: 'ANNUAL_REVIEW', label: 'Annual Review' },
  { code: 'RESTRUCTURING', label: 'Restructuring' },
  { code: 'IPC_DISCOUNTING', label: 'IPC Discounting' },
  { code: 'OTHER', label: 'Other' },
];

export const TENOR_OPTIONS: readonly Option[] = [
  { code: 'SIX_MONTHS', label: '6 Months' },
  { code: 'TWELVE_MONTHS', label: '12 Months' },
  { code: 'EIGHTEEN_MONTHS', label: '18 Months' },
  { code: 'TWENTY_FOUR_MONTHS', label: '24 Months' },
  { code: 'THIRTY_SIX_MONTHS', label: '36 Months' },
  { code: 'FORTY_EIGHT_MONTHS', label: '48 Months' },
  { code: 'SIXTY_MONTHS', label: '60 Months' },
];

/** Lists!C2:C3 (dropdown F15). */
export const BORROWER_TYPE_OPTIONS: readonly Option[] = [
  { code: 'EXISTING', label: 'Existing' },
  { code: 'NEW', label: 'New Borrower' },
];

/** Lists!K2:L18 (dropdowns F12:H12, up to 3). */
const SDG_NAMES = [
  'No Poverty', 'Zero Hunger', 'Good Health and Well-being', 'Quality Education', 'Gender Equality',
  'Clean Water and Sanitation', 'Affordable and Clean Energy', 'Decent Work and Economic Growth',
  'Industry, Innovation and Infrastructure', 'Reduced Inequalities', 'Sustainable Cities and Communities',
  'Responsible Consumption and Production', 'Climate Action', 'Life Below Water', 'Life on Land',
  'Peace, Justice and Strong Institutions', 'Partnerships for the Goals',
];
export const SDG_OPTIONS: readonly Option[] = SDG_NAMES.map((name, i) => ({ code: `SDG_${i + 1}`, label: `SDG ${i + 1}: ${name}` }));
export const MAX_SDGS = 3;

const codes = (options: readonly Option[]) => options.map((o) => o.code) as [string, ...string[]];

/** Blank strings become null, so "cleared" and "never filled" are stored the same way. */
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer`)
    .transform((v) => (v === '' ? null : v))
    .nullable();

const choice = (options: readonly Option[]) => z.enum(codes(options)).nullable();

/** GHS amount: up to 16 digits and 2 decimals, never negative. Kept as a string so no precision is lost. */
const amount = z
  .union([z.string().trim(), z.number()])
  .transform((v) => (typeof v === 'number' ? String(v) : v.replace(/,/g, '')))
  .refine((v) => v === '' || /^\d{1,16}(\.\d{1,2})?$/.test(v), 'Enter an amount in GHS, e.g. 250000.00')
  .transform((v) => (v === '' ? null : v))
  .nullable();

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the date picker')
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && v >= '1900-01-01' && v <= '2100-12-31', 'Enter a valid date')
  .nullable();

/** Every field the page can save (sections 1, 2, 6 and 8). Each is optional (autosave sends only what changed) and nullable (cleared). */
export const draftPatchSchema = z
  .object({
    dateOfRequest: isoDate,
    customerName: text(200),
    accountNumber: text(30),
    customerSinceYear: z.number().int().min(1900).max(2100).nullable(),
    natureOfBusiness: text(400),
    sector: choice(SECTOR_OPTIONS),
    sectorOther: text(200),
    businessLocation: text(400),
    projectLocation: text(400),
    hseOfficer: text(300),
    facilityType: choice(FACILITY_TYPE_OPTIONS),
    currentFacilityAmount: amount,
    existingExposure: amount,
    tenor: choice(TENOR_OPTIONS),
    purposeOfFacility: text(400),
    sdgs: z
      .array(z.enum(codes(SDG_OPTIONS)))
      .max(MAX_SDGS, `Choose up to ${MAX_SDGS} SDGs`)
      .refine((list) => new Set(list).size === list.length, 'Each SDG can be chosen once')
      .nullable(),
    originatingRm: text(200),
    originatingBusinessUnit: text(200),
    borrowerType: choice(BORROWER_TYPE_OPTIONS),
    projectDescription: text(10_000),
    // Section 6 (rows 81-84) and section 8 (row 103).
    rmComments: text(10_000),
    supervisorName: text(200),
    supervisorBusinessUnit: text(200),
  })
  .partial()
  .strict();

export type DraftPatch = z.infer<typeof draftPatchSchema>;
export type DraftField = keyof DraftPatch;

/** The applications column for each field. The only place field names turn into SQL identifiers. */
export const FIELD_COLUMNS: Record<DraftField, string> = {
  dateOfRequest: 'date_of_request',
  customerName: 'customer_name',
  accountNumber: 'account_number',
  customerSinceYear: 'customer_since_year',
  natureOfBusiness: 'nature_of_business',
  sector: 'sector',
  sectorOther: 'sector_other',
  businessLocation: 'business_location',
  projectLocation: 'project_location',
  hseOfficer: 'hse_officer',
  facilityType: 'facility_type',
  currentFacilityAmount: 'current_facility_amount',
  existingExposure: 'existing_exposure',
  tenor: 'tenor',
  purposeOfFacility: 'purpose_of_facility',
  sdgs: 'sdgs',
  originatingRm: 'originating_rm',
  originatingBusinessUnit: 'originating_business_unit',
  borrowerType: 'borrower_type',
  projectDescription: 'project_description',
  rmComments: 'rm_comments',
  supervisorName: 'supervisor_name',
  supervisorBusinessUnit: 'supervisor_business_unit',
};

/** Short labels for messages ("Still needed: …") and the PDF summary. */
export const FIELD_LABELS: Record<DraftField, string> = {
  dateOfRequest: 'Date of Request',
  customerName: 'Customer Name',
  accountNumber: 'Account Number',
  customerSinceYear: 'Customer Since',
  natureOfBusiness: 'Nature of Business',
  sector: 'Sector',
  sectorOther: 'If Other, State',
  businessLocation: 'Business Location',
  projectLocation: 'Project Location',
  hseOfficer: 'HSE Officer',
  facilityType: 'Facility Type',
  currentFacilityAmount: 'Current Facility Amount',
  existingExposure: 'Existing Exposure',
  tenor: 'Tenor',
  purposeOfFacility: 'Purpose of Facility',
  sdgs: 'SDGs Supported',
  originatingRm: 'Originating RM',
  originatingBusinessUnit: 'Originating Business Unit',
  borrowerType: 'Existing / New Borrower',
  projectDescription: 'Project description',
  rmComments: 'Additional comments and observations',
  supervisorName: 'Name of Supervisor',
  supervisorBusinessUnit: 'Supervisor Business Unit / Branch',
};

/** Sections 1-2 as the page shows them. Values are null when blank. */
export type DraftFields = { [K in DraftField]-?: Exclude<DraftPatch[K], undefined> };

/**
 * Fields the RM must fill before moving on to section 3. The Excel marks nothing as required, so this is
 * kept to the minimum: the sector (the rules engine needs it) and the customer name (identifies the form).
 * Extend once the ESG Unit says which section 1 fields are mandatory.
 */
export const REQUIRED_FIELDS: readonly DraftField[] = ['customerName', 'sector'];

/** Required fields still blank, including "If Other, State" when the sector is Other. */
export function missingFields(fields: DraftFields): DraftField[] {
  const missing = REQUIRED_FIELDS.filter((f) => {
    const v = fields[f];
    return v === null || (Array.isArray(v) && v.length === 0);
  });
  if (fields.sector === 'OTHER' && !fields.sectorOther) missing.push('sectorOther');
  return missing;
}

/** Row 9: Current Facility Amount + Existing Exposure, shown only when both are filled (as in the Excel). */
export function totalExposure(current: string | null, existing: string | null): string | null {
  if (current === null || existing === null) return null;
  // Work in pesewas to avoid floating-point rounding.
  const toPesewas = (v: string) => {
    const [whole = '0', frac = ''] = v.split('.');
    return BigInt(whole) * 100n + BigInt((frac + '00').slice(0, 2));
  };
  const total = toPesewas(current) + toPesewas(existing);
  return `${total / 100n}.${String(total % 100n).padStart(2, '0')}`;
}

/** Reference shown to RMs and the ESG Unit, e.g. ESRM-2026-000123. */
export function formatReference(year: number, sequence: number): string {
  if (!Number.isInteger(year) || year < 2000 || year > 9999) throw new Error(`Invalid reference year: ${year}`);
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 999_999) throw new Error(`Invalid reference sequence: ${sequence}`);
  return `ESRM-${year}-${String(sequence).padStart(6, '0')}`;
}
