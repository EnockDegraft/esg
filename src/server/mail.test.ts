import { describe, expect, it } from 'vitest';
import { engineInput } from '@/applications/answers';
import { type DraftFields, FIELD_COLUMNS } from '@/applications/fields';
import { currentEngine, evaluate } from '@/rules-engine';
import type { ApplicationView } from './applications';
import { composeEsgEmail } from './mail';

const blank = Object.fromEntries(Object.keys(FIELD_COLUMNS).map((k) => [k, null])) as DraftFields;

const app = (fields: Partial<DraftFields>, answers: Record<string, string> = { exclusion_list: 'No' }): ApplicationView => ({
  id: 7,
  referenceNo: 'ESRM-2026-000007',
  status: 'SUBMITTED',
  rmUserId: 1,
  rmName: 'Test RM',
  formVersion: 1,
  rowVersion: 3,
  updatedAt: new Date(),
  submittedAt: new Date('2026-11-10T08:00:00Z'),
  fields: { ...blank, ...fields },
  answers,
  comments: {},
  editable: false,
  rmAttestedAt: null,
  official: null,
});

describe('composeEsgEmail', () => {
  it('escapes text typed by the RM and keeps the subject on one line', () => {
    const a = app({ customerName: '<script>alert(1)</script>\nBcc: x@evil', sector: 'MANUFACTURING' });
    const result = evaluate(currentEngine, engineInput(a.fields, a.answers));
    const { subject, html } = composeEsgEmail(a, result, 'SUBMITTED', [{ id: 3, docType: 'EPA', name: 'a"<b>.pdf', sizeBytes: 1, uploadedAt: '', uploadedBy: '' }], 'https://esrm.example/');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('a&quot;&lt;b&gt;.pdf');
    expect(html).toContain('https://esrm.example/api/applications/7/attachments/3');
    expect(subject).not.toMatch(/[\r\n]/);
    expect(subject.startsWith('ESRM ESRM-2026-000007: Category')).toBe(true);
  });

  it('describes an exclusion referral', () => {
    const a = app({ customerName: 'Acme', sector: 'SERVICES' }, { exclusion_list: 'Yes' });
    const result = evaluate(currentEngine, engineInput(a.fields, a.answers));
    const { subject, html } = composeEsgEmail(a, result, 'REFERRED', [], 'http://localhost:3000');
    expect(subject).toBe('ESRM ESRM-2026-000007: Exclusion list referral – Acme');
    expect(html).toContain('on the E&amp;S Exclusion List');
    expect(html).toContain('http://localhost:3000/applications/7');
  });
});
