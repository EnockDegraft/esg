import { type Role, workRoleOf } from './auth/roles';

export interface UserFilter {
  /** Matches part of the name, username or email. */
  search: string;
  /** A work role, or ADMIN. Empty means any. */
  role: string;
  /** A branch id. Empty means any. */
  branchId: string;
}

interface Filterable {
  username: string;
  displayName: string;
  email: string | null;
  branchId: number | null;
  roles: Role[];
}

/** Keeps the users that match every filter that was filled in. */
export function filterUsers<T extends Filterable>(users: T[], filter: UserFilter): T[] {
  const search = filter.search.trim().toLowerCase();

  return users.filter((u) => {
    if (search) {
      const text = `${u.displayName} ${u.username} ${u.email ?? ''}`.toLowerCase();
      if (!text.includes(search)) return false;
    }
    if (filter.role === 'ADMIN' && !u.roles.includes('ADMIN')) return false;
    if (filter.role && filter.role !== 'ADMIN' && workRoleOf(u.roles) !== filter.role) return false;
    if (filter.branchId && String(u.branchId) !== filter.branchId) return false;
    return true;
  });
}
