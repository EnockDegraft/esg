import { signedLabel } from '@/applications/review';
import type { ApplicationStatus } from '@/server/applications';
import type { ReviewEntry } from '@/server/reviews';
import { SupervisorActions } from './SupervisorActions';

const WHAT: Record<ReviewEntry['action'], (name: string) => string> = {
  SIGNED: signedLabel,
  SENT_BACK: (name) => `${name} - Sent back`,
  COMPLETED: (name) => `${name} - Completed`,
};

interface Props {
  applicationId: number;
  status: ApplicationStatus;
  reviews: ReviewEntry[];
  /** Set when the viewer is the supervisor this application is waiting for. */
  supervisorName: string | null;
}

/** Above the form: why it came back (for the RM), the supervisor's actions, and who said what. */
export function ReviewPanel({ applicationId, status, reviews, supervisorName }: Props) {
  const lastReview = reviews[reviews.length - 1];
  const cameBack = status === 'DRAFT' && lastReview?.action === 'SENT_BACK' ? lastReview : null;
  if (!cameBack && !supervisorName && reviews.length === 0) return null;

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 pt-6">
      {cameBack && (
        <section role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">Sent back to you by {cameBack.userName}. Make the changes and submit it again.</p>
          {cameBack.comment && <p className="mt-1 whitespace-pre-wrap">{cameBack.comment}</p>}
        </section>
      )}

      {supervisorName && <SupervisorActions id={applicationId} supervisorName={supervisorName} />}

      {reviews.length > 0 && (
        <section aria-labelledby="review-history" className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 id="review-history" className="text-lg font-semibold">
            Review history
          </h2>
          <ul className="mt-3 divide-y divide-slate-100">
            {reviews.map((r) => (
              <li key={r.id} className="py-3 text-sm">
                <p className="font-medium">
                  {WHAT[r.action](r.userName)} <span className="font-normal text-slate-500">· {new Date(r.createdAt).toLocaleString('en-GB')}</span>
                </p>
                {r.comment && <p className="mt-1 whitespace-pre-wrap text-slate-700">{r.comment}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
