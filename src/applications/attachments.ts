/**
 * Rules for documents attached to an application. Shared by the browser (to refuse a file before
 * uploading it) and the server (which checks again, including the file's actual content).
 * No framework or database imports.
 */
import { currentEngine } from '@/rules-engine';

const regulatory = currentEngine.questions.get('regulatory_documents')?.options ?? [];
if (regulatory.length === 0) throw new Error('Form definition has no regulatory document options');

/** What a document is attached for: one of the section 4 items, or the exclusion list screening form (row 25). */
export const DOC_TYPES: readonly { code: string; label: string }[] = [
  ...regulatory,
  { code: 'EXCLUSION_SCREENING', label: 'Exclusion list screening form' },
];
export const DOC_TYPE_CODES = new Set(DOC_TYPES.map((d) => d.code));

/** Selected regulatory documents that do not yet have an uploaded copy. */
export function missingRegulatoryAttachments(selected: readonly string[], attachments: readonly AttachmentInfo[]) {
  const uploaded = new Set(attachments.map((a) => a.docType));
  return DOC_TYPES.filter(
    (doc) => doc.code !== 'EXCLUSION_SCREENING' && selected.includes(doc.code) && !uploaded.has(doc.code),
  );
}

export const MAX_FILE_MB = 10;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
/** Per application, so a draft cannot fill the file store. */
export const MAX_FILES_PER_APPLICATION = 60;

export interface FileKind {
  ext: string;
  mime: string;
  label: string;
}

const KINDS: Record<string, FileKind> = {
  pdf: { ext: 'pdf', mime: 'application/pdf', label: 'PDF' },
  jpg: { ext: 'jpg', mime: 'image/jpeg', label: 'JPEG image' },
  jpeg: { ext: 'jpg', mime: 'image/jpeg', label: 'JPEG image' },
  png: { ext: 'png', mime: 'image/png', label: 'PNG image' },
  docx: { ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', label: 'Word document' },
  xlsx: { ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', label: 'Excel workbook' },
};

/** For the file picker's accept attribute. */
export const ACCEPT = '.pdf,.jpg,.jpeg,.png,.docx,.xlsx';
export const ALLOWED_TYPES_TEXT = 'PDF, JPEG, PNG, Word (.docx) or Excel (.xlsx)';

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}

/** The file kind from its name, or null when the extension is not allowed. */
export function kindFromName(name: string): FileKind | null {
  return KINDS[extensionOf(name)] ?? null;
}

const startsWith = (bytes: Uint8Array, sig: number[]) => sig.every((b, i) => bytes[i] === b);

/**
 * The file kind, only when the name's extension and the first bytes agree.
 * Stops a renamed executable or HTML page being stored as a "PDF".
 */
export function detectKind(name: string, head: Uint8Array): FileKind | null {
  const kind = kindFromName(name);
  if (!kind) return null;
  const ok =
    kind.ext === 'pdf'
      ? startsWith(head, [0x25, 0x50, 0x44, 0x46, 0x2d]) // %PDF-
      : kind.ext === 'jpg'
        ? startsWith(head, [0xff, 0xd8, 0xff])
        : kind.ext === 'png'
          ? startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
          : startsWith(head, [0x50, 0x4b, 0x03, 0x04]); // docx / xlsx are zip files
  return ok ? kind : null;
}

/** A display name safe to store and to send back in Content-Disposition. */
export function cleanFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const cleaned = base
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f"<>|:*?]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || /^\.+$/.test(cleaned)) return 'document';
  if (cleaned.length <= 200) return cleaned;
  const ext = extensionOf(cleaned);
  return `${cleaned.slice(0, 190)}${ext ? `.${ext}` : ''}`;
}

/** Why a file cannot be uploaded, checked in the browser before sending. Null when it looks fine. */
export function precheckFile(file: { name: string; size: number }): string | null {
  if (!kindFromName(file.name)) return `Only ${ALLOWED_TYPES_TEXT} files can be attached.`;
  if (file.size === 0) return 'The file is empty.';
  if (file.size > MAX_FILE_BYTES) return `The file is larger than ${MAX_FILE_MB} MB.`;
  return null;
}

/** Metadata the page shows for an attachment. */
export interface AttachmentInfo {
  id: number;
  docType: string;
  name: string;
  sizeBytes: number;
  uploadedAt: string;
  uploadedBy: string;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
