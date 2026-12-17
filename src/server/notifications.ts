import 'server-only';
import type { PoolConnection } from 'mysql2/promise';
import { execute, query } from './db';

export interface Notification {
  id: number;
  applicationId: number | null;
  message: string;
  read: boolean;
  createdAt: Date;
}

interface Row {
  id: number;
  application_id: number | null;
  message: string;
  read_at: Date | null;
  created_at: Date;
}

/** Adds one inbox message for each user. Pass the transaction's connection so it commits with the change. */
export async function notify(conn: PoolConnection, userIds: number[], applicationId: number, message: string): Promise<void> {
  for (const userId of userIds) {
    await execute('INSERT INTO notifications (user_id, application_id, message) VALUES (?, ?, ?)', [userId, applicationId, message.slice(0, 300)], conn);
  }
}

export async function unreadCount(userId: number): Promise<number> {
  const [row] = await query<{ total: number }>('SELECT COUNT(*) AS total FROM notifications WHERE user_id = ? AND read_at IS NULL', [userId]);
  return Number(row?.total ?? 0);
}

/** The newest messages first, read or not. */
export async function listNotifications(userId: number, limit = 100): Promise<Notification[]> {
  const rows = await query<Row>(
    `SELECT id, application_id, message, read_at, created_at FROM notifications
      WHERE user_id = ? ORDER BY id DESC LIMIT ${Number(limit)}`,
    [userId],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    applicationId: r.application_id === null ? null : Number(r.application_id),
    message: r.message,
    read: r.read_at !== null,
    createdAt: r.created_at,
  }));
}

/** Marks the user's own message as read and returns the application it is about (null if none, or not theirs). */
export async function openNotification(id: number, userId: number): Promise<number | null> {
  await execute('UPDATE notifications SET read_at = COALESCE(read_at, UTC_TIMESTAMP(3)) WHERE id = ? AND user_id = ?', [id, userId]);
  const [row] = await query<{ application_id: number | null }>('SELECT application_id FROM notifications WHERE id = ? AND user_id = ?', [id, userId]);
  return row?.application_id == null ? null : Number(row.application_id);
}

export async function markAllRead(userId: number): Promise<void> {
  await execute('UPDATE notifications SET read_at = UTC_TIMESTAMP(3) WHERE user_id = ? AND read_at IS NULL', [userId]);
}
