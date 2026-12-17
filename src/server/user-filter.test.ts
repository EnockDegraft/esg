import { describe, expect, it } from 'vitest';
import type { Role } from './auth/roles';
import { filterUsers } from './user-filter';

const user = (id: number, name: string, branchId: number | null, roles: Role[], email: string | null = null) => ({
  username: `user${id}`,
  displayName: name,
  email,
  branchId,
  roles,
});

const users = [
  user(1, 'Ama Mensah', 10, ['RM'], 'ama@agricbank.com'),
  user(2, 'Kofi Boateng', 20, ['SUPERVISOR']),
  user(3, 'Efua Owusu', 10, ['ESG', 'ADMIN']),
];
const none = { search: '', role: '', branchId: '' };

describe('filterUsers', () => {
  it('keeps everyone when no filter is filled in', () => {
    expect(filterUsers(users, none)).toHaveLength(3);
  });

  it('searches name, username and email, ignoring case', () => {
    expect(filterUsers(users, { ...none, search: 'KOFI' })).toHaveLength(1);
    expect(filterUsers(users, { ...none, search: 'user3' })).toHaveLength(1);
    expect(filterUsers(users, { ...none, search: 'agricbank' })).toHaveLength(1);
  });

  it('filters by work role', () => {
    expect(filterUsers(users, { ...none, role: 'ESG' }).map((u) => u.displayName)).toEqual(['Efua Owusu']);
  });

  it('filters by admin', () => {
    expect(filterUsers(users, { ...none, role: 'ADMIN' }).map((u) => u.displayName)).toEqual(['Efua Owusu']);
  });

  it('filters by branch', () => {
    expect(filterUsers(users, { ...none, branchId: '10' })).toHaveLength(2);
  });

  it('needs every filter to match', () => {
    expect(filterUsers(users, { search: 'efua', role: 'RM', branchId: '10' })).toHaveLength(0);
  });
});
