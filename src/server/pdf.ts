import 'server-only';
import PDFDocument from 'pdfkit';
import { engineInput } from '@/applications/answers';
import type { AttachmentInfo } from '@/applications/attachments';
import { ATTESTATION_TEXT, buildSummary, formatDateTime } from '@/applications/summary';
import { currentEngine, evaluate } from '@/rules-engine';
import { signedLabel } from '@/applications/review';
import type { ApplicationStatus, ApplicationView } from './applications';
import type { ReviewEntry } from './reviews';

/** Characters the built-in Helvetica (WinAnsi) can draw; anything else becomes "?" rather than garbage. */
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
function safe(text: string): string {
  let out = '';
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    out += c === 0x0a || (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WIN_ANSI_EXTRA.has(ch) ? ch : '?';
  }
  return out;
}

const STATUS_TEXT: Record<ApplicationStatus, string> = {
  DRAFT: 'Draft (not submitted)',
  WITH_SUPERVISOR: 'With the supervisor for review',
  WITH_ESG: 'With the ESG Unit',
  COMPLETED: 'Completed by the ESG Unit',
  REFERRED: 'Referred to the ESG Unit (exclusion list)',
};
const RULE_TEXT = new Map<string, string>([
  ...currentEngine.ruleSet.block.map((r) => [r.id, r.message] as [string, string]),
  ...currentEngine.ruleSet.triggersB.map((r) => [r.id, r.description ?? r.id] as [string, string]),
  [currentEngine.ruleSet.categoryA.id, currentEngine.ruleSet.categoryA.description ?? 'Category A'],
]);

/**
 * The application as a PDF summary for the ESG Unit. A submitted application cannot change, so the
 * PDF can be rebuilt at any time; it shows the category and rules the server recorded.
 */
export async function renderApplicationPdf(app: ApplicationView, attachments: readonly AttachmentInfo[], reviews: readonly ReviewEntry[] = []): Promise<Buffer> {
  const result = evaluate(currentEngine, engineInput(app.fields, app.answers));
  const category = app.official ? app.official.category : result.category;
  const fired = app.official ? app.official.firedRules : result.firedRules;
  const sections = buildSummary({ ...app, attachments, result, category, rmAttestedAt: app.rmAttestedAt });

  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 50, bottom: 60, left: 50, right: 50 },
    bufferPages: true,
    info: { Title: safe(`ESRM ${app.referenceNo}`), Author: 'ADB ESRM application', Subject: 'E&S screening and categorization' },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const green = '#166534';
  const grey = '#475569';

  doc.font('Helvetica').fontSize(9).fillColor(grey).text('Agricultural Development Bank Plc');
  doc.moveDown(0.2).font('Helvetica-Bold').fontSize(14).fillColor('black').text('Environmental and Social Risk Management (ESRM)');
  doc.font('Helvetica').fontSize(11).text('Screening and Categorization Form');
  doc.moveDown(0.6);

  const meta: [string, string][] = [
    ['Reference', app.referenceNo],
    ['Status', STATUS_TEXT[app.status]],
    ['Submitted', formatDateTime(app.submittedAt)],
    ['Relationship Manager', app.rmName],
    ['Rule set version', String(app.official?.ruleSetVersion ?? result.ruleSetVersion)],
    ...(app.approvedCategory ? ([['ESG-approved category', `Category ${app.approvedCategory}`]] as [string, string][]) : []),
  ];
  for (const [k, v] of meta) doc.font('Helvetica-Bold').fontSize(10).text(`${k}: `, { continued: true }).font('Helvetica').text(safe(v));
  doc.moveDown(0.4);
  const headline = app.status === 'REFERRED' || result.blocked ? 'Referred to ESG Unit (exclusion list)' : category ? `Category ${category}` : 'Category not yet determined';
  doc.font('Helvetica-Bold').fontSize(13).fillColor(green).text(safe(`Recommended initial categorization: ${headline}`));
  doc.fillColor('black').moveDown(0.6);

  const heading = (title: string) => {
    if (doc.y > doc.page.height - doc.page.margins.bottom - 60) doc.addPage();
    doc.moveDown(0.5);
    const y = doc.y;
    doc.rect(doc.page.margins.left, y, width, 18).fill('#e2e8f0');
    doc.fillColor('black').font('Helvetica-Bold').fontSize(10.5).text(safe(title), doc.page.margins.left + 6, y + 4, { width: width - 12 });
    doc.x = doc.page.margins.left;
    doc.y = y + 24;
  };

  for (const s of sections) {
    heading(s.title);
    if (s.note) doc.font('Helvetica-Oblique').fontSize(9.5).fillColor(grey).text(safe(s.note), { width }).fillColor('black').moveDown(0.3);
    for (const r of s.rows) {
      const long = r.label.length > 60;
      doc.font('Helvetica-Bold').fontSize(9).fillColor(grey);
      if (long) {
        doc.text(safe(`${r.row ? `Row ${r.row}. ` : ''}${r.label}`), { width });
        doc.font('Helvetica').fontSize(10).fillColor('black').text(safe(r.value), { width });
      } else {
        doc.text(safe(`${r.row ? `Row ${r.row}. ` : ''}${r.label}: `), { continued: true, width }).font('Helvetica').fontSize(10).fillColor('black').text(safe(r.value));
      }
      if (r.comment) doc.font('Helvetica-Oblique').fontSize(9).fillColor(grey).text(safe(`Comments: ${r.comment}`), { width });
      doc.fillColor('black').moveDown(0.35);
    }
  }

  heading('Rules applied');
  if (fired.length === 0) doc.font('Helvetica').fontSize(10).text('No Category B trigger.');
  for (const f of fired) doc.font('Helvetica').fontSize(9.5).text(safe(`• ${RULE_TEXT.get(f.id) ?? f.id}`), { width });
  if (reviews.length > 0) {
    heading('Review history');
    for (const r of reviews) {
      const what = r.action === 'SIGNED' ? signedLabel(r.userName) : r.action === 'SENT_BACK' ? `${r.userName} - Sent back` : `${r.userName} - Completed`;
      doc.font('Helvetica-Bold').fontSize(10).text(safe(`${what}  ·  ${formatDateTime(r.createdAt)}`), { width });
      const details: [string, string | null][] = [
        ['Approved category', r.approvedCategory ? `Category ${r.approvedCategory}${r.recommendedCategory && r.recommendedCategory !== r.approvedCategory ? ` (the form recommended Category ${r.recommendedCategory})` : ''}` : null],
        ['Reason for the change', r.categoryChangeReason],
        ['Comment', r.comment],
        ['Response', r.response],
        ['Next step', r.nextStep],
        ['Sent back to', r.sentBackTo === 'RM' ? 'the RM' : r.sentBackTo === 'SUPERVISOR' ? 'the supervisor' : r.sentBackTo === 'BOTH' ? 'the RM and the supervisor' : null],
      ];
      for (const [label, value] of details) if (value) doc.font('Helvetica').fontSize(10).text(safe(`${label}: ${value}`), { width });
      doc.moveDown(0.35);
    }
  }
  if (app.status !== 'DRAFT' && !result.blocked) {
    doc.moveDown(0.6).font('Helvetica-Oblique').fontSize(9).fillColor(grey).text(safe(`Attestation: ${ATTESTATION_TEXT}`), { width });
  }

  // Footer on every page.
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(grey)
      .text(safe(`${app.referenceNo} · Page ${i + 1} of ${range.count}`), doc.page.margins.left, doc.page.height - 35, { width, align: 'center' });
    doc.page.margins.bottom = bottom;
  }

  doc.end();
  return done;
}
