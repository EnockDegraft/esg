import { NextResponse } from 'next/server';
import { z } from 'zod';
import { answersPatchSchema, commentsPatchSchema } from '@/applications/answers';
import { draftPatchSchema } from '@/applications/fields';
import { ApplicationError, getApplication, saveDraft } from '@/server/applications';
import { apiUser } from '@/server/auth/current-user';
import { cancelDraft } from '@/server/cancel-application';
import { clientIp } from '@/server/request';

type Context = { params: Promise<{ id: string }> };

const parseId = (raw: string): number | null => (/^\d{1,18}$/.test(raw) ? Number(raw) : null);
const notFound = () => NextResponse.json({ error: 'Application not found.' }, { status: 404 });

const patchBody = z
  .object({
    rowVersion: z.number().int().positive(),
    fields: draftPatchSchema.optional(),
    answers: answersPatchSchema.optional(),
    comments: commentsPatchSchema.optional(),
  })
  .strict();

export async function GET(_req: Request, { params }: Context) {
  const auth = await apiUser();
  if (auth.response) return auth.response;
  const id = parseId((await params).id);
  const application = id === null ? null : await getApplication(id, auth.user);
  return application ? NextResponse.json({ application }) : notFound();
}

/**
 * Autosave: { rowVersion, fields?, answers?, comments? }. Returns the saved application with its new rowVersion.
 * fieldErrors keys are the field or question key; a comment error is keyed "comment:<question key>".
 */
export async function PATCH(req: Request, { params }: Context) {
  const auth = await apiUser(['RM']);
  if (auth.response) return auth.response;
  const id = parseId((await params).id);
  if (id === null) return notFound();

  const parsed = patchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const fieldErrors = Object.fromEntries(
      parsed.error.issues.map((i) => {
        const key = i.code === 'unrecognized_keys' ? i.keys.join(', ') : String(i.path[1] ?? i.path[0] ?? '');
        return [i.path[0] === 'comments' ? `comment:${key}` : key, i.message];
      }),
    );
    return NextResponse.json({ error: 'Some answers are not valid.', fieldErrors }, { status: 400 });
  }

  try {
    const { rowVersion, ...changes } = parsed.data;
    const application = await saveDraft(id, auth.user, rowVersion, changes, clientIp(req.headers));
    return NextResponse.json({ application });
  } catch (e) {
    if (e instanceof ApplicationError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}

/** Permanently cancels an owned draft and releases its reference number for reuse. */
export async function DELETE(req: Request, { params }: Context) {
  const auth = await apiUser(['RM']);
  if (auth.response) return auth.response;
  const id = parseId((await params).id);
  if (id === null) return notFound();

  try {
    await cancelDraft(id, auth.user, clientIp(req.headers));
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    if (e instanceof ApplicationError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
