import { describe, expect, it } from 'vitest';
import { type RoleGroups, checkCredentials, normaliseDn, normaliseUsername, rolesFromGroups } from './roles';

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

describe('rolesFromGroups', () => {
  const mapping: RoleGroups = {
    RM: ['CN=ESRM-RM,OU=Groups,DC=adb,DC=local'],
    SUPERVISOR: [],
    ESG: ['CN=ESRM-ESG-Unit,OU=Groups,DC=adb,DC=local', 'CN=ESG-Analysts,OU=Groups,DC=adb,DC=local'],
    MANAGEMENT: [],
    ADMIN: ['CN=ESRM-Admins,OU=Groups,DC=adb,DC=local'],
  };

  it('maps groups to roles, ignoring case and spaces in the DN', () => {
    expect(rolesFromGroups(['cn=esrm-rm, ou=groups, dc=adb, dc=local'], mapping)).toEqual(['RM']);
  });

  it('any of several groups grants the role, and roles come out in a fixed order', () => {
    expect(
      rolesFromGroups(['CN=ESRM-Admins,OU=Groups,DC=adb,DC=local', 'CN=ESG-Analysts,OU=Groups,DC=adb,DC=local'], mapping),
    ).toEqual(['ESG', 'ADMIN']);
  });

  it('gives no roles for unrelated groups', () => {
    expect(rolesFromGroups(['CN=Domain Users,CN=Users,DC=adb,DC=local'], mapping)).toEqual([]);
  });

  it('does not match a group whose name only starts the same way', () => {
    expect(rolesFromGroups(['CN=ESRM-RM-Old,OU=Groups,DC=adb,DC=local'], mapping)).toEqual([]);
  });

  it('normaliseDn trims and lower-cases', () => {
    expect(normaliseDn(' CN = A , DC = B ')).toBe('cn=a,dc=b');
  });
});
