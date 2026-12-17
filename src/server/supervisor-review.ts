import 'server-only';
import { engineInput } from '@/applications/answers';
import { currentEngine, evaluate } from '@/rules-engine';
import { type ApplicationView, ApplicationError, getApplication } from './applications';
import { listAttachments } from './attachments';
import { audit } from './audit';
import type { SessionUser } from './auth/session';
import { execute, transaction } from './db';
import { enqueueEsgEmail, enqueueSendBackEmail } from './mail';
import { notify } from './notifications';
import { addReview } from './reviews';
import { getUser, listUserIdsWithRole } from './users';

/** The application, if this supervisor is the one the RM picked and it is waiting for them. */
async function applicationForSupervisor(id: number, user: SessionUser): Promise<ApplicationView> {
  const app = await getApplication(id, user);
  if (!app) throw new ApplicationError(404, 'Application not found.');
  if (app.supervisorUserId !== user.id) throw new ApplicationError(403, 'This application was sent to a different supervisor.');
  if (app.status !== 'WITH_SUPERVISOR') throw new ApplicationError(409, 'This application is no longer waiting for your review.');
  return app;
}

const customerOf = (app: ApplicationView) => app.fields.customerName ?? 'Unnamed customer';

/**
 * The supervisor signs, comments and sends the application to the ESG Unit. The ESG Unit gets the email with
 * the PDF and an inbox message, and the RM is told it has gone on.
 */
export async function sendToEsg(id: number, user: SessionUser, comment: string, ip: string | null): Promise<void> {
  const app = await applicationForSupervisor(id, user);
  const result = evaluate(currentEngine, engineInput(app.fields, app.answers));
  const attachments = await listAttachments(id);
  const esgUserIds = await listUserIdsWithRole('ESG');

  await transaction(async (conn) => {
    const updated = await execute(
      `UPDATE applications SET status = 'WITH_ESG', row_version = row_version + 1
        WHERE id = ? AND status = 'WITH_SUPERVISOR' AND supervisor_user_id = ?`,
      [id, user.id],
      conn,
    );
    if (updated.affectedRows === 0) throw new ApplicationError(409, 'This application is no longer waiting for your review.');

    await addReview(conn, id, 'SUPERVISOR', 'SIGNED', user, comment);
    await audit(
      { action: 'application.sent_to_esg', userId: user.id, username: user.username, entityType: 'application', entityId: id, after: { referenceNo: app.referenceNo, status: 'WITH_ESG' }, ip },
      conn,
    );
    await enqueueEsgEmail(conn, { ...app, status: 'WITH_ESG' }, result, 'SUBMITTED', attachments);
    await notify(conn, esgUserIds, id, `${app.referenceNo} (${customerOf(app)}) was signed by ${user.displayName} and is waiting for the ESG Unit.`);
    await notify(conn, [app.rmUserId], id, `${user.displayName} signed ${app.referenceNo} (${customerOf(app)}) and sent it to the ESG Unit.`);
  });
}

/** The supervisor sends the application back to the RM with a comment. It becomes the RM's draft again. */
export async function sendBackToRm(id: number, user: SessionUser, comment: string, ip: string | null): Promise<void> {
  const app = await applicationForSupervisor(id, user);
  const rm = await getUser(app.rmUserId);

  await transaction(async (conn) => {
    const updated = await execute(
      `UPDATE applications SET status = 'DRAFT', row_version = row_version + 1
        WHERE id = ? AND status = 'WITH_SUPERVISOR' AND supervisor_user_id = ?`,
      [id, user.id],
      conn,
    );
    if (updated.affectedRows === 0) throw new ApplicationError(409, 'This application is no longer waiting for your review.');

    await addReview(conn, id, 'SUPERVISOR', 'SENT_BACK', user, comment);
    await audit(
      { action: 'application.sent_back_by_supervisor', userId: user.id, username: user.username, entityType: 'application', entityId: id, after: { referenceNo: app.referenceNo, status: 'DRAFT' }, ip },
      conn,
    );
    await enqueueSendBackEmail(conn, app, rm?.email ?? null, user.displayName, comment);
    await notify(conn, [app.rmUserId], id, `${user.displayName} sent ${app.referenceNo} (${customerOf(app)}) back to you: ${comment}`);
  });
}
