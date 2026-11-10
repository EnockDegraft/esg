import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/server/auth/current-user';
import { hasRole } from '@/server/auth/roles';
import { query } from '@/server/db';
import { NewApplicationButton } from './NewApplicationButton';

export const metadata: Metadata = { title: 'Applications · ESRM' };

interface Row {
  id: number;
  reference_no: string;
  customer_name: string | null;
  status: 'DRAFT' | 'SUBMITTED' | 'REFERRED';
  category: 'A' | 'B' | 'C' | null;
  updated_at: Date;
  rm_name: string;
}

const STATUS_LABEL = { DRAFT: 'Draft', SUBMITTED: 'Submitted', REFERRED: 'Referred to ESG Unit' };

export default async function ApplicationsPage() {
  const user = await requireUser();
  const seesAll = hasRole(user.roles, ['ESG', 'ADMIN']);

  // RMs see their own forms. The ESG Unit sees every submitted or referred form.
  const rows = await query<Row>(
    `SELECT a.id, a.reference_no, a.customer_name, a.status, a.category, a.updated_at, u.display_name AS rm_name
       FROM applications a JOIN users u ON u.id = a.rm_user_id
      WHERE ${seesAll ? "a.status <> 'DRAFT' OR a.rm_user_id = ?" : 'a.rm_user_id = ?'}
      ORDER BY a.updated_at DESC
      LIMIT 200`,
    [user.id],
  );

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{seesAll ? 'Applications' : 'My applications'}</h1>
        {hasRole(user.roles, ['RM']) && <NewApplicationButton />}
      </div>

      {rows.length === 0 ? (
        <p className="mt-8 rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
          No applications yet.
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2">Reference</th>
                <th className="px-4 py-2">Customer</th>
                {seesAll && <th className="px-4 py-2">RM</th>}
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
                  {seesAll && <td className="px-4 py-2">{r.rm_name}</td>}
                  <td className="px-4 py-2">{STATUS_LABEL[r.status]}</td>
                  <td className="px-4 py-2">{r.category ?? '—'}</td>
                  <td className="px-4 py-2">{new Date(r.updated_at).toLocaleString('en-GB')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
