import 'server-only';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { PoolConnection } from 'mysql2/promise';
import nodemailer from 'nodemailer';
import type { AttachmentInfo } from '@/applications/attachments';
import { SECTOR_OPTIONS } from '@/applications/fields';
import { formatDateTime, formatGhs } from '@/applications/summary';
import { type EvaluationResult, currentEngine } from '@/rules-engine';
import { type ApplicationView, getApplicationForSystem } from './applications';
import { listAttachments } from './attachments';
import { execute, query, transaction } from './db';
import { env } from './env';
import { renderApplicationPdf } from './pdf';
import { listReviews } from './reviews';

const MAX_ATTEMPTS = 8;
/** Minutes to wait before retry n (1-based). */
const backoffMinutes = (attempt: number) => Math.min(5 * 2 ** (attempt - 1), 240);

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** Subject lines must not carry line breaks from user text. */
const oneLine = (s: string) => s.replace(/[\r\n\t]+/g, ' ').trim();

const RULE_TEXT = new Map<string, string>([
  ...currentEngine.ruleSet.triggersB.map((r) => [r.id, r.description ?? r.id] as [string, string]),
  [currentEngine.ruleSet.categoryA.id, currentEngine.ruleSet.categoryA.description ?? 'Category A'],
]);

export type MailKind = 'SUBMITTED' | 'REFERRED' | 'SUPERVISOR_REVIEW' | 'SENT_BACK' | 'ESG_DECISION';

/** Subject and HTML body for the ESG Unit. Values typed by RMs are escaped. */
export function composeEsgEmail(app: ApplicationView, result: EvaluationResult, kind: 'SUBMITTED' | 'REFERRED', attachments: readonly AttachmentInfo[], appUrl: string) {
  const customer = app.fields.customerName ?? 'Unnamed customer';
  const outcome = kind === 'REFERRED' ? 'Referred: business activity on the exclusion list' : `Category ${result.category}`;
  const subject = oneLine(`ESRM ${app.referenceNo}: ${kind === 'REFERRED' ? 'Exclusion list referral' : `Category ${result.category}`} – ${customer}`).slice(0, 300);
  const link = `${appUrl.replace(/\/$/, '')}/applications/${app.id}`;
  const sector = SECTOR_OPTIONS.find((o) => o.code === app.fields.sector)?.label ?? '—';

  const rows: [string, string][] = [
    ['Reference', app.referenceNo],
    ['Customer', customer],
    ['Sector', sector],
    ['Current facility amount', formatGhs(app.fields.currentFacilityAmount)],
    ['Relationship Manager', `${app.fields.originatingRm ?? app.rmName}${app.fields.originatingBusinessUnit ? `, ${app.fields.originatingBusinessUnit}` : ''}`],
    ['Outcome', outcome],
    ['Submitted', formatDateTime(app.submittedAt)],
  ];
  const fired = result.firedRules.filter((f) => RULE_TEXT.has(f.id)).map((f) => `<li>${esc(RULE_TEXT.get(f.id)!)}</li>`).join('');
  const docs = attachments
    .map((a) => `<li><a href="${esc(`${appUrl.replace(/\/$/, '')}/api/applications/${app.id}/attachments/${a.id}`)}">${esc(a.name)}</a></li>`)
    .join('');

  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;font-size:14px;color:#0f172a">
<p>${kind === 'REFERRED' ? 'An RM has referred a credit request to the ESG Unit because the business activity is on the E&amp;S Exclusion List.' : 'A new ESRM screening and categorization form has been submitted.'}</p>
<table cellpadding="4" style="border-collapse:collapse">${rows
    .map(([k, v]) => `<tr><td style="color:#475569;padding-right:12px">${esc(k)}</td><td><strong>${esc(v)}</strong></td></tr>`)
    .join('')}</table>
${fired ? `<p style="margin-bottom:4px">Rules applied:</p><ul style="margin-top:0">${fired}</ul>` : ''}
<p style="margin-bottom:4px">Documents attached by the RM${docs ? '' : ': none'}</p>${docs ? `<ul style="margin-top:0">${docs}</ul>` : ''}
<p><a href="${esc(link)}">Open the application</a> (sign-in required). The full form is attached as a PDF.</p>
</body></html>`;
  return { subject, html };
}

/** Queues the ESG Unit email inside the submit transaction, so a submission never goes without its email. */
export async function enqueueEsgEmail(
  conn: PoolConnection,
  app: ApplicationView,
  result: EvaluationResult,
  kind: 'SUBMITTED' | 'REFERRED',
  attachments: readonly AttachmentInfo[],
): Promise<void> {
  const { subject, html } = composeEsgEmail(app, result, kind, attachments, env().APP_URL);
  await execute(
    `INSERT INTO email_outbox (application_id, kind, recipients, subject, body_html) VALUES (?, ?, ?, ?, ?)`,
    [app.id, kind, JSON.stringify(env().ESG_UNIT_EMAILS), subject, html],
    conn,
  );
}

/** Subject and HTML body asking a supervisor to review an application. Values typed by RMs are escaped. */
export function composeSupervisorEmail(app: ApplicationView, result: EvaluationResult, supervisorName: string, appUrl: string) {
  const customer = app.fields.customerName ?? 'Unnamed customer';
  const subject = oneLine(`ESRM ${app.referenceNo}: awaiting your review – ${customer}`).slice(0, 300);
  const link = `${appUrl.replace(/\/$/, '')}/applications/${app.id}`;
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;font-size:14px;color:#0f172a">
<p>Dear ${esc(supervisorName)},</p>
<p>${esc(app.rmName)} has submitted an ESRM screening and categorization form for your review.</p>
<table cellpadding="4" style="border-collapse:collapse">${[
    ['Reference', app.referenceNo],
    ['Customer', customer],
    ['Recommended category', result.category ? `Category ${result.category}` : '—'],
    ['Current facility amount', formatGhs(app.fields.currentFacilityAmount)],
  ]
    .map(([k, v]) => `<tr><td style="color:#475569;padding-right:12px">${esc(k!)}</td><td><strong>${esc(v!)}</strong></td></tr>`)
    .join('')}</table>
<p><a href="${esc(link)}">Open the application</a> (sign-in required). The full form is attached as a PDF.</p>
</body></html>`;
  return { subject, html };
}

