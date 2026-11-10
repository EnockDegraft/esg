'use client';

import { useRef, useState } from 'react';
import { ACCEPT, ALLOWED_TYPES_TEXT, type AttachmentInfo, MAX_FILE_MB, formatSize, precheckFile } from '@/applications/attachments';

interface Props {
  applicationId: number;
  docType: string;
  /** Used in the button and for screen readers, e.g. "EPA Permit and applicable Schedule". */
  label: string;
  attachments: readonly AttachmentInfo[];
  readOnly: boolean;
  onAdded: (a: AttachmentInfo) => void;
  onRemoved: (id: number) => void;
}

/** Files attached for one document type: list, download, attach and remove. Uploads go straight to the server. */
export function DocumentUpload({ applicationId, docType, label, attachments, readOnly, onAdded, onRemoved }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError('');
    for (const file of Array.from(files)) {
      const problem = precheckFile(file);
      if (problem) {
        setError(`${file.name}: ${problem}`);
        continue;
      }
      setBusy(`Uploading ${file.name}…`);
      try {
        const body = new FormData();
        body.set('docType', docType);
        body.set('file', file);
        const res = await fetch(`/api/applications/${applicationId}/attachments`, { method: 'POST', body });
        const json = (await res.json().catch(() => ({}))) as { attachment?: AttachmentInfo; error?: string };
        if (!res.ok || !json.attachment) throw new Error(json.error ?? 'Upload failed.');
        onAdded(json.attachment);
      } catch (e) {
        setError(`${file.name}: ${e instanceof Error ? e.message : 'Upload failed.'}`);
      }
    }
    setBusy(null);
    if (input.current) input.current.value = '';
  };

  const remove = async (a: AttachmentInfo) => {
    if (!window.confirm(`Remove ${a.name}?`)) return;
    setError('');
    setBusy(`Removing ${a.name}…`);
    try {
      const res = await fetch(`/api/applications/${applicationId}/attachments/${a.id}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 404) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error ?? 'Could not remove the file.');
      }
      onRemoved(a.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove the file.');
    }
    setBusy(null);
  };

  return (
    <div className="mt-2 space-y-1">
      {attachments.length > 0 && (
        <ul className="space-y-1">
          {attachments.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-2 rounded bg-slate-50 px-2 py-1 text-sm">
              <a href={`/api/applications/${applicationId}/attachments/${a.id}`} className="break-all text-green-800 underline hover:text-green-700">
                {a.name}
              </a>
              <span className="text-xs text-slate-500">{formatSize(a.sizeBytes)}</span>
              {!readOnly && (
                <button type="button" onClick={() => void remove(a)} disabled={!!busy} className="ml-auto min-h-10 px-2 text-xs text-slate-600 underline hover:text-slate-900">
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={input}
            type="file"
            accept={ACCEPT}
            multiple
            className="sr-only"
            id={`file-${docType}`}
            aria-label={`Attach ${label}`}
            disabled={!!busy}
            onChange={(e) => void upload(e.target.files)}
          />
          <label
            htmlFor={`file-${docType}`}
            className={`inline-flex min-h-10 cursor-pointer items-center rounded border border-slate-300 bg-white px-3 text-sm hover:bg-slate-100 ${busy ? 'pointer-events-none opacity-50' : ''}`}
          >
            Attach file
          </label>
          <span className="text-xs text-slate-500">
            {busy ?? `${ALLOWED_TYPES_TEXT}, up to ${MAX_FILE_MB} MB`}
          </span>
        </div>
      )}
      {readOnly && attachments.length === 0 && <p className="text-xs text-slate-500">No file attached.</p>}
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
