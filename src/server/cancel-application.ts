import 'server-only';
import { audit } from './audit';
import type { SessionUser } from './auth/session';
import { execute, query, transaction } from './db';
import { type ApplicationStatus, ApplicationError } from './applications';
import { removeApplicationFiles } from './attachments';

interface DraftRow {
  reference_no: string;
  status: ApplicationStatus;
}

/**
 * Permanently removes an RM's draft and releases its ESRM reference number for reuse.
 * The application row and its answers, attachments, and category results are deleted together.
 */
export async function cancelDraft(applicationId: number, user: SessionUser, ip: string | null): Promise<void> {
  const referenceNo = await transaction(async (conn) => {
    const [draft] = await query<DraftRow>(
      'SELECT reference_no, status FROM applications WHERE id = ? AND rm_user_id = ? FOR UPDATE',
      [applicationId, user.id],
      conn,
    );
    if (!draft) throw new ApplicationError(404, 'Application not found.');
    if (draft.status !== 'DRAFT') throw new ApplicationError(409, 'Only a draft can be cancelled.');

    const match = /^ESRM-(\d{4})-(\d{6})$/.exec(draft.reference_no);
    if (!match) throw new Error(`Invalid application reference number: ${draft.reference_no}`);

    const deleted = await execute(
      "DELETE FROM applications WHERE id = ? AND rm_user_id = ? AND status = 'DRAFT'",
      [applicationId, user.id],
      conn,
    );
    if (deleted.affectedRows !== 1) throw new ApplicationError(409, 'This application can no longer be cancelled.');

    await execute('INSERT INTO reusable_reference_numbers (year, sequence_no) VALUES (?, ?)', [Number(match[1]), Number(match[2])], conn);
    await audit(
      {
        action: 'application.cancelled',
        userId: user.id,
        username: user.username,
        entityType: 'application',
        entityId: applicationId,
        before: { referenceNo: draft.reference_no },
        after: { referenceReleasedForReuse: true },
        ip,
      },
      conn,
    );
    return draft.reference_no;
  });

  try {
    await removeApplicationFiles(applicationId);
  } catch (error) {
    console.error(`Could not remove uploaded files for cancelled draft ${referenceNo}:`, error);
    throw new ApplicationError(500, 'The draft was cancelled, but its uploaded files could not be removed. Contact support.');
  }
}
