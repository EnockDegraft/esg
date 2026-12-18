import 'server-only';
import type { PoolConnection } from 'mysql2/promise';
import type { Category, SendBackTo } from '@/applications/review';
import { execute, query } from './db';
import type { SessionUser } from './auth/session';

export interface ReviewEntry {
  id: number;
  stage: 'SUPERVISOR' | 'ESG';
  action: 'SIGNED' | 'SENT_BACK' | 'COMPLETED';
  userName: string;
  comment: string | null;
  createdAt: Date;
  /** The ESG decision, on COMPLETED rows. */
  approvedCategory: Category | null;
  recommendedCategory: Category | null;
  categoryChangeReason: string | null;
  response: string | null;
  nextStep: string | null;
  /** Who an ESG send-back went to. */
  sentBackTo: SendBackTo | null;
}

/** The extra fields of an ESG step. Anything left out is stored as empty. */
export type ReviewExtra = Partial<Pick<ReviewEntry, 'approvedCategory' | 'recommendedCategory' | 'categoryChangeReason' | 'response' | 'nextStep' | 'sentBackTo'>>;

interface Row {
  id: number;
  stage: ReviewEntry['stage'];
  action: ReviewEntry['action'];
  user_name: string;
  comment: string | null;
  created_at: Date;
  approved_category: Category | null;
  recommended_category: Category | null;
  category_change_reason: string | null;
  response: string | null;
  next_step: string | null;
  sent_back_to: SendBackTo | null;
}

/** Everything reviewers have done on an application, oldest first. */
export async function listReviews(applicationId: number): Promise<ReviewEntry[]> {
  const rows = await query<Row>(
    `SELECT id, stage, action, user_name, comment, created_at, approved_category, recommended_category,
            category_change_reason, response, next_step, sent_back_to
       FROM application_reviews WHERE application_id = ? ORDER BY id`,
    [applicationId],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    stage: r.stage,
    action: r.action,
    userName: r.user_name,
    comment: r.comment,
    createdAt: r.created_at,
    approvedCategory: r.approved_category,
    recommendedCategory: r.recommended_category,
    categoryChangeReason: r.category_change_reason,
    response: r.response,
    nextStep: r.next_step,
    sentBackTo: r.sent_back_to,
  }));
}

/** Records a review step. Pass the transaction's connection so it commits with the status change. */
export async function addReview(
  conn: PoolConnection,
  applicationId: number,
  stage: ReviewEntry['stage'],
  action: ReviewEntry['action'],
  user: SessionUser,
  comment: string | null,
  extra: ReviewExtra = {},
): Promise<void> {
  await execute(
    `INSERT INTO application_reviews
       (application_id, stage, action, user_id, user_name, comment, approved_category, recommended_category,
        category_change_reason, response, next_step, sent_back_to)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      applicationId,
      stage,
      action,
      user.id,
      user.displayName,
      comment,
      extra.approvedCategory ?? null,
      extra.recommendedCategory ?? null,
      extra.categoryChangeReason ?? null,
      extra.response ?? null,
      extra.nextStep ?? null,
      extra.sentBackTo ?? null,
    ],
    conn,
  );
}
