import { NextResponse, after } from 'next/server';
import { ApplicationError } from '@/server/applications';
import { apiUser } from '@/server/auth/current-user';
import { reviewAsEsg } from '@/server/esg-review';
import { deliverDueEmails } from '@/server/mail';
import { clientIp } from '@/server/request';

type Context = { params: Promise<{ id: string }> };

/**
 * The ESG Unit acts on an application:
 *   { action: 'COMPLETE', approvedCategory, categoryChangeReason?, comment?, response?, nextStep? }
 *   { action: 'SEND_BACK', to: 'RM' | 'SUPERVISOR' | 'BOTH', comment }
 * What is required depends on the final category (see esgFieldRules). Emails are queued with the change and
 * sent after the response.
 */
export async function POST(req: Request, { params }: Context) {
  const auth = await apiUser(['ESG']);
  if (auth.response) return auth.response;
  const raw = (await params).id;
  if (!/^\d{1,18}$/.test(raw)) return NextResponse.json({ error: 'Application not found.' }, { status: 404 });

  try {
    await reviewAsEsg(Number(raw), auth.user, await req.json().catch(() => null), clientIp(req.headers));
    after(() => deliverDueEmails().catch((e) => console.error('email delivery failed:', e)));
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ApplicationError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
