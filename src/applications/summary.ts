/**
 * An application as labelled sections, in form order: codes become labels, blanks become "—",
 * and sections the rules engine hides are left out. Used for the PDF and the ESG Unit email.
 * No framework or database imports.
 */
import { type Category, type EvaluationResult, currentEngine } from '@/rules-engine';
import type { AnswerValue } from './answers';
import { type AttachmentInfo, DOC_TYPES } from './attachments';
import {
  BORROWER_TYPE_OPTIONS,
  type DraftField,
  type DraftFields,
  FACILITY_TYPE_OPTIONS,
  FIELD_LABELS,
  type Option,
  SDG_OPTIONS,
  SECTOR_OPTIONS,
  totalExposure,
} from './fields';

export interface SummaryRow {
  label: string;
  value: string;
  comment?: string;
  /** Excel row number, when the form has one. */
  row?: string;
}

export interface SummarySection {
  title: string;
  note?: string;
  rows: SummaryRow[];
}

export interface SummaryInput {
  fields: DraftFields;
  answers: Readonly<Record<string, AnswerValue>>;
  comments: Readonly<Record<string, string | null | undefined>>;
  attachments: readonly AttachmentInfo[];
  result: EvaluationResult;
  /** The recorded category once submitted; otherwise the result's. */
  category: Category | null;
  rmAttestedAt: Date | null;
}

const BLANK = '—';
const engine = currentEngine;
const sectionTitle = (id: string) => engine.form.sections.find((s) => s.id === id)?.title ?? id;
const label = (options: readonly Option[], code: unknown) =>
  typeof code === 'string' ? (options.find((o) => o.code === code)?.label ?? code) : BLANK;
const text = (v: unknown) => (v === null || v === undefined || v === '' ? BLANK : String(v));

export function formatGhs(amount: string | null): string {
  if (amount === null) return BLANK;
  const [whole = '0', frac = '00'] = amount.split('.');
  return `GHS ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${frac.padEnd(2, '0').slice(0, 2)}`;
}

export function formatDateTime(d: Date | null): string {
  return d ? `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC` : BLANK;
}

/** The answer as a reader sees it: the option label, "Yes"/"No", the number or the text. */
export function answerText(key: string, value: AnswerValue | undefined): string {
  if (value === null || value === undefined) return BLANK;
  const q = engine.questions.get(key);
  if (Array.isArray(value)) return value.map((c) => label(q?.options ?? [], c)).join('; ') || BLANK;
  if (q?.type === 'select') return label(q.options ?? [], value);
  if (q?.type === 'number' && typeof value === 'number') return value.toLocaleString('en-GB');
  return String(value);
}

const fileNames = (attachments: readonly AttachmentInfo[], docType: string) =>
  attachments
    .filter((a) => a.docType === docType)
    .map((a) => a.name)
    .join('; ');

function fieldValue(f: DraftField, fields: DraftFields): string {
  const v = fields[f];
  switch (f) {
    case 'sector':
      return label(SECTOR_OPTIONS, v);
    case 'facilityType':
      return label(FACILITY_TYPE_OPTIONS, v);
    case 'borrowerType':
      return label(BORROWER_TYPE_OPTIONS, v);
    case 'sdgs':
      return Array.isArray(v) && v.length ? v.map((c) => label(SDG_OPTIONS, c)).join('; ') : BLANK;
    case 'currentFacilityAmount':
    case 'existingExposure':
      return formatGhs(typeof v === 'string' ? v : null);
    default:
      return text(v);
  }
}

const SECTION_1: readonly DraftField[] = [
  'dateOfRequest', 'customerName', 'customerSinceYear', 'accountNumber', 'natureOfBusiness', 'sector', 'sectorOther',
  'businessLocation', 'projectLocation', 'hseOfficer', 'facilityType', 'currentFacilityAmount', 'existingExposure', 'tenor',
  'purposeOfFacility', 'sdgs', 'originatingRm', 'originatingBusinessUnit', 'borrowerType',
];

function questionRows(sectionId: string, input: SummaryInput): SummaryRow[] {
  return engine.form.questions
    .filter((q) => q.section === sectionId)
    .map((q) => ({ label: q.label, value: answerText(q.key, input.answers[q.key]), comment: input.comments[q.key] ?? undefined, row: q.row }));
}

