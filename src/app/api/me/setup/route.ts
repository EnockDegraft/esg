import { NextResponse } from 'next/server';
import { audit } from '@/server/audit';
import { apiUser } from '@/server/auth/current-user';
import { needsSetup } from '@/server/auth/roles';
import { listBranches } from '@/server/branches';
import { clientIp } from '@/server/request';
import { parseSetup } from '@/server/user-input';
import { updateUser } from '@/server/users';

/** First sign-in: the user picks their branch or department and their role. After that only an admin can change them. */
export async function POST(req: Request) {
  const auth = await apiUser();
  if (auth.response) return auth.response;
  const { user } = auth;

  if (!needsSetup(user)) {
    return NextResponse.json({ error: 'Your account is already set up. Ask an admin to change it.' }, { status: 409 });
  }

  const choice = parseSetup(await req.json().catch(() => null), await listBranches());
  if (!choice) {
    return NextResponse.json({ error: 'Choose your branch or department and your role.' }, { status: 400 });
  }

  await updateUser(user.id, choice);
  await audit({
    action: 'user.setup',
    userId: user.id,
    username: user.username,
    entityType: 'user',
    entityId: user.id,
    after: choice,
    ip: clientIp(req.headers),
  });
  return NextResponse.json({ ok: true });
}
