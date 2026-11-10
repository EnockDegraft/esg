import type { DirectoryUser } from './directory';

/**
 * Fixed test users for AUTH_MODE=dev (local development only; env() refuses dev mode in production).
 * Any non-empty password is accepted.
 */
export const DEV_USERS: DirectoryUser[] = [
  { username: 'rm.test', displayName: 'Test RM', email: 'rm.test@example.invalid', department: 'Accra Main Branch', roles: ['RM'] },
  { username: 'rm2.test', displayName: 'Second Test RM', email: 'rm2.test@example.invalid', department: 'Kumasi Branch', roles: ['RM'] },
  { username: 'supervisor.test', displayName: 'Test Supervisor', email: 'supervisor.test@example.invalid', department: 'Accra Main Branch', roles: ['SUPERVISOR'] },
  { username: 'esg.test', displayName: 'Test ESG Analyst', email: 'esg.test@example.invalid', department: 'ESG Unit', roles: ['ESG'] },
  { username: 'mgmt.test', displayName: 'Test Manager', email: 'mgmt.test@example.invalid', department: 'Credit Risk', roles: ['MANAGEMENT'] },
  { username: 'admin.test', displayName: 'Test Admin', email: 'admin.test@example.invalid', department: 'ESG Unit', roles: ['ADMIN', 'ESG'] },
];

export function authenticateDev(username: string): DirectoryUser | null {
  return DEV_USERS.find((u) => u.username === username) ?? null;
}
