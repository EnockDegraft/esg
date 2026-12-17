import { getCurrentUser } from '@/server/auth/current-user';
import { openNotification } from '@/server/notifications';

type Context = { params: Promise<{ id: string }> };

const redirectTo = (path: string) => new Response(null, { status: 303, headers: { Location: path } });

/** Marks one of the signed-in user's messages as read, then goes to the application it is about. */
export async function GET(_req: Request, { params }: Context) {
  const user = await getCurrentUser();
  if (!user) return redirectTo('/login');
  const raw = (await params).id;
  if (!/^\d{1,18}$/.test(raw)) return redirectTo('/inbox');
  const applicationId = await openNotification(Number(raw), user.id);
  return redirectTo(applicationId === null ? '/inbox' : `/applications/${applicationId}`);
}
