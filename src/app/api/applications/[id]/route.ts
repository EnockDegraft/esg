import { NextResponse } from 'next/server';
import { z } from 'zod';
import { draftPatchSchema } from '@/applications/fields';
import { ApplicationError, getApplication, saveDraft } from '@/server/applications';
import { apiUser } from '@/server/auth/current-user';

type Context = { params: Promise<{ id: string }> };

const parseId = (raw: string): number | null => (/^\d{1,18}$/.test(raw) ? Number(raw) : null);
const notFound = () => NextResponse.json({ error: 'Application not found.' }, { status: 404 });

const patchBody = z.object({ rowVersion: z.number().int().positive(), fields: draftPatchSchema }).strict();

export async function GET(_req: Request, { params }: Context) {
  const auth = await apiUser();
  if (auth.response) return auth.response;
  const id = parseId((await params).id);
  const application = id === null ? null : await getApplication(id, auth.user);
  return application ? NextResponse.json({ application }) : notFound();
}

/** Autosave for sections 1-2: { rowVersion, fields }. Returns the saved application with its new rowVersion. */
export async function PATCH(req: Request, { params }: Context) {
  const auth = await apiUser(['RM']);
  if (auth.response) return auth.response;
  const id = parseId((await params).id);
  if (id === null) return notFound();

  const parsed = patchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const fieldErrors = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path.at(-1) ?? ''), i.message]));
    return NextResponse.json({ error: 'Some answers are not valid.', fieldErrors }, { status: 400 });
  }

  try {
    const application = await saveDraft(id, auth.user, parsed.data.rowVersion, parsed.data.fields);
    return NextResponse.json({ application });
  } catch (e) {
    if (e instanceof ApplicationError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
