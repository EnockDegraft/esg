import { NextResponse } from 'next/server';
import { ApplicationError } from '@/server/applications';
import { readAttachment, removeAttachment } from '@/server/attachments';
import { apiUser } from '@/server/auth/current-user';
import { clientIp } from '@/server/request';

type Context = { params: Promise<{ id: string; attachmentId: string }> };

const ids = async (params: Context['params']) => {
  const { id, attachmentId } = await params;
  return /^\d{1,18}$/.test(id) && /^\d{1,18}$/.test(attachmentId) ? { id: Number(id), attachmentId: Number(attachmentId) } : null;
};
const notFound = () => NextResponse.json({ error: 'Document not found.' }, { status: 404 });

/** Download. Anyone who may see the application may download its documents. */
export async function GET(_req: Request, { params }: Context) {
  const auth = await apiUser();
  if (auth.response) return auth.response;
  const p = await ids(params);
  const file = p ? await readAttachment(p.id, p.attachmentId, auth.user) : null;
  if (!file) return notFound();

  const ascii = file.name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return new NextResponse(new Uint8Array(file.data), {
    headers: {
      'Content-Type': file.mime,
      'Content-Length': String(file.data.byteLength),
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
}

export async function DELETE(req: Request, { params }: Context) {
  const auth = await apiUser(['RM']);
  if (auth.response) return auth.response;
  const p = await ids(params);
  if (!p) return notFound();
  try {
    await removeAttachment(p.id, p.attachmentId, auth.user, clientIp(req.headers));
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    if (e instanceof ApplicationError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
