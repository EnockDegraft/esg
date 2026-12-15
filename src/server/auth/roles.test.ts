import { describe, expect, it } from 'vitest';
import { buildRoles, checkCredentials, needsSetup, normaliseUsername, workRoleOf } from './roles';

describe('normaliseUsername', () => {
  it.each([
    ['jmensah', 'jmensah'],
    ['  JMensah ', 'jmensah'],
    ['ADB\\jmensah', 'jmensah'],
    ['jmensah@adb.local', 'jmensah'],
    ['j.mensah-2', 'j.mensah-2'],
  ])('%j becomes %j', (input, expected) => {
    expect(normaliseUsername(input)).toBe(expected);
  });

  it.each([[''], ['   '], ['a*)(cn=x'], ['jo hn'], ['.dot'], ['x'.repeat(65)], ['ADB\\']])('rejects %j', (input) => {
    expect(normaliseUsername(input)).toBeNull();
  });
});

describe('checkCredentials', () => {
  it('accepts a normal username and password', () => {
    expect(checkCredentials('ADB\\JMensah', 'secret')).toEqual({ ok: true, username: 'jmensah' });
  });

  it('rejects an empty password, which AD would treat as an anonymous bind', () => {
    expect(checkCredentials('jmensah', '')).toEqual({ ok: false });
  });

  it.each([
    [undefined, 'secret'],
    ['jmensah', undefined],
    [42, 'secret'],
    ['jmensah', 'x'.repeat(513)],
    ['bad*name', 'secret'],
  ])('rejects username %j / password of the wrong shape', (u, p) => {
    expect(checkCredentials(u, p)).toEqual({ ok: false });
  });
});

describe('work role and admin', () => {
  it('finds the work role whether or not the person is also an admin', () => {
    expect(workRoleOf(['RM'])).toBe('RM');
    expect(workRoleOf(['ADMIN', 'ESG'])).toBe('ESG');
  });

  it('has no work role for an admin who has not picked one, or for nobody', () => {
    expect(workRoleOf(['ADMIN'])).toBeNull();
    expect(workRoleOf([])).toBeNull();
  });

  it('builds the roles list from a work role and an admin flag', () => {
    expect(buildRoles('RM', false)).toEqual(['RM']);
    expect(buildRoles('ESG', true)).toEqual(['ESG', 'ADMIN']);
    expect(buildRoles(null, true)).toEqual(['ADMIN']);
    expect(buildRoles(null, false)).toEqual([]);
  });
});

describe('needsSetup', () => {
  it('is true for a new user with no branch and no role', () => {
    expect(needsSetup({ department: null, roles: [] })).toBe(true);
  });

  it('is true when only one of the two is set', () => {
    expect(needsSetup({ department: 'Kumasi Branch', roles: [] })).toBe(true);
    expect(needsSetup({ department: null, roles: ['RM'] })).toBe(true);
  });

  it('is true for an admin added by another admin, who still has to pick a branch and role', () => {
    expect(needsSetup({ department: null, roles: ['ADMIN'] })).toBe(true);
  });

  it('is false once a branch and a work role are set', () => {
    expect(needsSetup({ department: 'Kumasi Branch', roles: ['RM'] })).toBe(false);
  });
});
