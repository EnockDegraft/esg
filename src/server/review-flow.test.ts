import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type DraftFields, FIELD_COLUMNS } from '@/applications/fields';
import type { ApplicationView } from './applications';
import type { SessionUser } from './auth/session';

// There is no database in the test run. These tests run the real review code against a recording fake,
// to check which statements run, in which order, with how many values, and that a refused step changes nothing.
const sql: { text: string; params: unknown[] }[] = [];
let affectedRows = 1;
let current: ApplicationView | null = null;
const people: Record<number, { id: number; displayName: string; email: string | null }> = {};

vi.mock('./env', () => ({ env: () => ({ APP_URL: 'https://esrm.example' }) }));
vi.mock('./db', () => ({
  execute: async (text: string, params: unknown[] = []) => {
    sql.push({ text, params });
    return { affectedRows: text.trimStart().startsWith('UPDATE applications') ? affectedRows : 1 };
  },
  query: async () => [],
  pool: () => ({}),
  transaction: async (work: (conn: unknown) => Promise<unknown>) => work({}),
}));
vi.mock('./applications', async (importActual) => ({ ...(await importActual<typeof import('./applications')>()), getApplication: async () => current }));
vi.mock('./attachments', () => ({ listAttachments: async () => [] }));
vi.mock('./users', () => ({
  getUser: async (id: number) => people[id] ?? null,
  listUserIdsWithRole: async () => [30, 31],
}));

const { sendBackToRm, sendToEsg } = await import('./supervisor-review');
const { reviewAsEsg } = await import('./esg-review');
const { ApplicationError } = await import('./applications');

const blank = Object.fromEntries(Object.keys(FIELD_COLUMNS).map((k) => [k, null])) as DraftFields;
const makeApp = (over: Partial<ApplicationView>): ApplicationView => ({
  id: 7,
  referenceNo: 'ESRM-2026-000007',
  status: 'WITH_SUPERVISOR',
  rmUserId: 10,
  supervisorUserId: 20,
  approvedCategory: null,
  rmName: 'Ama RM',
  formVersion: 1,
  rowVersion: 3,
  updatedAt: new Date(),
  submittedAt: new Date('2026-12-01T10:00:00Z'),
  fields: { ...blank, customerName: 'Acme Ltd' },
  answers: { exclusion_list: 'No' },
  comments: {},
  editable: false,
  rmAttestedAt: null,
  official: { category: 'B', blocked: false, ruleSetVersion: 2, firedRules: [], computedAt: new Date() },
  ...over,
});
const user = (id: number, name: string): SessionUser => ({ id, username: `u${id}`, displayName: name, email: null, branchId: 1, branchName: 'ABEKA LAPAZ', roles: [] });
const SUPERVISOR = user(20, 'Kofi Supervisor');
const ESG = user(30, 'Efua ESG');

const verbs = () => sql.map((s) => s.text.replace(/\s+/g, ' ').trim().split(' ').slice(0, 3).join(' '));
const emails = () => sql.filter((s) => s.text.includes('INSERT INTO email_outbox'));
const notifications = () => sql.filter((s) => s.text.includes('INSERT INTO notifications'));
const statusUpdate = () => sql.find((s) => s.text.includes('UPDATE applications'))!;

beforeEach(() => {
  sql.length = 0;
  affectedRows = 1;
  current = makeApp({});
  people[10] = { id: 10, displayName: 'Ama RM', email: 'ama@agricbank.com' };
  people[20] = { id: 20, displayName: 'Kofi Supervisor', email: 'kofi@agricbank.com' };
});

const refused = async (promise: Promise<unknown>, status: number) => {
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(ApplicationError);
  expect((error as InstanceType<typeof ApplicationError>).status).toBe(status);
};

describe('every statement has one value per placeholder', () => {
  it('across all the review steps', async () => {
    await sendToEsg(7, SUPERVISOR, 'Looks fine', null);
    await sendBackToRm(7, SUPERVISOR, 'Fix it', null);
    current = makeApp({ status: 'WITH_ESG' });
    await reviewAsEsg(7, ESG, { action: 'COMPLETE', approvedCategory: 'B', comment: 'c', nextStep: 'n' }, null);
    await reviewAsEsg(7, ESG, { action: 'SEND_BACK', to: 'BOTH', comment: 'x' }, null);
    expect(sql.length).toBeGreaterThan(10);
    for (const s of sql) expect(s.text.split('?').length - 1, s.text.slice(0, 60)).toBe(s.params.length);
  });
});

