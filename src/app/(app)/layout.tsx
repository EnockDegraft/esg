import Link from 'next/link';
import { requireUser } from '@/server/auth/current-user';
import { ROLE_LABELS, hasRole } from '@/server/auth/roles';
import { unreadCount } from '@/server/notifications';

const NAV = [
  { href: '/applications', label: 'Applications' },
  { href: '/preview', label: 'Rules preview' },
];

/** Shell for every signed-in page. On phones the links move to their own row under the title bar. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const roles = `${user.roles.map((r) => ROLE_LABELS[r]).join(', ')}${user.branchName ? ` · ${user.branchName}` : ''}`;
  const unread = await unreadCount(user.id);
  const inbox = { href: '/inbox', label: unread > 0 ? `Inbox (${unread})` : 'Inbox' };
  const nav = hasRole(user.roles, ['ADMIN']) ? [...NAV, inbox, { href: '/users', label: 'Users' }] : [...NAV, inbox];

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="flex items-center gap-x-6 gap-y-2 px-6 py-2 sm:px-4">
          <Link href="/applications" className="shrink-0 py-2 font-bold text-green-800">
            ADB · ESRM
          </Link>
          <nav className="hidden gap-4 text-sm sm:flex">
            {nav.map((n) => (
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
          {nav.map((n) => (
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