/** Queues the supervisor's email inside the submit transaction. The supervisor's inbox message is added separately. */
export async function enqueueSupervisorEmail(
  conn: PoolConnection,
  app: ApplicationView,
  result: EvaluationResult,
  supervisor: { displayName: string; email: string | null },
): Promise<void> {
  if (!supervisor.email) return; // No address on file: the inbox message still reaches them.
  const { subject, html } = composeSupervisorEmail(app, result, supervisor.displayName, env().APP_URL);
  await execute(
    `INSERT INTO email_outbox (application_id, kind, recipients, subject, body_html) VALUES (?, 'SUPERVISOR_REVIEW', ?, ?, ?)`,
    [app.id, JSON.stringify([supervisor.email]), subject, html],
    conn,
  );
}

/** Subject and HTML body telling someone an application was sent back to them (or to them and others). Typed text is escaped. */
export function composeSendBackEmail(app: ApplicationView, toName: string, byName: string, comment: string, appUrl: string) {
  const customer = app.fields.customerName ?? 'Unnamed customer';
  const subject = oneLine(`ESRM ${app.referenceNo}: sent back to you – ${customer}`).slice(0, 300);
  const link = `${appUrl.replace(/\/$/, '')}/applications/${app.id}`;
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;font-size:14px;color:#0f172a">
<p>Dear ${esc(toName)},</p>
<p>${esc(byName)} has sent <strong>${esc(app.referenceNo)}</strong> (${esc(customer)}) back with this comment:</p>
<blockquote style="margin:8px 0;padding:8px 12px;border-left:3px solid #94a3b8;white-space:pre-wrap">${esc(comment)}</blockquote>
<p><a href="${esc(link)}">Open the application</a> (sign-in required), see what needs to change and take it from there.</p>
</body></html>`;
  return { subject, html };
}

/** Queues the send-back email inside the same transaction. No address on file: the inbox message still reaches them. */
export async function enqueueSendBackEmail(
  conn: PoolConnection,
  app: ApplicationView,
  to: { displayName: string; email: string | null },
  byName: string,
  comment: string,
): Promise<void> {
  if (!to.email) return;
  const { subject, html } = composeSendBackEmail(app, to.displayName, byName, comment, env().APP_URL);
  await execute(`INSERT INTO email_outbox (application_id, kind, recipients, subject, body_html) VALUES (?, 'SENT_BACK', ?, ?, ?)`, [app.id, JSON.stringify([to.email]), subject, html], conn);
}

export interface EsgDecision {
  byName: string;
  approvedCategory: 'A' | 'B' | 'C';
  recommendedCategory: 'A' | 'B' | 'C' | null;
  categoryChangeReason: string | null;
  comment: string | null;
  response: string | null;
  nextStep: string | null;
}

/** Subject and HTML body telling the RM or supervisor what the ESG Unit decided. Typed text is escaped. */
export function composeDecisionEmail(app: ApplicationView, d: EsgDecision, toName: string, appUrl: string) {
  const customer = app.fields.customerName ?? 'Unnamed customer';
  const subject = oneLine(`ESRM ${app.referenceNo}: ESG decision, Category ${d.approvedCategory} – ${customer}`).slice(0, 300);
  const link = `${appUrl.replace(/\/$/, '')}/applications/${app.id}`;
  const rows: [string, string][] = [
    ['Reference', app.referenceNo],
    ['Customer', customer],
    ['Approved category', `Category ${d.approvedCategory}${d.recommendedCategory && d.recommendedCategory !== d.approvedCategory ? ` (the form recommended Category ${d.recommendedCategory})` : ''}`],
  ];
  if (d.categoryChangeReason) rows.push(['Reason for the change', d.categoryChangeReason]);
  if (d.comment) rows.push(['Comment', d.comment]);
  if (d.response) rows.push(['Response', d.response]);
  if (d.nextStep) rows.push(['Next step', d.nextStep]);
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;font-size:14px;color:#0f172a">
<p>Dear ${esc(toName)},</p>
<p>${esc(d.byName)} of the ESG Unit has completed the review of this application.</p>
<table cellpadding="4" style="border-collapse:collapse">${rows
    .map(([k, v]) => `<tr><td style="color:#475569;padding-right:12px;vertical-align:top">${esc(k)}</td><td><strong style="white-space:pre-wrap">${esc(v)}</strong></td></tr>`)
    .join('')}</table>
<p><a href="${esc(link)}">Open the application</a> (sign-in required). The full form and review history are attached as a PDF.</p>
</body></html>`;
  return { subject, html };
}

