import { NextResponse, after } from 'next/server';
import { z } from 'zod';
import { ApplicationError } from '@/server/applications';
import { apiUser } from '@/server/auth/current-user';
import { deliverDueEmails } from '@/server/mail';
import { clientIp } from '@/server/request';
import { submitApplication } from '@/server/submit';

type Context = { params: Promise<{ id: string }> };

const body = z.object({ rowVersion: z.number().int().positive(), attest: z.boolean().optional() }).strict();

/**
 * Submits the draft: { rowVersion, attest }. The server works out the result; nothing about it is read
 * from the request. The ESG Unit email is queued with the submission and sent after the response.
 */
export async function POST(req: Request, { params }: Context) {
  const auth = await apiUser(['RM']);
  if (auth.response) return auth.response;
  const raw = (await params).id;
  if (!/^\d{1,18}$/.test(raw)) return NextResponse.json({ error: 'Application not found.' }, { status: 404 });

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Send only the current rowVersion and the attestation.' }, { status: 400 });

  try {
    const application = await submitApplication(Number(raw), auth.user, parsed.data.rowVersion, parsed.data.attest === true, clientIp(req.headers));
    // Sending can take a while (PDF + SMTP); the outbox keeps it safe if it fails, and `npm run mail:send` retries.
    after(() => deliverDueEmails().catch((e) => console.error('email delivery failed:', e)));
    return NextResponse.json({ application });
  } catch (e) {
    if (e instanceof ApplicationError) return NextResponse.json({ error: e.message, missing: e.missing }, { status: e.status });
    throw e;
  }
}
