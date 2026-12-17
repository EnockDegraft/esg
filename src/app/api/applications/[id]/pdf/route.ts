import { NextResponse } from 'next/server';
import { getApplication } from '@/server/applications';
import { listAttachments } from '@/server/attachments';
import { apiUser } from '@/server/auth/current-user';
import { renderApplicationPdf } from '@/server/pdf';
import { listReviews } from '@/server/reviews';

type Context = { params: Promise<{ id: string }> };

/** The application as a PDF, for anyone who may see it. A draft's PDF says it has not been submitted. */
export async function GET(_req: Request, { params }: Context) {
  const auth = await apiUser();
  if (auth.response) return auth.response;
  const raw = (await params).id;
  const app = /^\d{1,18}$/.test(raw) ? await getApplication(Number(raw), auth.user) : null;
  if (!app) return NextResponse.json({ error: 'Application not found.' }, { status: 404 });

  const pdf = await renderApplicationPdf(app, await listAttachments(app.id), await listReviews(app.id));
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Length': String(pdf.byteLength),
      'Content-Disposition': `inline; filename="${app.referenceNo}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
