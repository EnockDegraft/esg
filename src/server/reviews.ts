import 'server-only';
import type { PoolConnection } from 'mysql2/promise';
import { execute, query } from './db';
import type { SessionUser } from './auth/session';

export interface ReviewEntry {
  id: number;
  stage: 'SUPERVISOR' | 'ESG';
  action: 'SIGNED' | 'SENT_BACK' | 'COMPLETED';
  userName: string;
  comment: string | null;
  createdAt: Date;
}

/** Everything reviewers have done on an application, oldest first. */
export async function listReviews(applicationId: number): Promise<ReviewEntry[]> {
  const rows = await query<{ id: number; stage: ReviewEntry['stage']; action: ReviewEntry['action']; user_name: string; comment: string | null; created_at: Date }>(
    'SELECT id, stage, action, user_name, comment, created_at FROM application_reviews WHERE application_id = ? ORDER BY id',
    [applicationId],
  );
  return rows.map((r) => ({ id: Number(r.id), stage: r.stage, action: r.action, userName: r.user_name, comment: r.comment, createdAt: r.created_at }));
}

/** Records a review step. Pass the transaction's connection so it commits with the status change. */
export async function addReview(
  conn: PoolConnection,
  applicationId: number,
  stage: ReviewEntry['stage'],
  action: ReviewEntry['action'],
  user: SessionUser,
  comment: string | null,
): Promise<void> {
  await execute(
    'INSERT INTO application_reviews (application_id, stage, action, user_id, user_name, comment) VALUES (?, ?, ?, ?, ?, ?)',
    [applicationId, stage, action, user.id, user.displayName, comment],
    conn,
  );
}
