import 'server-only';
import { query } from './db';

/**
 * Branches and departments a user can belong to, read from the `branches` table.
 * To add or rename one, change that table. No code change is needed.
 */
export async function listBranches(): Promise<string[]> {
  const rows = await query<{ name: string }>('SELECT name FROM branches ORDER BY name');
  return rows.map((r) => r.name);
}
