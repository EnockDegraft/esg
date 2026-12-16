import 'server-only';
import { query } from './db';

export interface Branch {
  id: number;
  name: string;
}

/**
 * Branches and departments a user can belong to, read from the `branches` table.
 * To add or rename one, change that table. No code change is needed.
 */
export async function listBranches(): Promise<Branch[]> {
  const rows = await query<Branch>('SELECT id, name FROM branches ORDER BY name');
  return rows.map((r) => ({ id: Number(r.id), name: r.name }));
}