/** Queues the decision email for one person inside the same transaction. No address on file: the inbox message still reaches them. */
export async function enqueueDecisionEmail(conn: PoolConnection, app: ApplicationView, to: { displayName: string; email: string | null }, d: EsgDecision): Promise<void> {
  if (!to.email) return;
  const { subject, html } = composeDecisionEmail(app, d, to.displayName, env().APP_URL);
  await execute(`INSERT INTO email_outbox (application_id, kind, recipients, subject, body_html) VALUES (?, 'ESG_DECISION', ?, ?, ?)`, [app.id, JSON.stringify([to.email]), subject, html], conn);
}

interface OutboxRow {
  id: number;
  application_id: number;
  recipients: unknown;
  subject: string;
  body_html: string;
  attempts: number;
}

function transport() {
  const e = env();
  if (!e.SMTP_HOST) return { preview: true as const, t: nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' }) };
  return {
    preview: false as const,
    t: nodemailer.createTransport({
      host: e.SMTP_HOST,
      port: e.SMTP_PORT,
      secure: e.SMTP_SECURE,
      auth: e.SMTP_USER ? { user: e.SMTP_USER, pass: e.SMTP_PASSWORD ?? '' } : undefined,
    }),
  };
}

/**
 * Sends queued emails that are due. Safe to run from several processes at once: rows are claimed with
 * SKIP LOCKED and pushed into the future while being sent, so a crash mid-send is retried later.
 * Returns how many were sent.
 */
export async function deliverDueEmails(limit = 10): Promise<{ sent: number; failed: number }> {
  const claimed = await transaction(async (conn) => {
    const rows = await query<OutboxRow>(
      `SELECT id, application_id, recipients, subject, body_html, attempts FROM email_outbox
        WHERE status IN ('PENDING', 'FAILED', 'SENDING') AND attempts < ? AND next_attempt_at <= UTC_TIMESTAMP(3)
        ORDER BY id LIMIT ${Number(limit)} FOR UPDATE SKIP LOCKED`,
      [MAX_ATTEMPTS],
      conn,
    );
    for (const r of rows) {
      await execute(
        `UPDATE email_outbox SET status = 'SENDING', attempts = attempts + 1, next_attempt_at = UTC_TIMESTAMP(3) + INTERVAL 10 MINUTE WHERE id = ?`,
        [r.id],
        conn,
      );
    }
    return rows;
  });

  let sent = 0;
  let failed = 0;
  const { preview, t } = transport();
  for (const r of claimed) {
    try {
      const recipients = (typeof r.recipients === 'string' ? JSON.parse(r.recipients) : r.recipients) as string[];
      if (!preview && recipients.length === 0) throw new Error('No recipients configured (ESG_UNIT_EMAILS for the ESG Unit)');
      const app = await getApplicationForSystem(r.application_id);
      if (!app) throw new Error(`Application ${r.application_id} not found`);
      const pdf = await renderApplicationPdf(app, await listAttachments(app.id), await listReviews(app.id));
      const info = await t.sendMail({
        from: env().MAIL_FROM,
        to: recipients.length ? recipients : 'esg-unit@preview.invalid',
        subject: r.subject,
        html: r.body_html,
        attachments: [{ filename: `${app.referenceNo}.pdf`, content: pdf, contentType: 'application/pdf' }],
      });
      if (preview) {
        const dir = path.resolve(process.cwd(), env().STORAGE_DIR, 'mail-preview');
        await mkdir(dir, { recursive: true });
        await writeFile(path.join(dir, `${r.id}-${app.referenceNo}.eml`), (info as { message: Buffer }).message, { mode: 0o600 });
      }
      await execute(`UPDATE email_outbox SET status = 'SENT', sent_at = UTC_TIMESTAMP(3), last_error = ? WHERE id = ?`, [
        preview ? 'Development preview: written to mail-preview, not sent' : null,
        r.id,
      ]);
      sent++;
    } catch (e) {
      failed++;
      const attempt = r.attempts + 1;
      await execute(
        `UPDATE email_outbox SET status = 'FAILED', last_error = ?, next_attempt_at = UTC_TIMESTAMP(3) + INTERVAL ? MINUTE WHERE id = ?`,
        [String(e instanceof Error ? e.message : e).slice(0, 2000), backoffMinutes(attempt), r.id],
      );
      console.error(`email ${r.id} failed (attempt ${attempt} of ${MAX_ATTEMPTS}):`, e instanceof Error ? e.message : e);
    }
  }
  return { sent, failed };
}