describe('supervisor: sign and send to ESG', () => {
  it('moves it to ESG, records the signature, tells ESG and the RM, and emails ESG', async () => {
    await sendToEsg(7, SUPERVISOR, 'Reviewed, fine.', '10.0.0.1');
    expect(verbs()).toEqual(['UPDATE applications SET', 'INSERT INTO application_reviews', 'INSERT INTO audit_log', 'INSERT INTO email_outbox', 'INSERT INTO notifications', 'INSERT INTO notifications', 'INSERT INTO notifications']);
    expect(statusUpdate().text).toContain("status = 'WITH_ESG'");
    expect(statusUpdate().params).toEqual([7, 20]);
    expect(sql[1]!.params.slice(1, 6)).toEqual(['SUPERVISOR', 'SIGNED', 20, 'Kofi Supervisor', 'Reviewed, fine.']);
    // Two ESG users and the RM were told.
    expect(notifications().map((n) => n.params[0])).toEqual([30, 31, 10]);
  });

  it('is refused for another supervisor, and when it is no longer with the supervisor, with nothing changed', async () => {
    await refused(sendToEsg(7, user(21, 'Someone Else'), 'x', null), 403);
    current = makeApp({ status: 'WITH_ESG' });
    await refused(sendToEsg(7, SUPERVISOR, 'x', null), 409);
    current = null;
    await refused(sendToEsg(7, SUPERVISOR, 'x', null), 404);
    expect(sql).toHaveLength(0);
  });

  it('stops after the status check if someone else changed it first', async () => {
    affectedRows = 0;
    await refused(sendToEsg(7, SUPERVISOR, 'x', null), 409);
    expect(verbs()).toEqual(['UPDATE applications SET']);
  });
});

describe('supervisor: send back to the RM', () => {
  it('makes it the RM’s draft again, and tells and emails the RM', async () => {
    await sendBackToRm(7, SUPERVISOR, 'Fix section 4', null);
    expect(statusUpdate().text).toContain("status = 'DRAFT'");
    expect(sql[1]!.params.slice(1, 5)).toEqual(['SUPERVISOR', 'SENT_BACK', 20, 'Kofi Supervisor']);
    expect(notifications()).toHaveLength(1);
    expect(emails()).toHaveLength(1);
    expect(emails()[0]!.params[1]).toBe(JSON.stringify(['ama@agricbank.com']));
  });

  it('still tells the RM in the inbox when the RM has no email address', async () => {
    people[10] = { id: 10, displayName: 'Ama RM', email: null };
    await sendBackToRm(7, SUPERVISOR, 'Fix', null);
    expect(emails()).toHaveLength(0);
    expect(notifications()).toHaveLength(1);
  });
});

describe('ESG: complete', () => {
  beforeEach(() => {
    current = makeApp({ status: 'WITH_ESG' });
  });

  it('Category A: stores the decision and tells and emails both the RM and the supervisor', async () => {
    await reviewAsEsg(7, ESG, { action: 'COMPLETE', approvedCategory: 'A', categoryChangeReason: 'Protected area', comment: 'c', response: 'r', nextStep: 'Full ESIA' }, '10.0.0.2');
    expect(verbs()).toEqual(['UPDATE applications SET', 'INSERT INTO application_reviews', 'INSERT INTO audit_log', 'INSERT INTO notifications', 'INSERT INTO notifications', 'INSERT INTO email_outbox', 'INSERT INTO email_outbox']);
    expect(statusUpdate().text).toContain("status = 'COMPLETED'");
    expect(statusUpdate().params).toEqual(['A', 7]);
    // stage, action, ..., approved, recommended, reason, response, next step, sent back to
    expect(sql[1]!.params).toEqual([7, 'ESG', 'COMPLETED', 30, 'Efua ESG', 'c', 'A', 'B', 'Protected area', 'r', 'Full ESIA', null]);
    expect(notifications().map((n) => n.params[0])).toEqual([10, 20]);
    expect(emails().map((e) => e.params[1])).toEqual([JSON.stringify(['ama@agricbank.com']), JSON.stringify(['kofi@agricbank.com'])]);
  });

  it('Category B: needs the next step, and the response is not stored', async () => {
    await refused(reviewAsEsg(7, ESG, { action: 'COMPLETE', approvedCategory: 'B', comment: 'c' }, null), 400);
    expect(sql).toHaveLength(0);
    await reviewAsEsg(7, ESG, { action: 'COMPLETE', approvedCategory: 'B', comment: 'c', nextStep: 'n', response: 'ignored' }, null);
    expect(sql[1]!.params.slice(6, 12)).toEqual(['B', 'B', null, null, 'n', null]);
  });

  it('Category C: completes with no comment at all', async () => {
    await reviewAsEsg(7, ESG, { action: 'COMPLETE', approvedCategory: 'C', categoryChangeReason: 'Low risk' }, null);
    expect(statusUpdate().params).toEqual(['C', 7]);
    expect(sql[1]!.params.slice(5, 12)).toEqual([null, 'C', 'B', 'Low risk', null, null, null]);
  });

  it('refuses a changed category without a reason, and Category A without a response', async () => {
    await refused(reviewAsEsg(7, ESG, { action: 'COMPLETE', approvedCategory: 'C' }, null), 400);
    await refused(reviewAsEsg(7, ESG, { action: 'COMPLETE', approvedCategory: 'A', categoryChangeReason: 'r', comment: 'c', nextStep: 'n' }, null), 400);
    expect(sql).toHaveLength(0);
  });

  it('works for an exclusion-list referral, which has no supervisor and no recommendation', async () => {
    current = makeApp({ status: 'REFERRED', supervisorUserId: null, official: { category: null, blocked: true, ruleSetVersion: 2, firedRules: [], computedAt: new Date() } });
    await reviewAsEsg(7, ESG, { action: 'COMPLETE', approvedCategory: 'A', comment: 'c', response: 'r', nextStep: 'n' }, null);
    expect(notifications().map((n) => n.params[0])).toEqual([10]);
    expect(emails()).toHaveLength(1);
  });

  it('cannot complete one that is not with ESG, or one already completed, or when someone got there first', async () => {
    const body = { action: 'COMPLETE', approvedCategory: 'C', categoryChangeReason: 'x' };
    current = makeApp({ status: 'WITH_SUPERVISOR' });
    await refused(reviewAsEsg(7, ESG, body, null), 409);
    current = makeApp({ status: 'COMPLETED' });
    await refused(reviewAsEsg(7, ESG, body, null), 409);
    current = makeApp({ status: 'WITH_ESG' });
    affectedRows = 0;
    await refused(reviewAsEsg(7, ESG, body, null), 409);
    expect(verbs()).toEqual(['UPDATE applications SET']);
  });
});

