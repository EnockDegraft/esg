import 'server-only';
import { engineInput } from '@/applications/answers';
import { missingRegulatoryAttachments } from '@/applications/attachments';
import { missingFields } from '@/applications/fields';
import { currentEngine, evaluate } from '@/rules-engine';
import { type ApplicationView, ApplicationError, getApplication } from './applications';
import { listAttachments } from './attachments';
import { audit } from './audit';
import type { SessionUser } from './auth/session';
import { execute, transaction } from './db';
import { enqueueEsgEmail } from './mail';

const STALE = 'This application was changed in another window. Reload to see the latest version.';

/**
 * Submits a draft. The server re-evaluates the saved answers and never uses a category from the browser.
 * - Exclusion list Yes: the form becomes REFERRED once the required section 1 fields are filled.
 * - Otherwise: every required answer must be given, the category must be settled and the RM must attest;
 *   the form becomes SUBMITTED with that category.
 * Both record the official result (rule set version, fired rules), write the audit log and queue the
 * ESG Unit email in the same transaction. The caller sends queued email after the response.
 */
export async function submitApplication(
  id: number,
  user: SessionUser,
  rowVersion: number,
  attest: boolean,
  ip: string | null,
): Promise<ApplicationView> {
  const app = await getApplication(id, user);
  if (!app) throw new ApplicationError(404, 'Application not found.');
  if (!app.editable) throw new ApplicationError(409, 'This application has already been submitted.');
  if (app.rowVersion !== rowVersion) throw new ApplicationError(409, STALE);

  const result = evaluate(currentEngine, engineInput(app.fields, app.answers));
  const fieldGaps = missingFields(app.fields);
  const attachments = await listAttachments(id);
  let status: 'SUBMITTED' | 'REFERRED';
  if (result.blocked) {
    if (fieldGaps.length > 0) throw new ApplicationError(400, 'Some required fields are still blank.', fieldGaps);
    status = 'REFERRED';
  } else {
    const gaps = [...fieldGaps, ...result.missing];
    if (gaps.length > 0) throw new ApplicationError(400, 'Some required answers are still blank.', gaps);
    const selectedDocuments = Array.isArray(app.answers.regulatory_documents) ? app.answers.regulatory_documents : [];
    const missingDocuments = missingRegulatoryAttachments(selectedDocuments, attachments);
    if (missingDocuments.length > 0) {
      throw new ApplicationError(
        400,
        'Attach a copy for each selected regulatory document before submitting.',
        missingDocuments.map((doc) => `${doc.label} attachment`),
      );
    }
    // With every required answer given the engine always settles a category; this guards against a rule set that does not.
    if (result.category === null) throw new ApplicationError(400, 'The category could not be determined from the answers.');
    status = 'SUBMITTED';
  }
  if (!attest) throw new ApplicationError(400, 'Confirm the information is true and that the form cannot be edited after submission.', ['attestation']);
  const attested = attest;

  await transaction(async (conn) => {
    // The row_version check makes sure the answers just evaluated are the ones being submitted.
    const updated = await execute(
      `UPDATE applications
          SET status = ?, rule_set_version = ?, category = ?, submitted_at = UTC_TIMESTAMP(3),
              rm_attested = ?, rm_attested_at = IF(?, UTC_TIMESTAMP(3), NULL), row_version = row_version + 1
        WHERE id = ? AND rm_user_id = ? AND status = 'DRAFT' AND row_version = ?`,
      [status, result.ruleSetVersion, result.category, attested, attested, id, user.id, rowVersion],
      conn,
    );
    if (updated.affectedRows === 0) throw new ApplicationError(409, STALE);

    await execute(
      `INSERT INTO category_results (application_id, rule_set_version, form_version, category, blocked, fired_rules, missing, is_official, computed_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, TRUE, ?)`,
      [id, result.ruleSetVersion, result.formVersion, result.category, result.blocked, JSON.stringify(result.firedRules), JSON.stringify(result.missing), user.id],
      conn,
    );
    await audit(
      {
        action: status === 'REFERRED' ? 'application.referred' : 'application.submitted',
        userId: user.id,
        username: user.username,
        entityType: 'application',
        entityId: id,
        after: { referenceNo: app.referenceNo, status, category: result.category, ruleSetVersion: result.ruleSetVersion, firedRules: result.firedRules },
        ip,
      },
      conn,
    );
    const submittedApp = { ...app, status, submittedAt: new Date() };
    await enqueueEsgEmail(conn, submittedApp, result, status, attachments);
  });

  const saved = await getApplication(id, user);
  if (!saved) throw new ApplicationError(404, 'Application not found.');
  return saved;
}
