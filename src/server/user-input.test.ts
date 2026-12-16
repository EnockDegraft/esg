import { describe, expect, it } from 'vitest';
import { parseAdminChanges, parseSetup } from './user-input';

const BRANCHES = ['ABEKA LAPAZ', 'KUMASI ADUM', 'CORPORATE BANKING'];

describe('parseSetup', () => {
  it('accepts a branch from the list and a role a user may pick for themselves', () => {
    expect(parseSetup({ department: 'KUMASI ADUM', workRole: 'RM' }, BRANCHES)).toEqual({ department: 'KUMASI ADUM', workRole: 'RM' });
    expect(parseSetup({ department: 'ABEKA LAPAZ', workRole: 'ESG' }, BRANCHES)).not.toBeNull();
    expect(parseSetup({ department: 'CORPORATE BANKING', workRole: 'MANAGEMENT' }, BRANCHES)).not.toBeNull();
  });

  it('refuses admin, which only another admin can grant', () => {
    expect(parseSetup({ department: 'KUMASI ADUM', workRole: 'ADMIN' }, BRANCHES)).toBeNull();
  });

  it('refuses supervisor, which is not one of the roles a user picks', () => {
    expect(parseSetup({ department: 'KUMASI ADUM', workRole: 'SUPERVISOR' }, BRANCHES)).toBeNull();
  });

  it('refuses a branch that is not in the list, and everything when the list is empty', () => {
    expect(parseSetup({ department: 'Somewhere else', workRole: 'RM' }, BRANCHES)).toBeNull();
    expect(parseSetup({ department: 'kumasi adum', workRole: 'RM' }, BRANCHES)).toBeNull();
    expect(parseSetup({ department: 'KUMASI ADUM', workRole: 'RM' }, [])).toBeNull();
  });

  it.each([[null], [undefined], [{}], [{ workRole: 'RM' }], [{ department: 'KUMASI ADUM' }], [{ department: 5, workRole: 'RM' }]])(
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
    expect(parseAdminChanges({ department: 'ABEKA LAPAZ' }, BRANCHES)).toEqual({ department: 'ABEKA LAPAZ' });
  });

  it('accepts several fields together', () => {
    expect(parseAdminChanges({ department: 'ABEKA LAPAZ', workRole: 'ESG' }, BRANCHES)).toEqual({
      department: 'ABEKA LAPAZ',
      workRole: 'ESG',
    });
  });

  it('refuses ADMIN as a work role, because admin is set with isAdmin', () => {
    expect(parseAdminChanges({ workRole: 'ADMIN' }, BRANCHES)).toBeNull();
  });

  it('refuses a branch that is not in the list', () => {
    expect(parseAdminChanges({ department: 'Nowhere' }, BRANCHES)).toBeNull();
  });

  it.each([[null], [undefined], [{}], [{ active: 'no' }], [{ isAdmin: 1 }], [{ active: false, workRole: 'BOSS' }]])('refuses %j', (body) => {
    expect(parseAdminChanges(body, BRANCHES)).toBeNull();
  });
});
