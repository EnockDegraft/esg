import { NextResponse } from 'next/server';
import { createDraft } from '@/server/applications';
import { apiUser } from '@/server/auth/current-user';
import { clientIp } from '@/server/request';

/** Starts a new draft for the signed-in RM. */
export async function POST(req: Request) {
  const auth = await apiUser(['RM']);
  if (auth.response) return auth.response;
  const created = await createDraft(auth.user, clientIp(req.headers));
  return NextResponse.json(created, { status: 201 });
}
