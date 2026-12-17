import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/server/auth/current-user';
import { hasRole } from '@/server/auth/roles';
import type { ApplicationStatus } from '@/server/applications';
import { query } from '@/server/db';
import { NewApplicationButton } from './NewApplicationButton';

export const metadata: Metadata = { title: 'Applications · ESRM' };

interface Row {
  id: number;
  reference_no: string;
  customer_name: string | null;
  status: ApplicationStatus;
  category: 'A' | 'B' | 'C' | null;
  updated_at: Date;
  rm_name: string;
}

const STATUS_LABEL: Record<ApplicationStatus, string> = {
  DRAFT: 'Draft',
  WITH_SUPERVISOR: 'With supervisor',
  WITH_ESG: 'With ESG Unit',
  COMPLETED: 'Completed',
  REFERRED: 'Referred to ESG Unit',
};
const BADGE = { A: 'border-rose-200 bg-rose-100 text-rose-900', B: 'border-amber-200 bg-amber-100 text-amber-900', C: 'border-green-200 bg-green-100 text-green-900' };

export default async function ApplicationsPage() {
  const user = await requireUser();
  const isAdmin = hasRole(user.roles, ['ADMIN']);
  const isEsg = hasRole(user.roles, ['ESG']);
  const isSupervisor = hasRole(user.roles, ['SUPERVISOR']) && user.branchId !== null;
  const seesOthers = isAdmin || isEsg || isSupervisor;

  // RMs see their own forms. Admins see every submitted form. The ESG Unit sees the ones that have reached it.
  // A supervisor sees the submitted ones from their own branch, and any the RM picked them for.
  // Keep this in step with canView().
  let scope = 'a.rm_user_id = ?';
  let params = [user.id];
  if (isAdmin) {
    scope = "a.status <> 'DRAFT' OR a.rm_user_id = ?";
  } else if (isEsg) {
    scope = "a.status IN ('WITH_ESG', 'COMPLETED', 'REFERRED') OR a.rm_user_id = ?";
  } else if (isSupervisor) {
    scope = "(a.status <> 'DRAFT' AND (a.branch_id = ? OR a.supervisor_user_id = ?)) OR a.rm_user_id = ?";
    params = [user.branchId!, user.id, user.id];
  }

  const rows = await query<Row>(
    `SELECT a.id, a.reference_no, a.customer_name, a.status, a.category, a.updated_at, u.display_name AS rm_name
       FROM applications a JOIN users u ON u.id = a.rm_user_id
      WHERE ${scope}
      ORDER BY a.updated_at DESC
      LIMIT 200`,
    params,
  );

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{seesOthers ? 'Applications' : 'My applications'}</h1>
        {hasRole(user.roles, ['RM']) && <NewApplicationButton />}
      </div>

      {rows.length === 0 ? (
        <p className="mt-8 rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
          No applications yet.
        </p>
      ) : (
        <>
          {/* Phones: one card per application. */}
          <ul className="mt-6 space-y-3 sm:hidden">
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={`/applications/${r.id}`} className="block rounded-lg border border-slate-200 bg-white p-4 shadow-sm active:bg-slate-50">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{r.customer_name ?? 'Unnamed customer'}</p>
                      <p className="font-mono text-xs text-slate-500">{r.reference_no}</p>
                    </div>
                    {r.category && <span className={`shrink-0 rounded border px-2 py-0.5 text-xs font-semibold ${BADGE[r.category]}`}>Category {r.category}</span>}
                  </div>
                  <p className="mt-2 text-sm text-slate-600">
                    {STATUS_LABEL[r.status]}
                    {seesOthers ? ` · ${r.rm_name}` : ''}
                  </p>
                  <p className="text-xs text-slate-500">Updated {new Date(r.updated_at).toLocaleString('en-GB')}</p>
                </Link>
              </li>
            ))}
          </ul>

          <div className="mt-6 hidden overflow-x-auto rounded-lg border border-slate-200 bg-white sm:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2">Reference</th>
                  <th className="px-4 py-2">Customer</th>
                  {seesOthers && <th className="px-4 py-2">RM</th>}
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2">Category</th>
                  <th className="px-4 py-2">Last updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="px-4 py-2 font-mono">
                      <Link href={`/applications/${r.id}`} className="text-green-800 hover:underline">
                        {r.reference_no}
                      </Link>
                    </td>
                    <td className="px-4 py-2">{r.customer_name ?? '—'}</td>
                    {seesOthers && <td className="px-4 py-2">{r.rm_name}</td>}
                    <td className="px-4 py-2">{STATUS_LABEL[r.status]}</td>
                    <td className="px-4 py-2">
                      {r.category ? <span className={`rounded border px-2 py-0.5 text-xs font-semibold ${BADGE[r.category]}`}>{r.category}</span> : '—'}
                    </td>
                    <td className="px-4 py-2">{new Date(r.updated_at).toLocaleString('en-GB')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}
