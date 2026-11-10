import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApplicationError, submitApplication } from '@/server/applications';
import { apiUser } from '@/server/auth/current-user';
import { clientIp } from '@/server/request';

type Context = { params: Promise<{ id: string }> };

const body = z.object({ rowVersion: z.number().int().positive() }).strict();

/** Submits the draft: { rowVersion }. The server works out the result; nothing about it is read from the request. */
export async function POST(req: Request, { params }: Context) {
  const auth = await apiUser(['RM']);
  if (auth.response) return auth.response;
  const raw = (await params).id;
  if (!/^\d{1,18}$/.test(raw)) return NextResponse.json({ error: 'Application not found.' }, { status: 404 });

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Send only the current rowVersion.' }, { status: 400 });

  try {
    const application = await submitApplication(Number(raw), auth.user, parsed.data.rowVersion, clientIp(req.headers));
    return NextResponse.json({ application });
  } catch (e) {
    if (e instanceof ApplicationError) return NextResponse.json({ error: e.message, missing: e.missing }, { status: e.status });
    throw e;
  }
}
