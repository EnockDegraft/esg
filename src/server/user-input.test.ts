import { describe, expect, it } from 'vitest';
import { parseAdminChanges, parseSetup } from './user-input';

describe('parseSetup', () => {
  it('accepts a branch from the list and a role a user may pick for themselves', () => {
    expect(parseSetup({ department: 'Kumasi Branch', workRole: 'RM' })).toEqual({ department: 'Kumasi Branch', workRole: 'RM' });
    expect(parseSetup({ department: 'ESG Unit', workRole: 'ESG' })).not.toBeNull();
    expect(parseSetup({ department: 'Credit Risk', workRole: 'MANAGEMENT' })).not.toBeNull();
  });

  it('refuses admin, which only another admin can grant', () => {
    expect(parseSetup({ department: 'Kumasi Branch', workRole: 'ADMIN' })).toBeNull();
  });

  it('refuses supervisor, which is not one of the roles a user picks', () => {
    expect(parseSetup({ department: 'Kumasi Branch', workRole: 'SUPERVISOR' })).toBeNull();
  });

  it.each([
    [null],
    [undefined],
    [{}],
    [{ workRole: 'RM' }],
    [{ department: 'Kumasi Branch' }],
    [{ department: 'Somewhere else', workRole: 'RM' }],
  ])('refuses %j', (body) => {
    expect(parseSetup(body)).toBeNull();
  });
});

describe('parseAdminChanges', () => {
  it('accepts any valid field on its own', () => {
    expect(parseAdminChanges({ active: false })).toEqual({ active: false });
    expect(parseAdminChanges({ isAdmin: true })).toEqual({ isAdmin: true });
    expect(parseAdminChanges({ workRole: 'SUPERVISOR' })).toEqual({ workRole: 'SUPERVISOR' });
    expect(parseAdminChanges({ department: 'ESG Unit' })).toEqual({ department: 'ESG Unit' });
  });

  it('accepts several fields together', () => {
    expect(parseAdminChanges({ department: 'ESG Unit', workRole: 'ESG' })).toEqual({ department: 'ESG Unit', workRole: 'ESG' });
  });

  it('refuses ADMIN as a work role, because admin is set with isAdmin', () => {
    expect(parseAdminChanges({ workRole: 'ADMIN' })).toBeNull();
  });

  it.each([[null], [undefined], [{}], [{ active: 'no' }], [{ isAdmin: 1 }], [{ department: 'Nowhere' }], [{ active: false, workRole: 'BOSS' }]])(
    'refuses %j',
    (body) => {
      expect(parseAdminChanges(body)).toBeNull();
    },
  );
});
