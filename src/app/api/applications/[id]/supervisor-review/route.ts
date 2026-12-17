import { NextResponse, after } from 'next/server';
import { parseSupervisorRequest } from '@/applications/review';
import { ApplicationError } from '@/server/applications';
import { apiUser } from '@/server/auth/current-user';
import { deliverDueEmails } from '@/server/mail';
import { clientIp } from '@/server/request';
import { sendBackToRm, sendToEsg } from '@/server/supervisor-review';

type Context = { params: Promise<{ id: string }> };

/**
 * The supervisor the RM picked acts on an application: { action: 'SEND_TO_ESG', comment, signed: true }
 * or { action: 'SEND_BACK', comment }. Emails are queued with the change and sent after the response.
 */
export async function POST(req: Request, { params }: Context) {
  const auth = await apiUser(['SUPERVISOR']);
  if (auth.response) return auth.response;
  const raw = (await params).id;
  if (!/^\d{1,18}$/.test(raw)) return NextResponse.json({ error: 'Application not found.' }, { status: 404 });

  const parsed = parseSupervisorRequest(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const { action, comment } = parsed.value;
    const ip = clientIp(req.headers);
    if (action === 'SEND_TO_ESG') await sendToEsg(Number(raw), auth.user, comment, ip);
    else await sendBackToRm(Number(raw), auth.user, comment, ip);
    after(() => deliverDueEmails().catch((e) => console.error('email delivery failed:', e)));
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ApplicationError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
