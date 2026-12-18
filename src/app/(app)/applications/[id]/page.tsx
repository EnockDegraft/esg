import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getApplication } from "@/server/applications";
import { listAttachments } from "@/server/attachments";
import { requireUser } from "@/server/auth/current-user";
import { hasRole } from "@/server/auth/roles";
import { listReviews } from "@/server/reviews";
import { listSupervisors } from "@/server/users";
import { ApplicationForm } from "./ApplicationForm";
import { ReviewPanel } from "./ReviewPanel";
import { parsePage } from "./pages";

export const metadata: Metadata = { title: "Application · ESRM" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** The RM Screening Form, one page at a time (?page=). Editable by the owning RM while it is a draft; read only otherwise. */
export default async function ApplicationPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const { id } = await params;
  const application = /^\d{1,18}$/.test(id)
    ? await getApplication(Number(id), user)
    : null;
  if (!application) notFound();

  const isEsg = hasRole(user.roles, ['ESG']);
  const isPickedSupervisor =
    application.status === "WITH_SUPERVISOR" &&
    application.supervisorUserId === user.id &&
    hasRole(user.roles, ["SUPERVISOR"]);

  return (
    <>
      <ReviewPanel
        applicationId={application.id}
        status={application.status}
        reviews={await listReviews(application.id)}
        submittedAt={application.submittedAt}
        approvedCategory={application.approvedCategory}
        canEdit={application.editable}
        supervisorName={isPickedSupervisor ? user.displayName : null}
        esg={isEsg ? { recommended: application.official?.category ?? null, hasSupervisor: application.supervisorUserId !== null } : null}
      />
      <ApplicationForm
        id={application.id}
        referenceNo={application.referenceNo}
        rowVersion={application.rowVersion}
        editable={application.editable}
        initial={application.fields}
        initialAnswers={application.answers}
        initialComments={application.comments}
        initialAttachments={await listAttachments(application.id)}
        initialPage={parsePage((await searchParams).page)}
        status={application.status}
        supervisorUserId={application.supervisorUserId}
        supervisors={
          application.editable && user.branchId !== null
            ? await listSupervisors(user.branchId)
            : []
        }
        submittedAt={
          application.submittedAt ? application.submittedAt.toISOString() : null
        }
        rmAttestedAt={
          application.rmAttestedAt
            ? application.rmAttestedAt.toISOString()
            : null
        }
        official={
          application.official
            ? {
                ...application.official,
                computedAt: application.official.computedAt.toISOString(),
              }
            : null
        }
      />
    </>
  );
}
