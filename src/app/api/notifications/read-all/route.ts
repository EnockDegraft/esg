import { apiUser } from '@/server/auth/current-user';
import { markAllRead } from '@/server/notifications';

/** Marks every message of the signed-in user as read, then returns to the inbox. */
export async function POST() {
  const auth = await apiUser();
  if (auth.response) return auth.response;
  await markAllRead(auth.user.id);
  return new Response(null, { status: 303, headers: { Location: '/inbox' } });
}
