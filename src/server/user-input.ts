/** Checks what the browser sends when a user is set up or edited. Pure functions, unit tested. */
import { type Role, SELF_SELECT_ROLES, WORK_ROLES } from './auth/roles';
import type { Branch } from './branches';

export interface UserChanges {
  branchId?: number;
  workRole?: Role;
  isAdmin?: boolean;
  active?: boolean;
}

const isWorkRole = (v: unknown): v is Role => (WORK_ROLES as readonly unknown[]).includes(v);
const isSelfSelectRole = (v: unknown): v is Role => (SELF_SELECT_ROLES as readonly unknown[]).includes(v);
const isBranchId = (v: unknown, branches: readonly Branch[]): v is number => branches.some((b) => b.id === v);

/** First sign-in: a branch or department from `branches`, and one of the roles a user may pick for themselves. */
export function parseSetup(body: unknown, branches: readonly Branch[]): { branchId: number; workRole: Role } | null {
  const { branchId, workRole } = (body ?? {}) as Record<string, unknown>;
  if (!isBranchId(branchId, branches)) return null;
  return isSelfSelectRole(workRole) ? { branchId, workRole } : null;
}

/** An admin's edit: any of the four fields, but at least one, and every field given must be valid. */
export function parseAdminChanges(body: unknown, branches: readonly Branch[]): UserChanges | null {
  const { branchId, workRole, isAdmin, active } = (body ?? {}) as Record<string, unknown>;
  const changes: UserChanges = {};

  if (branchId !== undefined) {
    if (!isBranchId(branchId, branches)) return null;
    changes.branchId = branchId;
  }
  if (workRole !== undefined) {
    if (!isWorkRole(workRole)) return null;
    changes.workRole = workRole;
  }
  if (isAdmin !== undefined) {
    if (typeof isAdmin !== 'boolean') return null;
    changes.isAdmin = isAdmin;
  }
  if (active !== undefined) {
    if (typeof active !== 'boolean') return null;
    changes.active = active;
  }

  return Object.keys(changes).length > 0 ? changes : null;
}
