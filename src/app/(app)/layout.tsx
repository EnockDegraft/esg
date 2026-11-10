import Link from 'next/link';
import { requireUser } from '@/server/auth/current-user';

const ROLE_LABEL: Record<string, string> = {
  RM: 'Relationship Manager',
  SUPERVISOR: 'Supervisor',
  ESG: 'ESG Unit',
  MANAGEMENT: 'Management',
  ADMIN: 'Admin',
};

const NAV = [
  { href: '/applications', label: 'Applications' },
  { href: '/preview', label: 'Rules preview' },
];

/** Shell for every signed-in page. On phones the links move to their own row under the title bar. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const roles = `${user.roles.map((r) => ROLE_LABEL[r] ?? r).join(', ')}${user.department ? ` · ${user.department}` : ''}`;

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-x-6 gap-y-2 px-4 py-2">
          <Link href="/applications" className="shrink-0 py-2 font-bold text-green-800">
            ADB · ESRM
          </Link>
          <nav className="hidden gap-4 text-sm sm:flex">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="py-2 hover:underline">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-3 text-sm">
            <span className="min-w-0 text-right leading-tight">
              <span className="block truncate font-medium">{user.displayName}</span>
              <span className="block truncate text-xs text-slate-500">{roles}</span>
            </span>
            <form action="/api/auth/logout" method="post" className="shrink-0">
              <button type="submit" className="min-h-10 rounded border border-slate-300 px-3 hover:bg-slate-100">
                Sign out
              </button>
            </form>
          </div>
        </div>
        <nav className="flex border-t border-slate-100 px-2 text-sm sm:hidden">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="flex min-h-11 items-center px-3 hover:underline">
              {n.label}
            </Link>
          ))}
        </nav>
      </header>
      {children}
    </div>
  );
}
