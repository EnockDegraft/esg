import Link from 'next/link';
import { requireUser } from '@/server/auth/current-user';

const ROLE_LABEL: Record<string, string> = {
  RM: 'Relationship Manager',
  SUPERVISOR: 'Supervisor',
  ESG: 'ESG Unit',
  MANAGEMENT: 'Management',
  ADMIN: 'Admin',
};

/** Shell for every signed-in page. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/applications" className="font-bold text-green-800">
            ADB · ESRM
          </Link>
          <nav className="flex gap-4 text-sm">
            <Link href="/applications" className="hover:underline">
              Applications
            </Link>
            <Link href="/preview" className="hover:underline">
              Rules preview
            </Link>
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="text-right leading-tight">
              <span className="block font-medium">{user.displayName}</span>
              <span className="block text-xs text-slate-500">
                {user.roles.map((r) => ROLE_LABEL[r] ?? r).join(', ')}
                {user.department ? ` · ${user.department}` : ''}
              </span>
            </span>
            <form action="/api/auth/logout" method="post">
              <button type="submit" className="rounded border border-slate-300 px-3 py-1.5 hover:bg-slate-100">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
