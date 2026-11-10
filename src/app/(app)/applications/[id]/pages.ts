/**
 * The form's six pages and the form-definition sections on each. A page is shown when any of its
 * sections is visible in the rules engine's result (so pages 3-6 disappear when the exclusion list
 * blocks the form, and page 5 appears only once a Category B trigger fires).
 */
export type PageNo = 1 | 2 | 3 | 4 | 5 | 6;

export interface PageInfo {
  no: PageNo;
  short: string;
  title: string;
  sections: readonly string[];
  /** Whether the page exists yet; unbuilt pages are listed but cannot be opened. */
  built: boolean;
  buildStep: number;
}

export const PAGES: readonly PageInfo[] = [
  { no: 1, short: 'Customer details', title: 'Sections 1–2: customer details and project description', sections: ['s1_details', 's2_description'], built: true, buildStep: 4 },
  { no: 2, short: 'Exclusion list', title: 'Section 3: exclusion list screening', sections: ['s3_exclusion'], built: true, buildStep: 5 },
  { no: 3, short: 'Regulatory documents', title: 'Section 4: regulatory requirements and supporting documents', sections: ['s4_regulatory'], built: false, buildStep: 6 },
  { no: 4, short: 'Screening questions', title: 'Sections 5.1–5.4: screening questions', sections: ['s5_1_permits', 's5_2_activity', 's5_3_scale', 's5_4_severity'], built: false, buildStep: 7 },
  { no: 5, short: 'Reversibility', title: 'Sections 5.5–5.6: reversibility and manageability', sections: ['s5_5_reversibility', 's5_6_manageability'], built: false, buildStep: 8 },
  { no: 6, short: 'Recommendation', title: 'Sections 6–8: recommendation, preliminary information, attestation', sections: ['s6_recommendation', 's7_preliminary', 's8_attestation'], built: false, buildStep: 9 },
];

export const pageSections = (no: PageNo): readonly string[] => PAGES.find((p) => p.no === no)?.sections ?? [];

/** The page number from ?page=, limited to pages that exist. */
export function parsePage(raw: string | string[] | undefined): PageNo {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return (PAGES.find((p) => p.no === n && p.built)?.no ?? 1) as PageNo;
}
