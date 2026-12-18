import { describe, expect, it } from 'vitest';
import { applicationScope } from './application-scope';
import { type ApplicationStatus, canView } from './applications';
import type { Role } from './auth/roles';
import type { SessionUser } from './auth/session';

const user = (id: number, roles: Role[], branchId: number | null): SessionUser => ({
  id,
  username: `u${id}`,
  displayName: `User ${id}`,
  email: null,
  branchId,
  branchName: null,
  roles,
});

const RM_A = user(10, ['RM'], 1);
const RM_B = user(11, ['RM'], 2);
const SUPERVISOR_A = user(20, ['SUPERVISOR'], 1); // branch 1
const SUPERVISOR_A2 = user(23, ['SUPERVISOR'], 1); // another supervisor in branch 1
const SUPERVISOR_B = user(21, ['SUPERVISOR'], 2); // branch 2
const SUPERVISOR_NO_BRANCH = user(22, ['SUPERVISOR'], null);
const ESG = user(30, ['ESG'], 3);
const ADMIN = user(40, ['ADMIN', 'ESG'], 3);
const MANAGER = user(50, ['MANAGEMENT'], 1);
const EVERYONE = [RM_A, RM_B, SUPERVISOR_A, SUPERVISOR_A2, SUPERVISOR_B, SUPERVISOR_NO_BRANCH, ESG, ADMIN, MANAGER];

describe('applicationScope shape', () => {
  it('has one value for every placeholder', () => {
    for (const u of EVERYONE) {
      const { sql, params } = applicationScope(u);
      expect(sql.split('?').length - 1, `${u.roles}`).toBe(params.length);
    }
  });
});

// The scope is SQL and canView is code, and they must never disagree. This runs the SQL on SQLite
// (the clause only uses standard SQL) over every combination of status, RM, supervisor and branch.
const sqlite = await import('node:sqlite').catch(() => null);

describe.skipIf(!sqlite)('applicationScope and canView agree', () => {
  const STATUSES: ApplicationStatus[] = ['DRAFT', 'WITH_SUPERVISOR', 'WITH_ESG', 'COMPLETED', 'REFERRED'];
  type Row = { id: number; status: ApplicationStatus; rm_user_id: number; supervisor_user_id: number | null; branch_id: number | null; submitted_at: string | null };

  const rows: Row[] = [];
  for (const status of STATUSES)
    for (const rm of [10, 11])
      for (const supervisor of [null, 20, 21])
        for (const branch of [1, 2, null])
          for (const submitted of [null, '2026-12-01 10:00:00'])
            rows.push({ id: rows.length + 1, status, rm_user_id: rm, supervisor_user_id: supervisor, branch_id: branch, submitted_at: submitted });

  const db = new sqlite!.DatabaseSync(':memory:');
  db.exec('CREATE TABLE applications (id INTEGER, status TEXT, rm_user_id INTEGER, supervisor_user_id INTEGER, branch_id INTEGER, submitted_at TEXT)');
  const insert = db.prepare('INSERT INTO applications VALUES (?, ?, ?, ?, ?, ?)');
  for (const r of rows) insert.run(r.id, r.status, r.rm_user_id, r.supervisor_user_id, r.branch_id, r.submitted_at);

  it.each(EVERYONE.map((u) => [`${u.roles.join('+')} #${u.id} (branch ${u.branchId})`, u] as const))('%s', (_name, u) => {
    const { sql, params } = applicationScope(u);
    const listed = new Set((db.prepare(`SELECT a.id FROM applications a WHERE ${sql}`).all(...params) as { id: number }[]).map((r) => r.id));
    const viewable = new Set(rows.filter((r) => canView({ ...r, submitted_at: r.submitted_at ? new Date(r.submitted_at) : null }, u)).map((r) => r.id));
    expect([...listed].sort((a, b) => a - b)).toEqual([...viewable].sort((a, b) => a - b));
  });

  it('a supervisor sees what an RM of their branch submitted, and the one the RM picked them for', () => {
    const ids = (u: SessionUser) => {
      const { sql, params } = applicationScope(u);
      return (db.prepare(`SELECT a.id FROM applications a WHERE ${sql}`).all(...params) as { id: number }[]).map((r) => r.id);
    };
    // RM 10 (branch 1) submitted an application and picked supervisor 20.
    const submitted = rows.find((r) => r.status === 'WITH_SUPERVISOR' && r.rm_user_id === 10 && r.supervisor_user_id === 20 && r.branch_id === 1)!;
    expect(ids(SUPERVISOR_A)).toContain(submitted.id);
    expect(ids(SUPERVISOR_A2)).toContain(submitted.id); // same branch
    expect(ids(SUPERVISOR_B)).not.toContain(submitted.id); // another branch, not picked
    expect(ids(MANAGER)).not.toContain(submitted.id);
    expect(ids(ESG)).not.toContain(submitted.id); // not with ESG yet
  });
});
