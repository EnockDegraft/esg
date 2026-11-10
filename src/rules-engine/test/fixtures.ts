import { engineV1 } from '../definitions';
import { evaluate } from '../evaluate';
import type { Answers, EvaluationResult } from '../types';

/** Tag for tests that encode a reading of the email still to be confirmed by Kingsley (ESG Unit). */
export const PENDING = '[pending Kingsley]';

export const engine = engineV1;
export const run = (input: Answers): EvaluationResult => evaluate(engine, input);
export const ids = (r: EvaluationResult): string[] => r.firedRules.map((f) => f.id);

/** A complete, clean Category C form: every trigger question answered with its non-trigger value. */
export function baselineC(): Answers {
  return {
    exclusion_list: 'No',
    sector: 'COMMERCE_FINANCE',
    hse_officer: '',
    regulatory_documents: [],
    q5_1_epa_permit: 'No',
    q5_1_critical_sector: 'No',
    q5_1_regulated_sector: 'No',
    q5_1_history_of_issues: 'No',
    q5_2_activity_type: 'A',
    q5_2_dam: 'No',
    q5_2_pollution: 'No',
    q5_2_hazardous_materials: 'No',
    q5_3_spread: 'SINGLE_SITE',
    q5_3_land_area: 'No',
    q5_3_sensitive_area: 'No',
    q5_3_communities: 'No',
    q5_3_cultural_sites: 'No',
    q5_3_land_loss: 'No',
    q5_4_loss_of_life: 'No',
    q5_4_major_pollution: 'No',
    q5_4_reputational: 'No',
    q5_4_climate_hazards: 'No',
    q5_4_climate_transition: 'No',
  };
}

/** Baseline plus overrides. */
export const answers = (overrides: Answers = {}): Answers => ({ ...baselineC(), ...overrides });

/** Baseline with one B trigger (sector Manufacturing) plus overrides. */
export const withB = (overrides: Answers = {}): Answers =>
  answers({ sector: 'MANUFACTURING', ...overrides });

/** Answers for 5.5 (rows 70, 71) and 5.6 (rows 74, 75). */
export const fiveFive = (row70: string, row71: string, row75: string, row74 = 'No'): Answers => ({
  q5_5_irreversible: row70,
  q5_5_persists: row71,
  q5_6_standard_controls: row74,
  q5_6_standard_mitigation: row75,
});

/** 5.5/5.6 answers that give A when a B trigger fired. */
export const aAnswers = fiveFive('Yes', 'No', 'No');
/** 5.5/5.6 answers that settle a triggered form as B. Ignored (hidden) when nothing triggers. */
export const settledB = fiveFive('No', 'No', 'Yes');

/** One override per B trigger, each firing exactly that trigger on the baseline. */
export const singleTriggers: Array<[string, Answers]> = [
  ['SECTOR', { sector: 'MANUFACTURING' }],
  ['HSE_OFFICER', { hse_officer: 'A. Mensah (HSE Manager)' }],
  ['PERMITS', { regulatory_documents: ['EPA'] }],
  ['REG_CHECKS', { q5_1_epa_permit: 'Yes' }],
  ['ACTIVITY', { q5_2_activity_type: 'D' }],
  ['POLLUTION', { q5_2_pollution: 'Yes' }],
  ['SENSITIVE_AREA', { q5_3_sensitive_area: 'Yes' }],
  ['SEVERITY', { q5_4_loss_of_life: 'Yes', q5_4_major_pollution: 'Yes', q5_4_reputational: 'Yes' }],
];

export const allTriggers: Answers = Object.assign({}, ...singleTriggers.map(([, a]) => a));

export const CONDITIONAL_SECTIONS = ['s5_5_reversibility', 's5_6_manageability', 's7_preliminary'];
