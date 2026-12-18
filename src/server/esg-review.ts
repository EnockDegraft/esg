import 'server-only';
import { type EsgRequest, parseEsgRequest } from '@/applications/review';
import { type ApplicationView, ApplicationError, getApplication } from './applications';
import { audit } from './audit';
import type { SessionUser } from './auth/session';
import { execute, transaction } from './db';
import { enqueueDecisionEmail, enqueueSendBackEmail } from './mail';
import { notify } from './notifications';
import { addReview } from './reviews';
import { getUser } from './users';

type Person = { id: number; displayName: string; email: string | null };

const customerOf = (app: ApplicationView) => app.fields.customerName ?? 'Unnamed customer';
const TARGET_TEXT = { RM: 'the RM', SUPERVISOR: 'the supervisor', BOTH: 'the RM and the supervisor' } as const;

/**
 * The ESG Unit acts on an application: completes it with its decision, or sends it back.
 * `body` is whatever the browser sent; nothing in it is trusted until parseEsgRequest has checked it.
 */
export async function reviewAsEsg(id: number, user: SessionUser, body: unknown, ip: string | null): Promise<void> {
  const app = await getApplication(id, user);
  if (!app) throw new ApplicationError(404, 'Application not found.');

  const recommended = app.official?.category ?? null;
  const parsed = parseEsgRequest(body, recommended);
  if (!parsed.ok) throw new ApplicationError(400, parsed.error);

  const rm = await getUser(app.rmUserId);
  const supervisor = app.supervisorUserId === null ? null : await getUser(app.supervisorUserId);
  if (!rm) throw new ApplicationError(500, 'The RM of this application could not be found.');

  if (parsed.value.action === 'COMPLETE') await complete(app, user, parsed.value, recommended, rm, supervisor, ip);
  else await sendBack(app, user, parsed.value, rm, supervisor, ip);
}

async function complete(
  app: ApplicationView,
  user: SessionUser,
  req: Extract<EsgRequest, { action: 'COMPLETE' }>,
  recommended: 'A' | 'B' | 'C' | null,
  rm: Person,
  supervisor: Person | null,
  ip: string | null,
): Promise<void> {
  if (app.status !== 'WITH_ESG' && app.status !== 'REFERRED') throw new ApplicationError(409, 'This application is not waiting for the ESG Unit.');
  const people = [rm, ...(supervisor ? [supervisor] : [])];
  const decision = {
    byName: user.displayName,
    approvedCategory: req.approvedCategory,
    recommendedCategory: recommended,
    categoryChangeReason: req.categoryChangeReason,
    comment: req.comment,
    response: req.response,
    nextStep: req.nextStep,
  };
  const next = req.nextStep ? ` Next step: ${req.nextStep}` : '';

  await transaction(async (conn) => {
    const updated = await execute(
      `UPDATE applications SET status = 'COMPLETED', approved_category = ?, row_version = row_version + 1
        WHERE id = ? AND status IN ('WITH_ESG', 'REFERRED')`,
      [req.approvedCategory, app.id],
      conn,
    );
    if (updated.affectedRows === 0) throw new ApplicationError(409, 'This application is not waiting for the ESG Unit.');

    await addReview(conn, app.id, 'ESG', 'COMPLETED', user, req.comment, {
      approvedCategory: req.approvedCategory,
      recommendedCategory: recommended,
      categoryChangeReason: req.categoryChangeReason,
      response: req.response,
      nextStep: req.nextStep,
    });
    await audit(
      {
        action: 'application.completed',
        userId: user.id,
        username: user.username,
        entityType: 'application',
        entityId: app.id,
        before: { status: app.status, recommendedCategory: recommended },
        after: { status: 'COMPLETED', approvedCategory: req.approvedCategory, categoryChangeReason: req.categoryChangeReason },
        ip,
      },
      conn,
    );
    await notify(conn, people.map((p) => p.id), app.id, `${user.displayName} completed ${app.referenceNo} (${customerOf(app)}): Category ${req.approvedCategory}.${next}`);
    for (const person of people) await enqueueDecisionEmail(conn, { ...app, status: 'COMPLETED' }, person, decision);
  });
}

async function sendBack(
  app: ApplicationView,
  user: SessionUser,
  req: Extract<EsgRequest, { action: 'SEND_BACK' }>,
  rm: Person,
  supervisor: Person | null,
  ip: string | null,
): Promise<void> {
  if (app.status !== 'WITH_ESG' && app.status !== 'REFERRED' && app.status !== 'COMPLETED') throw new ApplicationError(409, 'This application is not with the ESG Unit.');
  if (req.to !== 'RM' && !supervisor) throw new ApplicationError(400, 'This application has no supervisor to send it back to.');

  // Back to the supervisor alone: it is theirs to review again. Otherwise the RM has to make the changes,
  // and a supervisor who is also told only gets to read it.
  const status = req.to === 'SUPERVISOR' ? 'WITH_SUPERVISOR' : 'DRAFT';
  const who = [...(req.to !== 'SUPERVISOR' ? [rm] : []), ...(req.to !== 'RM' && supervisor ? [supervisor] : [])];

  await transaction(async (conn) => {
    // Sending back withdraws a decision that was already made.
    const updated = await execute(
      `UPDATE applications SET status = ?, approved_category = NULL, row_version = row_version + 1
        WHERE id = ? AND status IN ('WITH_ESG', 'REFERRED', 'COMPLETED')`,
      [status, app.id],
      conn,
    );
    if (updated.affectedRows === 0) throw new ApplicationError(409, 'This application is not with the ESG Unit.');

    await addReview(conn, app.id, 'ESG', 'SENT_BACK', user, req.comment, { sentBackTo: req.to });
    await audit(
      {
        action: 'application.sent_back_by_esg',
        userId: user.id,
        username: user.username,
        entityType: 'application',
        entityId: app.id,
        before: { status: app.status, approvedCategory: app.approvedCategory },
        after: { status, sentBackTo: req.to },
        ip,
      },
      conn,
    );
    await notify(conn, who.map((p) => p.id), app.id, `${user.displayName} (ESG Unit) sent ${app.referenceNo} (${customerOf(app)}) back to ${TARGET_TEXT[req.to]}: ${req.comment}`);
    for (const person of who) await enqueueSendBackEmail(conn, app, person, user.displayName, req.comment);
  });
}
