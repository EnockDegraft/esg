import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  ALLOWED_TYPES_TEXT,
  type AttachmentInfo,
  DOC_TYPE_CODES,
  MAX_FILE_BYTES,
  MAX_FILE_MB,
  MAX_FILES_PER_APPLICATION,
  cleanFileName,
  detectKind,
} from '@/applications/attachments';
import { ApplicationError, getApplication } from './applications';
import { audit } from './audit';
import type { SessionUser } from './auth/session';
import { env } from './env';
import { execute, query, transaction } from './db';

/** The file store root, resolved once. Files are named by a random id, never by the uploaded name. */
function storageRoot(): string {
  return path.resolve(process.cwd(), env().STORAGE_DIR);
}

/** Absolute path for a stored_path, refusing anything that would land outside the store. */
function absolutePath(storedPath: string): string {
  const root = storageRoot();
  const full = path.resolve(root, storedPath);
  if (!full.startsWith(root + path.sep)) throw new Error('Stored path is outside the file store');
  return full;
}

/** Removes every uploaded file for a cancelled draft after its database row has been deleted. */
export async function removeApplicationFiles(applicationId: number): Promise<void> {
  const root = storageRoot();
  const directory = path.resolve(root, String(applicationId));
  if (!directory.startsWith(root + path.sep)) throw new Error('Application file directory is outside the file store');
  await rm(directory, { recursive: true, force: true });
}

interface Row {
  id: number;
  doc_type: string;
  original_name: string;
  stored_path: string;
  mime_type: string;
  size_bytes: number;
  uploaded_at: Date;
  uploaded_by_name: string;
}

const toInfo = (r: Row): AttachmentInfo => ({
  id: r.id,
  docType: r.doc_type,
  name: r.original_name,
  sizeBytes: r.size_bytes,
  uploadedAt: new Date(r.uploaded_at).toISOString(),
  uploadedBy: r.uploaded_by_name,
});

/** Current (not deleted) attachments of an application the caller has already been allowed to see. */
export async function listAttachments(applicationId: number): Promise<AttachmentInfo[]> {
  const rows = await query<Row>(
    `SELECT t.id, t.doc_type, t.original_name, t.stored_path, t.mime_type, t.size_bytes, t.uploaded_at, u.display_name AS uploaded_by_name
       FROM attachments t JOIN users u ON u.id = t.uploaded_by
      WHERE t.application_id = ? AND t.deleted_at IS NULL
      ORDER BY t.uploaded_at, t.id`,
    [applicationId],
  );
  return rows.map(toInfo);
}

/** The RM's own draft, or a refusal. */
async function editableDraft(applicationId: number, user: SessionUser) {
  const app = await getApplication(applicationId, user);
  if (!app) throw new ApplicationError(404, 'Application not found.');
  if (!app.editable) throw new ApplicationError(409, 'This application can no longer be changed.');
  return app;
}

/**
 * Stores an uploaded document for the RM's own draft. The type is decided from the file's content,
 * not from what the browser says. The file is written under a random name first, then recorded.
 */
export async function addAttachment(
  applicationId: number,
  user: SessionUser,
  docType: string,
  file: File,
  ip: string | null,
): Promise<AttachmentInfo> {
  if (!DOC_TYPE_CODES.has(docType)) throw new ApplicationError(400, 'Unknown document type.');
  if (file.size === 0) throw new ApplicationError(400, 'The file is empty.');
  if (file.size > MAX_FILE_BYTES) throw new ApplicationError(400, `The file is larger than ${MAX_FILE_MB} MB.`);
  await editableDraft(applicationId, user);

  const [count] = await query<{ n: number }>(
    'SELECT COUNT(*) AS n FROM attachments WHERE application_id = ? AND deleted_at IS NULL',
    [applicationId],
  );
  if (Number(count?.n) >= MAX_FILES_PER_APPLICATION) {
    throw new ApplicationError(400, `An application can have at most ${MAX_FILES_PER_APPLICATION} documents.`);
  }

  const data = new Uint8Array(await file.arrayBuffer());
  const name = cleanFileName(file.name);
  const kind = detectKind(name, data.subarray(0, 16));
  if (!kind) throw new ApplicationError(400, `Only ${ALLOWED_TYPES_TEXT} files can be attached, and the file must really be that type.`);

  const storedPath = path.join(String(applicationId), `${randomUUID()}.${kind.ext}`);
  const full = absolutePath(storedPath);
  await mkdir(path.dirname(full), { recursive: true });
  const temp = `${full}.part`;
  await writeFile(temp, data, { flag: 'wx', mode: 0o600 });
  await rename(temp, full);

  try {
    return await transaction(async (conn) => {
      const sha256 = createHash('sha256').update(data).digest('hex');
      const result = await execute(
        `INSERT INTO attachments (application_id, doc_type, original_name, stored_path, mime_type, size_bytes, sha256, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [applicationId, docType, name, storedPath, kind.mime, data.byteLength, sha256, user.id],
        conn,
      );
      await audit(
        {
          action: 'attachment.add',
          userId: user.id,
          username: user.username,
          entityType: 'application',
          entityId: applicationId,
          after: { attachmentId: result.insertId, docType, name, sizeBytes: data.byteLength, sha256 },
          ip,
        },
        conn,
      );
      return {
        id: result.insertId,
        docType,
        name,
        sizeBytes: data.byteLength,
        uploadedAt: new Date().toISOString(),
        uploadedBy: user.displayName,
      };
    });
  } catch (e) {
    await rm(full, { force: true });
    throw e;
  }
}

/**
 * Removes a document from the RM's own draft. The row is marked deleted and the file kept,
 * so the audit trail can still show what was attached.
 */
export async function removeAttachment(applicationId: number, attachmentId: number, user: SessionUser, ip: string | null): Promise<void> {
  await editableDraft(applicationId, user);
  await transaction(async (conn) => {
    const [row] = await query<Pick<Row, 'doc_type' | 'original_name'>>(
      'SELECT doc_type, original_name FROM attachments WHERE id = ? AND application_id = ? AND deleted_at IS NULL FOR UPDATE',
      [attachmentId, applicationId],
      conn,
    );
    if (!row) throw new ApplicationError(404, 'Document not found.');
    await execute('UPDATE attachments SET deleted_at = UTC_TIMESTAMP(3) WHERE id = ?', [attachmentId], conn);
    await audit(
      {
        action: 'attachment.remove',
        userId: user.id,
        username: user.username,
        entityType: 'application',
        entityId: applicationId,
        before: { attachmentId, docType: row.doc_type, name: row.original_name },
        ip,
      },
      conn,
    );
  });
}

/** The file for download, when the viewer may see the application. */
export async function readAttachment(
  applicationId: number,
  attachmentId: number,
  viewer: SessionUser,
): Promise<{ name: string; mime: string; data: Buffer } | null> {
  if (!(await getApplication(applicationId, viewer))) return null;
  const [row] = await query<Row>(
    `SELECT t.id, t.doc_type, t.original_name, t.stored_path, t.mime_type, t.size_bytes, t.uploaded_at, '' AS uploaded_by_name
       FROM attachments t WHERE t.id = ? AND t.application_id = ? AND t.deleted_at IS NULL`,
    [attachmentId, applicationId],
  );
  if (!row) return null;
  const data = await readFile(absolutePath(row.stored_path));
  return { name: row.original_name, mime: row.mime_type, data };
}