export function buildSummary(input: SummaryInput): SummarySection[] {
  const { fields, answers, attachments, result } = input;
  const visible = new Set(result.visibleSections);
  const out: SummarySection[] = [];

  const s1 = SECTION_1.filter((f) => f !== 'sectorOther' || fields.sector === 'OTHER').map((f) => ({ label: FIELD_LABELS[f], value: fieldValue(f, fields) }));
  const total = totalExposure(fields.currentFacilityAmount, fields.existingExposure);
  s1.splice(s1.findIndex((r) => r.label === FIELD_LABELS.existingExposure) + 1, 0, { label: 'Total Exposure', value: formatGhs(total) });
  out.push({ title: sectionTitle('s1_details'), rows: s1 });
  out.push({ title: sectionTitle('s2_description'), rows: [{ label: 'Description', value: text(fields.projectDescription) }] });

  const screening = fileNames(attachments, 'EXCLUSION_SCREENING');
  out.push({
    title: sectionTitle('s3_exclusion'),
    rows: [
      ...questionRows('s3_exclusion', input),
      { label: 'Exclusion list screening form', value: screening || 'Not attached' },
    ],
  });

  if (result.blocked) {
    out.push({ title: 'Outcome', note: `${result.blockMessage ?? 'Refer to ESG Unit immediately'}. The rest of the form does not apply.`, rows: [] });
    return out;
  }

  if (visible.has('s4_regulatory')) {
    const ticked = Array.isArray(answers.regulatory_documents) ? answers.regulatory_documents : [];
    const otherName = (code: string) => {
      const n = /^OTHER_(\d)$/.exec(code)?.[1];
      const name = n ? answers[`reg_other_${n}_name`] : undefined;
      return typeof name === 'string' && name ? `: ${name}` : '';
    };
    const rows = DOC_TYPES.filter((d) => ticked.includes(d.code) || (d.code !== 'EXCLUSION_SCREENING' && fileNames(attachments, d.code))).map((d) => ({
      label: `${d.label}${otherName(d.code)}`,
      value: ticked.includes(d.code) ? 'Applicable' : 'Not ticked',
      comment: fileNames(attachments, d.code) ? `Attached: ${fileNames(attachments, d.code)}` : 'No copy attached',
    }));
    out.push({ title: sectionTitle('s4_regulatory'), note: rows.length ? undefined : 'No documents ticked.', rows });
  }

  for (const id of ['s5_1_permits', 's5_2_activity', 's5_3_scale', 's5_4_severity', 's5_5_reversibility', 's5_6_manageability']) {
    if (visible.has(id)) out.push({ title: sectionTitle(id), rows: questionRows(id, input) });
  }

  out.push({
    title: sectionTitle('s6_recommendation'),
    rows: [
      { label: 'Recommended initial categorization (automated)', value: input.category ? `Category ${input.category}` : 'Not yet determined' },
      { label: 'Additional comments and observations by RM', value: text(fields.rmComments) },
    ],
  });

  out.push(
    visible.has('s7_preliminary')
      ? { title: sectionTitle('s7_preliminary'), rows: questionRows('s7_preliminary', input) }
      : { title: sectionTitle('s7_preliminary'), note: 'Not applicable to Category C.', rows: [] },
  );

  out.push({
    title: sectionTitle('s8_attestation'),
    rows: [
      { label: 'Attestation by RM', value: input.rmAttestedAt ? `Confirmed ${formatDateTime(input.rmAttestedAt)}` : 'Not yet confirmed' },
      { label: 'Name of RM', value: text(fields.originatingRm) },
      { label: 'Business Unit / Branch', value: text(fields.originatingBusinessUnit) },
      { label: 'Reviewed by: Name of Supervisor', value: text(fields.supervisorName) },
      { label: 'Supervisor Business Unit / Branch', value: text(fields.supervisorBusinessUnit) },
    ],
  });
  return out;
}

/** The attestation text (row 100), shown on page 6 and in the PDF. */
export const ATTESTATION_TEXT =
  "I confirm that the information provided in this application and the supporting documents reflect true and accurate information obtained from the customer, facility request documentation and my knowledge of the customer's operations. I understand this application cannot be edited once it has been submitted.";
