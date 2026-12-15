import { NextResponse } from 'next/server';
import { audit } from '@/server/audit';
import { apiUser } from '@/server/auth/current-user';
import { normaliseUsername } from '@/server/auth/roles';
import { clientIp } from '@/server/request';
import { addAdmin } from '@/server/users';

/** Adds an admin by AD username. Admin can only be given this way, never chosen by the user. */
export async function POST(req: Request) {
  const auth = await apiUser(['ADMIN']);
  if (auth.response) return auth.response;

  const body = (await req.json().catch(() => null)) as { username?: unknown } | null;
  const username = typeof body?.username === 'string' ? normaliseUsername(body.username) : null;
  if (!username) {
    return NextResponse.json({ error: 'Enter an AD username, for example jmensah.' }, { status: 400 });
  }

  const id = await addAdmin(username);
  await audit({
    action: 'user.add_admin',
    userId: auth.user.id,
    username: auth.user.username,
    entityType: 'user',
    entityId: id,
    after: { username },
    ip: clientIp(req.headers),
  });
  return NextResponse.json({ ok: true, id });
}
