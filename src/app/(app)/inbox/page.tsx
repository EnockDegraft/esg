import type { Metadata } from 'next';
import { requireUser } from '@/server/auth/current-user';
import { listNotifications } from '@/server/notifications';

export const metadata: Metadata = { title: 'Inbox · ESRM' };

/** Messages about applications waiting for you. Opening one marks it read and goes to the application. */
export default async function InboxPage() {
  const user = await requireUser();
  const messages = await listNotifications(user.id);
  const hasUnread = messages.some((m) => !m.read);

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Inbox</h1>
        {hasUnread && (
          <form action="/api/notifications/read-all" method="post">
            <button type="submit" className="min-h-9 rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100">
              Mark all as read
            </button>
          </form>
        )}
      </div>

      {messages.length === 0 ? (
        <p className="mt-8 rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">No messages yet.</p>
      ) : (
        <ul className="mt-6 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
          {messages.map((m) => (
            <li key={m.id}>
              {/* A plain link, so the whole page reloads and the unread count in the header updates. */}
              <a href={`/inbox/open/${m.id}`} className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50">
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${m.read ? 'bg-transparent' : 'bg-green-700'}`} aria-hidden />
                <span className="min-w-0">
                  <span className={`block text-sm ${m.read ? 'text-slate-600' : 'font-medium'}`}>
                    {m.read ? '' : <span className="sr-only">Unread: </span>}
                    {m.message}
                  </span>
                  <span className="block text-xs text-slate-500">{new Date(m.createdAt).toLocaleString('en-GB')}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
