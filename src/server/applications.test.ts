import { describe, expect, it } from 'vitest';
import type { Role } from './auth/roles';
import type { SessionUser } from './auth/session';
import { canView } from './applications';

const viewer = (roles: Role[], branchId: number | null, id = 50): SessionUser => ({
  id,
  username: `user${id}`,
  displayName: `User ${id}`,
  email: null,
  branchId,
  branchName: null,
  roles,
});

// An application started by RM 10 in branch 1.
const submitted = { rm_user_id: 10, status: 'SUBMITTED' as const, branch_id: 1 };
const referred = { ...submitted, status: 'REFERRED' as const };
const draft = { ...submitted, status: 'DRAFT' as const };

describe('canView: the RM', () => {
  it('always sees their own application, draft or not', () => {
    expect(canView(draft, viewer(['RM'], 1, 10))).toBe(true);
    expect(canView(submitted, viewer(['RM'], 1, 10))).toBe(true);
  });

  it('does not see another RM’s application, even in the same branch', () => {
    expect(canView(submitted, viewer(['RM'], 1, 11))).toBe(false);
  });
});

describe('canView: the ESG Unit and admins', () => {
  it.each([['ESG'], ['ADMIN']] as const)('%s sees submitted and referred applications from any branch', (role) => {
    expect(canView(submitted, viewer([role], 99))).toBe(true);
    expect(canView(referred, viewer([role], null))).toBe(true);
  });

  it.each([['ESG'], ['ADMIN']] as const)('%s does not see a draft', (role) => {
    expect(canView(draft, viewer([role], 1))).toBe(false);
  });
});

describe('canView: a supervisor', () => {
  it('sees submitted and referred applications from their own branch', () => {
    expect(canView(submitted, viewer(['SUPERVISOR'], 1))).toBe(true);
    expect(canView(referred, viewer(['SUPERVISOR'], 1))).toBe(true);
  });

  it('does not see applications from another branch', () => {
    expect(canView(submitted, viewer(['SUPERVISOR'], 2))).toBe(false);
  });

  it('does not see a draft from their own branch, because a draft is still the RM’s private work', () => {
    expect(canView(draft, viewer(['SUPERVISOR'], 1))).toBe(false);
  });

  it('sees nothing when they have no branch, even if the application has none either', () => {
    expect(canView(submitted, viewer(['SUPERVISOR'], null))).toBe(false);
    expect(canView({ ...submitted, branch_id: null }, viewer(['SUPERVISOR'], null))).toBe(false);
  });
});

describe('canView: other roles', () => {
  it('a manager does not see other people’s applications, in the same branch or not', () => {
    expect(canView(submitted, viewer(['MANAGEMENT'], 1))).toBe(false);
  });
});
