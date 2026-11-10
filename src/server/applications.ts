import 'server-only';
import { FIELD_COLUMNS, type DraftField, type DraftFields, type DraftPatch, formatReference } from '@/applications/fields';
import { currentEngine } from '@/rules-engine';
import { audit } from './audit';
import type { SessionUser } from './auth/session';
import { hasRole } from './auth/roles';
import { execute, query, transaction } from './db';

export type ApplicationStatus = 'DRAFT' | 'SUBMITTED' | 'REFERRED';

export interface ApplicationView {
  id: number;
  referenceNo: string;
  status: ApplicationStatus;
  rmUserId: number;
  rmName: string;
  formVersion: number;
  rowVersion: number;
  updatedAt: Date;
  fields: DraftFields;
  /** True when the viewer may change it: the owning RM, while it is a draft. */
  editable: boolean;
}

/** A refusal the route handler turns into an HTTP status. */
export class ApplicationError extends Error {
  constructor(
    readonly status: 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

const FIELDS = Object.keys(FIELD_COLUMNS) as DraftField[];

// DATE and DECIMAL come back as strings so the browser sees exactly what is stored.
const SELECT_FIELDS = FIELDS.map((f) => {
  const col = FIELD_COLUMNS[f];
  if (f === 'dateOfRequest') return `DATE_FORMAT(a.${col}, '%Y-%m-%d') AS ${f}`;
  if (f === 'currentFacilityAmount' || f === 'existingExposure') return `CAST(a.${col} AS CHAR) AS ${f}`;
  return `a.${col} AS ${f}`;
}).join(', ');

type Row = Record<DraftField, unknown> & {
  id: number;
  reference_no: string;
  status: ApplicationStatus;
  rm_user_id: number;
  rm_name: string;
  form_version: number;
  row_version: number;
  updated_at: Date;
};

function toView(row: Row, viewer: SessionUser): ApplicationView {
  const fields = Object.fromEntries(FIELDS.map((f) => [f, row[f] ?? null])) as DraftFields;
  if (typeof row.sdgs === 'string') fields.sdgs = JSON.parse(row.sdgs) as DraftFields['sdgs'];
  if (row.customerSinceYear !== null) fields.customerSinceYear = Number(row.customerSinceYear);
  return {
    id: row.id,
    referenceNo: row.reference_no,
    status: row.status,
    rmUserId: row.rm_user_id,
    rmName: row.rm_name,
    formVersion: row.form_version,
    rowVersion: row.row_version,
    updatedAt: row.updated_at,
    fields,
    editable: row.status === 'DRAFT' && row.rm_user_id === viewer.id,
  };
}

/** Who may see an application: its RM always; the ESG Unit and admins once it is no longer a draft. */
function canView(row: Pick<Row, 'rm_user_id' | 'status'>, viewer: SessionUser): boolean {
  if (row.rm_user_id === viewer.id) return true;
  return row.status !== 'DRAFT' && hasRole(viewer.roles, ['ESG', 'ADMIN']);
}

/**
 * Starts a draft for an RM. The reference number comes from reference_counters, incremented with
 * LAST_INSERT_ID so two RMs starting at the same moment never get the same number.
 * Originating RM and business unit are prefilled from AD; the RM can change them.
 */
export async function createDraft(user: SessionUser, ip: string | null): Promise<{ id: number; referenceNo: string }> {
  const year = new Date().getUTCFullYear();
  return transaction(async (conn) => {
    await execute(
      `INSERT INTO reference_counters (year, current_value) VALUES (?, LAST_INSERT_ID(1))
       ON DUPLICATE KEY UPDATE current_value = LAST_INSERT_ID(current_value + 1)`,
      [year],
      conn,
    );
    const [seq] = await query<{ value: number }>('SELECT LAST_INSERT_ID() AS value', [], conn);
    const referenceNo = formatReference(year, Number(seq?.value));
    const today = new Date().toISOString().slice(0, 10);
    const result = await execute(
      `INSERT INTO applications (reference_no, status, rm_user_id, form_version, date_of_request, originating_rm, originating_business_unit)
       VALUES (?, 'DRAFT', ?, ?, ?, ?, ?)`,
      [referenceNo, user.id, currentEngine.form.version, today, user.displayName, user.department],
      conn,
    );
    await audit(
      { action: 'application.create', userId: user.id, username: user.username, entityType: 'application', entityId: result.insertId, after: { referenceNo }, ip },
      conn,
    );
    return { id: result.insertId, referenceNo };
  });
}

/** The application, or null when it does not exist or the viewer may not see it (both look the same). */
export async function getApplication(id: number, viewer: SessionUser): Promise<ApplicationView | null> {
  const [row] = await query<Row>(
    `SELECT a.id, a.reference_no, a.status, a.rm_user_id, u.display_name AS rm_name, a.form_version, a.row_version, a.updated_at, ${SELECT_FIELDS}
       FROM applications a JOIN users u ON u.id = a.rm_user_id
      WHERE a.id = ?`,
    [id],
  );
  return row && canView(row, viewer) ? toView(row, viewer) : null;
}

/**
 * Autosave for sections 1-2. Only the owning RM, only while DRAFT, and only when rowVersion matches
 * the stored one (optimistic locking): a second tab or a stale page gets 409 instead of overwriting.
 */
export async function saveDraft(id: number, user: SessionUser, rowVersion: number, patch: DraftPatch): Promise<ApplicationView> {
  const entries = Object.entries(patch).filter(([, v]) => v !== undefined) as [DraftField, unknown][];
  if (entries.length > 0) {
    const sets = entries.map(([f]) => `${FIELD_COLUMNS[f]} = ?`).join(', ');
    const values = entries.map(([f, v]) => (f === 'sdgs' && v !== null ? JSON.stringify(v) : (v as string | number | null)));
    const result = await execute(
      `UPDATE applications SET ${sets}, row_version = row_version + 1
        WHERE id = ? AND rm_user_id = ? AND status = 'DRAFT' AND row_version = ?`,
      [...values, id, user.id, rowVersion],
    );
    if (result.affectedRows === 0) {
      const current = await getApplication(id, user);
      if (!current) throw new ApplicationError(404, 'Application not found.');
      if (!current.editable) throw new ApplicationError(409, 'This application can no longer be changed.');
      throw new ApplicationError(409, 'This application was changed in another window. Reload to see the latest version.');
    }
  }
  const saved = await getApplication(id, user);
  if (!saved) throw new ApplicationError(404, 'Application not found.');
  return saved;
}