describe('ESG: send back', () => {
  beforeEach(() => {
    current = makeApp({ status: 'WITH_ESG' });
  });

  it.each([
    ['RM', 'DRAFT', [10]],
    ['SUPERVISOR', 'WITH_SUPERVISOR', [20]],
    ['BOTH', 'DRAFT', [10, 20]],
  ] as const)('to %s: status %s, and %j are told and emailed', async (to, status, told) => {
    await reviewAsEsg(7, ESG, { action: 'SEND_BACK', to, comment: 'Please redo' }, null);
    expect(statusUpdate().params).toEqual([status, 7]);
    expect(statusUpdate().text).toContain('approved_category = NULL');
    expect(sql[1]!.params.slice(1, 3)).toEqual(['ESG', 'SENT_BACK']);
    expect(sql[1]!.params[11]).toBe(to);
    expect(notifications().map((n) => n.params[0])).toEqual(told);
    expect(emails()).toHaveLength(told.length);
  });

  it('can be done after the application was completed', async () => {
    current = makeApp({ status: 'COMPLETED', approvedCategory: 'B' });
    await reviewAsEsg(7, ESG, { action: 'SEND_BACK', to: 'RM', comment: 'New facts' }, null);
    expect(statusUpdate().params).toEqual(['DRAFT', 7]);
  });

  it('cannot go to a supervisor when there was none (an exclusion-list referral)', async () => {
    current = makeApp({ status: 'REFERRED', supervisorUserId: null });
    await refused(reviewAsEsg(7, ESG, { action: 'SEND_BACK', to: 'SUPERVISOR', comment: 'x' }, null), 400);
    await refused(reviewAsEsg(7, ESG, { action: 'SEND_BACK', to: 'BOTH', comment: 'x' }, null), 400);
    expect(sql).toHaveLength(0);
    await reviewAsEsg(7, ESG, { action: 'SEND_BACK', to: 'RM', comment: 'x' }, null);
    expect(statusUpdate().params).toEqual(['DRAFT', 7]);
  });

  it('needs a comment, and cannot be done while it is with the supervisor or still a draft', async () => {
    await refused(reviewAsEsg(7, ESG, { action: 'SEND_BACK', to: 'RM', comment: '' }, null), 400);
    current = makeApp({ status: 'WITH_SUPERVISOR' });
    await refused(reviewAsEsg(7, ESG, { action: 'SEND_BACK', to: 'RM', comment: 'x' }, null), 409);
    current = makeApp({ status: 'DRAFT' });
    await refused(reviewAsEsg(7, ESG, { action: 'SEND_BACK', to: 'RM', comment: 'x' }, null), 409);
    expect(sql).toHaveLength(0);
  });

  it('is refused for an application the ESG Unit cannot see', async () => {
    current = null;
    await refused(reviewAsEsg(7, ESG, { action: 'SEND_BACK', to: 'RM', comment: 'x' }, null), 404);
    expect(sql).toHaveLength(0);
  });
});
