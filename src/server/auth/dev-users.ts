import type { DirectoryUser } from './directory';
import type { Role } from './roles';

/** A demo user comes with the branch and roles a real user would pick or be given. */
export interface DemoUser extends DirectoryUser {
  branchName: string;
  roles: Role[];
}

/**
 * Fixed demo users for AUTH_MODE=dev (local development only; env() refuses dev mode in production).
 * Any non-empty password is accepted. Real AD users can sign in at the same time.
 */
export const DEV_USERS: DemoUser[] = [
  { username: 'rm.test', displayName: 'Test RM', email: 'rm.test@example.invalid', branchName: 'ABEKA LAPAZ', roles: ['RM'] },
  { username: 'rm2.test', displayName: 'Second Test RM', email: 'rm2.test@example.invalid', branchName: 'KUMASI ADUM', roles: ['RM','SUPERVISOR'] },
  { username: 'supervisor.test', displayName: 'Test Supervisor', email: 'supervisor.test@example.invalid', branchName: 'ACHIMOTA', roles: ['SUPERVISOR'] },
  { username: 'supervisor2.test', displayName: 'Abeka Lapaz Supervisor', email: 'supervisor2.test@example.invalid', branchName: 'ABEKA LAPAZ', roles: ['SUPERVISOR'] },
  { username: 'supervisor3.test', displayName: 'Kumasi Adum Supervisor', email: 'supervisor3.test@example.invalid', branchName: 'KUMASI ADUM', roles: ['SUPERVISOR'] },
  { username: 'esg.test', displayName: 'Test ESG Analyst', email: 'esg.test@example.invalid', branchName: 'CORPORATE BANKING', roles: ['ESG'] },
  { username: 'mgmt.test', displayName: 'Test Manager', email: 'mgmt.test@example.invalid', branchName: 'ACCRA NEW TOWN', roles: ['MANAGEMENT'] },
  { username: 'admin.test', displayName: 'Test Admin', email: 'admin.test@example.invalid', branchName: 'CORPORATE BANKING', roles: ['ADMIN', 'ESG'] },
];

export function authenticateDev(username: string): DemoUser | null {
  return DEV_USERS.find((u) => u.username === username) ?? null;
}
