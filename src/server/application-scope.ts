import { type Role, hasRole } from './auth/roles';

interface Viewer {
  id: number;
  branchId: number | null;
  roles: Role[];
}

/**
 * The WHERE clause for the applications list: which rows this person may see. Every row it lets through must
 * also pass canView() in applications.ts, and the tests check the two against each other.
 * - An RM sees their own.
 * - Admins also see everything that is not a draft.
 * - The ESG Unit also sees what has reached it (with ESG, completed, referred).
 * - A supervisor also sees what the RM picked them for or what came from their own branch. Drafts are the RM's
 *   private work, except one that was sent back (it has a submitted date), which the supervisor already reviewed.
 */
export function applicationScope(user: Viewer): { sql: string; params: number[] } {
  if (hasRole(user.roles, ['ADMIN'])) return { sql: "a.status <> 'DRAFT' OR a.rm_user_id = ?", params: [user.id] };
  if (hasRole(user.roles, ['ESG'])) return { sql: "a.status IN ('WITH_ESG', 'COMPLETED', 'REFERRED') OR a.rm_user_id = ?", params: [user.id] };
  if (hasRole(user.roles, ['SUPERVISOR'])) {
    const submitted = "(a.status <> 'DRAFT' OR a.submitted_at IS NOT NULL)";
    if (user.branchId === null) return { sql: `(${submitted} AND a.supervisor_user_id = ?) OR a.rm_user_id = ?`, params: [user.id, user.id] };
    return { sql: `(${submitted} AND (a.branch_id = ? OR a.supervisor_user_id = ?)) OR a.rm_user_id = ?`, params: [user.branchId, user.id, user.id] };
  }
  return { sql: 'a.rm_user_id = ?', params: [user.id] };
}
