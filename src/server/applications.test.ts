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

// An application started by RM 10 in branch 1. The RM picked supervisor 20.
const submittedAt = new Date('2026-12-01T10:00:00Z');
const withSupervisor = { rm_user_id: 10, supervisor_user_id: 20, status: 'WITH_SUPERVISOR' as const, branch_id: 1, submitted_at: submittedAt };
const withEsg = { ...withSupervisor, status: 'WITH_ESG' as const };
const completed = { ...withSupervisor, status: 'COMPLETED' as const };
const referred = { ...withSupervisor, supervisor_user_id: null, status: 'REFERRED' as const };
const draft = { ...withSupervisor, supervisor_user_id: null, status: 'DRAFT' as const, submitted_at: null };
// A draft the supervisor or ESG sent back: it was submitted before, so it has a submitted date.
const sentBack = { ...withSupervisor, status: 'DRAFT' as const };

describe('canView: the RM', () => {
  it('always sees their own application, draft or not', () => {
    expect(canView(draft, viewer(['RM'], 1, 10))).toBe(true);
    expect(canView(withSupervisor, viewer(['RM'], 1, 10))).toBe(true);
  });

  it('does not see another RM’s application, even in the same branch', () => {
    expect(canView(withSupervisor, viewer(['RM'], 1, 11))).toBe(false);
  });
});

describe('canView: admins', () => {
  it('see every application that is not a draft, from any branch', () => {
    expect(canView(withSupervisor, viewer(['ADMIN'], 99))).toBe(true);
    expect(canView(referred, viewer(['ADMIN'], null))).toBe(true);
    expect(canView(draft, viewer(['ADMIN'], 1))).toBe(false);
    expect(canView(sentBack, viewer(['ADMIN'], 1))).toBe(false);
  });
});

describe('canView: the ESG Unit', () => {
  it('sees an application once it has reached them, from any branch', () => {
    expect(canView(withEsg, viewer(['ESG'], 99))).toBe(true);
    expect(canView(completed, viewer(['ESG'], 99))).toBe(true);
    expect(canView(referred, viewer(['ESG'], null))).toBe(true);
  });

  it('does not see an application while it is still with the supervisor, or a draft', () => {
    expect(canView(withSupervisor, viewer(['ESG'], 1))).toBe(false);
    expect(canView(draft, viewer(['ESG'], 1))).toBe(false);
  });
});

describe('canView: a supervisor', () => {
  it('sees non-draft applications from their own branch, at any stage', () => {
    expect(canView(withSupervisor, viewer(['SUPERVISOR'], 1))).toBe(true);
    expect(canView(withEsg, viewer(['SUPERVISOR'], 1))).toBe(true);
    expect(canView(referred, viewer(['SUPERVISOR'], 1))).toBe(true);
  });

  it('sees the one the RM picked them for, even from another branch', () => {
    expect(canView(withSupervisor, viewer(['SUPERVISOR'], 2, 20))).toBe(true);
  });

  it('does not see applications from another branch that were not sent to them', () => {
    expect(canView(withSupervisor, viewer(['SUPERVISOR'], 2))).toBe(false);
  });

  it('does not see a draft from their own branch, because a draft is still the RM’s private work', () => {
    expect(canView(draft, viewer(['SUPERVISOR'], 1))).toBe(false);
  });

  it('still sees a draft that was sent back, read-only, because they already reviewed it', () => {
    expect(canView(sentBack, viewer(['SUPERVISOR'], 1))).toBe(true);
    expect(canView(sentBack, viewer(['SUPERVISOR'], 2))).toBe(false);
  });

  it('sees nothing when they have no branch and were not picked', () => {
    expect(canView(withSupervisor, viewer(['SUPERVISOR'], null))).toBe(false);
    expect(canView({ ...withSupervisor, branch_id: null }, viewer(['SUPERVISOR'], null))).toBe(false);
  });
});

describe('canView: other roles', () => {
  it('a manager does not see other people’s applications, in the same branch or not', () => {
    expect(canView(withSupervisor, viewer(['MANAGEMENT'], 1))).toBe(false);
  });
});
