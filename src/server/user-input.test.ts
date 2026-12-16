import { describe, expect, it } from 'vitest';
import { parseAdminChanges, parseSetup } from './user-input';

const BRANCHES = [
  { id: 1, name: 'ABEKA LAPAZ' },
  { id: 2, name: 'KUMASI ADUM' },
  { id: 3, name: 'CORPORATE BANKING' },
];

describe('parseSetup', () => {
  it('accepts a branch from the list and a role a user may pick for themselves', () => {
    expect(parseSetup({ branchId: 2, workRole: 'RM' }, BRANCHES)).toEqual({ branchId: 2, workRole: 'RM' });
    expect(parseSetup({ branchId: 1, workRole: 'ESG' }, BRANCHES)).not.toBeNull();
    expect(parseSetup({ branchId: 3, workRole: 'MANAGEMENT' }, BRANCHES)).not.toBeNull();
  });

  it('refuses admin, which only another admin can grant', () => {
    expect(parseSetup({ branchId: 2, workRole: 'ADMIN' }, BRANCHES)).toBeNull();
  });

  it('refuses supervisor, which is not one of the roles a user picks', () => {
    expect(parseSetup({ branchId: 2, workRole: 'SUPERVISOR' }, BRANCHES)).toBeNull();
  });

  it('refuses a branch that is not in the list, and everything when the list is empty', () => {
    expect(parseSetup({ branchId: 99, workRole: 'RM' }, BRANCHES)).toBeNull();
    expect(parseSetup({ branchId: '2', workRole: 'RM' }, BRANCHES)).toBeNull();
    expect(parseSetup({ branchId: 2, workRole: 'RM' }, [])).toBeNull();
  });

  it.each([[null], [undefined], [{}], [{ workRole: 'RM' }], [{ branchId: 2 }], [{ branchId: 'KUMASI ADUM', workRole: 'RM' }]])(
    'refuses %j',
    (body) => {
      expect(parseSetup(body, BRANCHES)).toBeNull();
    },
  );
});

describe('parseAdminChanges', () => {
  it('accepts any valid field on its own', () => {
    expect(parseAdminChanges({ active: false }, BRANCHES)).toEqual({ active: false });
    expect(parseAdminChanges({ isAdmin: true }, BRANCHES)).toEqual({ isAdmin: true });
    expect(parseAdminChanges({ workRole: 'SUPERVISOR' }, BRANCHES)).toEqual({ workRole: 'SUPERVISOR' });
    expect(parseAdminChanges({ branchId: 1 }, BRANCHES)).toEqual({ branchId: 1 });
  });

  it('accepts several fields together', () => {
    expect(parseAdminChanges({ branchId: 1, workRole: 'ESG' }, BRANCHES)).toEqual({ branchId: 1, workRole: 'ESG' });
  });

  it('refuses ADMIN as a work role, because admin is set with isAdmin', () => {
    expect(parseAdminChanges({ workRole: 'ADMIN' }, BRANCHES)).toBeNull();
  });

  it('refuses a branch that is not in the list', () => {
    expect(parseAdminChanges({ branchId: 99 }, BRANCHES)).toBeNull();
  });

  it.each([[null], [undefined], [{}], [{ active: 'no' }], [{ isAdmin: 1 }], [{ active: false, workRole: 'BOSS' }]])('refuses %j', (body) => {
    expect(parseAdminChanges(body, BRANCHES)).toBeNull();
  });
});
