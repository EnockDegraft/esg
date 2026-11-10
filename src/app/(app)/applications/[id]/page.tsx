import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getApplication } from '@/server/applications';
import { requireUser } from '@/server/auth/current-user';
import { ApplicationForm } from './ApplicationForm';

export const metadata: Metadata = { title: 'Application · ESRM' };

type Props = { params: Promise<{ id: string }> };

/** Page 1 of the form: sections 1-2. Editable by the owning RM while it is a draft; read only otherwise. */
export default async function ApplicationPage({ params }: Props) {
  const user = await requireUser();
  const { id } = await params;
  const application = /^\d{1,18}$/.test(id) ? await getApplication(Number(id), user) : null;
  if (!application) notFound();

  return (
    <ApplicationForm
      id={application.id}
      referenceNo={application.referenceNo}
      rowVersion={application.rowVersion}
      editable={application.editable}
      initial={application.fields}
    />
  );
}
