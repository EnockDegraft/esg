import { describe, expect, it } from 'vitest';
import { engineInput } from '@/applications/answers';
import { type DraftFields, FIELD_COLUMNS } from '@/applications/fields';
import { currentEngine, evaluate } from '@/rules-engine';
import type { ApplicationView } from './applications';
import { composeEsgEmail, composeSendBackEmail, composeSupervisorEmail } from './mail';

const blank = Object.fromEntries(Object.keys(FIELD_COLUMNS).map((k) => [k, null])) as DraftFields;

const app = (fields: Partial<DraftFields>, answers: Record<string, string> = { exclusion_list: 'No' }): ApplicationView => ({
  id: 7,
  referenceNo: 'ESRM-2026-000007',
  status: 'WITH_SUPERVISOR',
  rmUserId: 1,
  supervisorUserId: 2,
  approvedCategory: null,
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

describe('composeSupervisorEmail', () => {
  it('asks the supervisor to review, links to the application and escapes typed text', () => {
    const a = app({ customerName: 'Acme <b>Ltd</b>\nBcc: x@evil', sector: 'SERVICES' });
    const result = evaluate(currentEngine, engineInput(a.fields, a.answers));
    const { subject, html } = composeSupervisorEmail(a, result, 'Ama <Mensah>', 'https://esrm.example/');
    expect(subject).toMatch(/^ESRM ESRM-2026-000007: awaiting your review – Acme/);
    expect(subject).not.toMatch(/[\r\n]/);
    expect(html).toContain('Dear Ama &lt;Mensah&gt;');
    expect(html).toContain('Acme &lt;b&gt;Ltd&lt;/b&gt;');
    expect(html).toContain('https://esrm.example/applications/7');
  });
});

describe('composeSendBackEmail', () => {
  it('shows the supervisor’s comment to the RM, escaped, with a link to the application', () => {
    const a = app({ customerName: 'Acme', sector: 'SERVICES' });
    const { subject, html } = composeSendBackEmail(a, 'Ama', 'Kofi <Boateng>', 'Fix <b>section 4</b>', 'https://esrm.example');
    expect(subject).toBe('ESRM ESRM-2026-000007: sent back to you – Acme');
    expect(html).toContain('Kofi &lt;Boateng&gt;');
    expect(html).toContain('Fix &lt;b&gt;section 4&lt;/b&gt;');
    expect(html).not.toContain('<b>section 4</b>');
    expect(html).toContain('https://esrm.example/applications/7');
  });
});
