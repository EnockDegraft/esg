import { NextResponse } from 'next/server';
import { audit } from '@/server/audit';
import { apiUser } from '@/server/auth/current-user';
import { listBranches } from '@/server/branches';
import { clientIp } from '@/server/request';
import { parseAdminChanges } from '@/server/user-input';
import { updateUser } from '@/server/users';

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/** An admin changes a user's branch, role or admin access, or disables or enables the account. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiUser(['ADMIN']);
  if (auth.response) return auth.response;

  const id = Number((await params).id);
  const changes = parseAdminChanges(await req.json().catch(() => null), await listBranches());
  if (!Number.isInteger(id) || !changes) return fail(400, 'That change is not valid.');

  // Without this an admin could lock themselves, and possibly everyone, out.
  if (id === auth.user.id && (changes.active === false || changes.isAdmin === false)) {
    return fail(400, 'You cannot disable your own account or remove your own admin access.');
  }

  const result = await updateUser(id, changes);
  if (!result) return fail(404, 'User not found.');

  await audit({
    action: 'user.update',
    userId: auth.user.id,
    username: auth.user.username,
    entityType: 'user',
    entityId: id,
    before: { department: result.before.department, roles: result.before.roles, active: result.before.active },
    after: { department: result.after.department, roles: result.after.roles, active: result.after.active },
    ip: clientIp(req.headers),
  });
  return NextResponse.json({ ok: true });
}
