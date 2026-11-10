import 'server-only';
import type { PoolConnection } from 'mysql2/promise';
import { execute, pool } from './db';

export interface AuditEntry {
  action: string;
  userId?: number | null;
  username?: string | null;
  entityType?: string | null;
  entityId?: string | number | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
}

/** Appends to audit_log. Pass the transaction's connection so the entry commits or rolls back with the change. */
export async function audit(entry: AuditEntry, runner: PoolConnection | ReturnType<typeof pool> = pool()): Promise<void> {
  await execute(
    `INSERT INTO audit_log (user_id, username, action, entity_type, entity_id, before_json, after_json, ip)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.userId ?? null,
      entry.username ?? null,
      entry.action,
      entry.entityType ?? null,
      entry.entityId === undefined || entry.entityId === null ? null : String(entry.entityId),
      entry.before === undefined ? null : JSON.stringify(entry.before),
      entry.after === undefined ? null : JSON.stringify(entry.after),
      entry.ip ?? null,
    ],
    runner,
  );
}
