'use client';

import type { AnswerValue } from '@/applications/answers';
import { missingRegulatoryAttachments, type AttachmentInfo } from '@/applications/attachments';
import { currentEngine } from '@/rules-engine';
import { DocumentUpload } from './DocumentUpload';

const OPTIONS = currentEngine.questions.get('regulatory_documents')?.options ?? [];
const OTHER_NAME_KEY: Record<string, string> = { OTHER_1: 'reg_other_1_name', OTHER_2: 'reg_other_2_name', OTHER_3: 'reg_other_3_name', OTHER_4: 'reg_other_4_name' };

interface Props {
  applicationId: number;
  answers: Readonly<Record<string, AnswerValue>>;
  attachments: readonly AttachmentInfo[];
  errors: Readonly<Record<string, string>>;
  readOnly: boolean;
  setAnswer: (key: string, value: AnswerValue) => void;
  onAdded: (a: AttachmentInfo) => void;
  onRemoved: (id: number) => void;
}

/** Section 4 (rows 27-38): tick each applicable document and attach available copies. */
export function RegulatorySection({ applicationId, answers, attachments, errors, readOnly, setAnswer, onAdded, onRemoved }: Props) {
  const ticked = Array.isArray(answers.regulatory_documents) ? answers.regulatory_documents : [];
  const missingAttachments = new Set(missingRegulatoryAttachments(ticked, attachments).map((doc) => doc.code));

  const toggle = (code: string) => {
    const next = ticked.includes(code) ? ticked.filter((c) => c !== code) : [...ticked, code];
    // Keep the form's order so the stored list reads the same as the Excel.
    const ordered = OPTIONS.map((o) => o.code).filter((c) => next.includes(c));
    setAnswer('regulatory_documents', ordered.length ? ordered : null);
  };

  return (
    <section className="mt-2 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="font-semibold">4. Regulatory requirements and supporting documents</h2>
      <p className="mt-1 text-sm text-slate-600">
        Tick each applicable item and attach a copy for every selected item. Leave other items unticked. The ESG analyst will confirm applicability,
        validity, expiry dates and any gaps.
      </p>
      {errors['a:regulatory_documents'] && <p className="mt-2 text-xs text-red-700">{errors['a:regulatory_documents']}</p>}

      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {OPTIONS.map((o) => {
          const checked = ticked.includes(o.code);
          const files = attachments.filter((a) => a.docType === o.code);
          const nameKey = OTHER_NAME_KEY[o.code];
          const otherName = nameKey && typeof answers[nameKey] === 'string' ? (answers[nameKey] as string) : '';
          return (
            <li key={o.code} className={`rounded border p-3 ${checked ? 'border-green-700 bg-green-50/40' : 'border-slate-200'}`}>
              <label className="flex min-h-9 cursor-pointer items-start gap-2 py-1 text-sm">
                <input type="checkbox" className="mt-0.5" checked={checked} disabled={readOnly} onChange={() => toggle(o.code)} />
                <span className={checked ? 'font-medium' : ''}>{o.label}</span>
              </label>
              {nameKey && (checked || otherName) && (
                <div className="mt-2 pl-6">
                  <label htmlFor={`f-${nameKey}`} className="sr-only">
                    {o.label}: type permit / document
                  </label>
                  <input
                    id={`f-${nameKey}`}
                    type="text"
                    maxLength={2000}
                    placeholder="Type permit / document"
                    className={`w-full rounded border px-3 py-1.5 text-sm disabled:bg-slate-50 ${errors[`a:${nameKey}`] ? 'border-red-400 bg-red-50' : 'border-slate-300'}`}
                    value={otherName}
                    disabled={readOnly}
                    onChange={(e) => setAnswer(nameKey, e.target.value)}
                  />
                  {errors[`a:${nameKey}`] && <p className="mt-1 text-xs text-red-700">{errors[`a:${nameKey}`]}</p>}
                </div>
              )}
              {(checked || files.length > 0) && (
                <div className="pl-6">
                  {missingAttachments.has(o.code) && (
                    <p className="mb-1 text-xs text-red-700">Required: attach a copy before submitting.</p>
                  )}
                  <DocumentUpload
                    applicationId={applicationId}
                    docType={o.code}
                    label={o.label}
                    attachments={files}
                    readOnly={readOnly}
                    onAdded={onAdded}
                    onRemoved={onRemoved}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
