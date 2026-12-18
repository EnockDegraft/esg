import { signedLabel } from '@/applications/review';
import type { Category } from '@/applications/review';
import type { ApplicationStatus } from '@/server/applications';
import type { ReviewEntry } from '@/server/reviews';
import { EsgActions } from './EsgActions';
import { SupervisorActions } from './SupervisorActions';

const WHAT: Record<ReviewEntry['action'], (name: string) => string> = {
  SIGNED: signedLabel,
  SENT_BACK: (name) => `${name} - Sent back`,
  COMPLETED: (name) => `${name} - Completed`,
};
const SENT_BACK_TO = { RM: 'the RM', SUPERVISOR: 'the supervisor', BOTH: 'the RM and the supervisor' } as const;

interface Props {
  applicationId: number;
  status: ApplicationStatus;
  reviews: ReviewEntry[];
  /** When the RM last submitted it. Tells a send-back that is still waiting from one that was dealt with. */
  submittedAt: Date | null;
  /** The ESG-approved category, once the ESG Unit has completed the application. */
  approvedCategory: Category | null;
  /** True for the RM while it is their draft. */
  canEdit: boolean;
  /** Set when the viewer is the supervisor this application is waiting for. */
  supervisorName: string | null;
  /** Set when the viewer is in the ESG Unit and the application is with them (or completed). */
  esg: { recommended: Category | null; hasSupervisor: boolean } | null;
}

function Detail({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <p className="mt-1 whitespace-pre-wrap text-slate-700">
      <span className="font-medium text-slate-900">{label}: </span>
      {value}
    </p>
  );
}

/** Above the form: the approved category, why it came back, the reviewer's actions, and who said what. */
export function ReviewPanel({ applicationId, status, reviews, submittedAt, approvedCategory, canEdit, supervisorName, esg }: Props) {
  const last = reviews[reviews.length - 1];
  // A send-back is still waiting for whoever it went to: the RM's draft, or the supervisor after ESG sent it back.
  const waiting =
    last?.action === 'SENT_BACK' &&
    (status === 'DRAFT' || (status === 'WITH_SUPERVISOR' && last.stage === 'ESG' && submittedAt !== null && new Date(last.createdAt) > new Date(submittedAt)))
      ? last
      : null;
  const completed = status === 'COMPLETED' ? reviews.findLast((r) => r.action === 'COMPLETED') : undefined;
  if (!waiting && !supervisorName && !esg && !approvedCategory && reviews.length === 0) return null;

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 pt-6">
      {approvedCategory && (
        <section role="status" className="rounded-lg border border-green-300 bg-green-50 p-4">
          <p className="text-lg font-semibold">ESG-approved category: Category {approvedCategory}</p>
          {completed?.recommendedCategory && completed.recommendedCategory !== approvedCategory && (
            <p className="mt-1 text-sm text-slate-700">The form’s rules recommended Category {completed.recommendedCategory}. The ESG Unit changed it.</p>
          )}
          {completed && (
            <div className="mt-2 text-sm">
              <Detail label="Reason for the change" value={completed.categoryChangeReason} />
              <Detail label="ESG comment" value={completed.comment} />
              <Detail label="Response" value={completed.response} />
              <Detail label="Next step" value={completed.nextStep} />
            </div>
          )}
        </section>
      )}

      {waiting && (
        <section role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">
            Sent back by {waiting.userName}
            {waiting.stage === 'ESG' ? ' (ESG Unit)' : ''}.{canEdit ? ' Make the changes and submit it again.' : ''}
          </p>
          {waiting.comment && <p className="mt-1 whitespace-pre-wrap">{waiting.comment}</p>}
        </section>
      )}

      {supervisorName && <SupervisorActions id={applicationId} supervisorName={supervisorName} />}
      {esg && (status === 'WITH_ESG' || status === 'REFERRED' || status === 'COMPLETED') && (
        <EsgActions id={applicationId} status={status} recommended={esg.recommended} hasSupervisor={esg.hasSupervisor} />
      )}

      {reviews.length > 0 && (
        <section aria-labelledby="review-history" className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 id="review-history" className="text-lg font-semibold">
            Review history
          </h2>
          <ul className="mt-3 divide-y divide-slate-100">
            {reviews.map((r) => (
              <li key={r.id} className="py-3 text-sm">
                <p className="font-medium">
                  {WHAT[r.action](r.userName)}
                  {r.stage === 'ESG' ? ' (ESG Unit)' : ''} <span className="font-normal text-slate-500">· {new Date(r.createdAt).toLocaleString('en-GB')}</span>
                </p>
                {r.action === 'COMPLETED' && (
                  <p className="mt-1 text-slate-700">
                    Approved Category {r.approvedCategory}
                    {r.recommendedCategory && r.recommendedCategory !== r.approvedCategory ? ` (the form recommended Category ${r.recommendedCategory})` : ''}
                  </p>
                )}
                {r.action === 'SENT_BACK' && r.sentBackTo && <p className="mt-1 text-slate-700">Sent back to {SENT_BACK_TO[r.sentBackTo]}.</p>}
                <Detail label="Reason for the change" value={r.categoryChangeReason} />
                <Detail label="Comment" value={r.comment} />
                <Detail label="Response" value={r.response} />
                <Detail label="Next step" value={r.nextStep} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
