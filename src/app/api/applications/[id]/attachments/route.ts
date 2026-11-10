import { NextResponse } from 'next/server';
import { MAX_FILE_BYTES, MAX_FILE_MB } from '@/applications/attachments';
import { ApplicationError, getApplication } from '@/server/applications';
import { addAttachment, listAttachments } from '@/server/attachments';
import { apiUser } from '@/server/auth/current-user';
import { clientIp } from '@/server/request';

type Context = { params: Promise<{ id: string }> };

const parseId = (raw: string): number | null => (/^\d{1,18}$/.test(raw) ? Number(raw) : null);
const notFound = () => NextResponse.json({ error: 'Application not found.' }, { status: 404 });

export async function GET(_req: Request, { params }: Context) {
  const auth = await apiUser();
  if (auth.response) return auth.response;
  const id = parseId((await params).id);
  if (id === null || !(await getApplication(id, auth.user))) return notFound();
  return NextResponse.json({ attachments: await listAttachments(id) });
}

/** Upload: multipart form with `docType` and `file`. */
export async function POST(req: Request, { params }: Context) {
  const auth = await apiUser(['RM']);
  if (auth.response) return auth.response;
  const id = parseId((await params).id);
  if (id === null) return notFound();

  // Larger bodies are cut off by the middleware buffer (next.config.ts), so refuse them clearly first.
  if (Number(req.headers.get('content-length') ?? 0) > MAX_FILE_BYTES + 512 * 1024) {
    return NextResponse.json({ error: `The file is larger than ${MAX_FILE_MB} MB.` }, { status: 413 });
  }
  const form = await req.formData().catch(() => null);
  const docType = form?.get('docType');
  const file = form?.get('file');
  if (typeof docType !== 'string' || !(file instanceof File)) {
    return NextResponse.json({ error: 'Choose a file to upload.' }, { status: 400 });
  }

  try {
    const attachment = await addAttachment(id, auth.user, docType, file, clientIp(req.headers));
    return NextResponse.json({ attachment }, { status: 201 });
  } catch (e) {
    if (e instanceof ApplicationError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
