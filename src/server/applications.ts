import 'server-only';
import type { PoolConnection } from 'mysql2/promise';
import { type AnswersPatch, type AnswerValue, type CommentsPatch, engineInput } from '@/applications/answers';
import { FIELD_COLUMNS, type DraftField, type DraftFields, type DraftPatch, formatReference, missingFields } from '@/applications/fields';
import { type Category, currentEngine, evaluate, type FiredRule } from '@/rules-engine';
import { audit } from './audit';
import type { SessionUser } from './auth/session';
import { hasRole } from './auth/roles';
import { execute, pool, query, transaction } from './db';

export type ApplicationStatus = 'DRAFT' | 'WITH_SUPERVISOR' | 'WITH_ESG' | 'COMPLETED' | 'REFERRED';

/** The statuses the ESG Unit can see. An application is not theirs until the supervisor has sent it on. */
const ESG_STATUSES: readonly ApplicationStatus[] = ['WITH_ESG', 'COMPLETED', 'REFERRED'];

export interface ApplicationView {
  id: number;
  referenceNo: string;
  status: ApplicationStatus;
  rmUserId: number;
  /** The supervisor the RM picked on submit. */
  supervisorUserId: number | null;
  /** The category the ESG Unit settled on. Null until they complete the application. */
  approvedCategory: Category | null;
  rmName: string;
  formVersion: number;
  rowVersion: number;
  updatedAt: Date;
  submittedAt: Date | null;
  fields: DraftFields;
  /** Sections 3-7, keyed by question key. Only answered questions appear. */
  answers: Record<string, AnswerValue>;
  /** Comment or evidence note next to a question, keyed by question key. */
  comments: Record<string, string>;
  /** True when the viewer may change it: the owning RM, while it is a draft. */
  editable: boolean;
  /** When the RM ticked the attestation on submit. */
  rmAttestedAt: Date | null;
  /** The result the server recorded on submit or referral. Null while a draft. */
  official: OfficialResult | null;
}

export interface OfficialResult {
  category: Category | null;
  blocked: boolean;
  ruleSetVersion: number;
  firedRules: FiredRule[];
  computedAt: Date;
}

/** A refusal the route handler turns into an HTTP status. */
export class ApplicationError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409 | 500,
    message: string,
    /** Required fields still blank, when that is the reason. */
    readonly missing: string[] = [],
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
  supervisor_user_id: number | null;
  branch_id: number | null;
  approved_category: Category | null;
  rm_name: string;
  form_version: number;
  row_version: number;
  updated_at: Date;
  submitted_at: Date | null;
  rm_attested_at: Date | null;
};

interface AnswerRow {
  question_key: string;
  value_json: unknown;
  comment: string | null;
}

async function loadAnswers(id: number, runner: PoolConnection | ReturnType<typeof pool> = pool()) {
  const rows = await query<AnswerRow>('SELECT question_key, value_json, comment FROM answers WHERE application_id = ?', [id], runner);
  const answers: Record<string, AnswerValue> = {};
  const comments: Record<string, string> = {};
  for (const r of rows) {
    // Keys no longer in the form definition are kept in the database but not shown.
    if (!currentEngine.questions.has(r.question_key)) continue;
    const value = typeof r.value_json === 'string' && r.value_json.startsWith('[') ? JSON.parse(r.value_json) : r.value_json;
    if (value !== null && value !== undefined) answers[r.question_key] = value as AnswerValue;
    if (r.comment) comments[r.question_key] = r.comment;
  }
  return { answers, comments };
}

interface ResultRow {
  category: Category | null;
  blocked: number;
  rule_set_version: number;
  fired_rules: unknown;
  computed_at: Date;
}

async function loadOfficial(id: number): Promise<OfficialResult | null> {
  const [r] = await query<ResultRow>(
    `SELECT category, blocked, rule_set_version, fired_rules, computed_at FROM category_results
      WHERE application_id = ? AND is_official = TRUE ORDER BY computed_at DESC, id DESC LIMIT 1`,
    [id],
  );
  if (!r) return null;
  const fired = typeof r.fired_rules === 'string' ? JSON.parse(r.fired_rules) : r.fired_rules;
  return { category: r.category, blocked: !!r.blocked, ruleSetVersion: r.rule_set_version, firedRules: fired as FiredRule[], computedAt: r.computed_at };
}

function toView(row: Row, viewer: SessionUser | null, extra: Pick<ApplicationView, 'answers' | 'comments' | 'official'>): ApplicationView {
  const fields = Object.fromEntries(FIELDS.map((f) => [f, row[f] ?? null])) as DraftFields;
  if (typeof row.sdgs === 'string') fields.sdgs = JSON.parse(row.sdgs) as DraftFields['sdgs'];
  if (row.customerSinceYear !== null) fields.customerSinceYear = Number(row.customerSinceYear);
  return {
    id: row.id,
    referenceNo: row.reference_no,
    status: row.status,
    rmUserId: row.rm_user_id,
    supervisorUserId: row.supervisor_user_id === null ? null : Number(row.supervisor_user_id),
    approvedCategory: row.approved_category,
    rmName: row.rm_name,
    formVersion: row.form_version,
    rowVersion: row.row_version,
    updatedAt: row.updated_at,
    submittedAt: row.submitted_at,
    fields,
    ...extra,
    editable: viewer !== null && row.status === 'DRAFT' && row.rm_user_id === viewer.id,
    rmAttestedAt: row.rm_attested_at,
  };
}

/**
 * Who may see an application: its RM always. Once it is no longer a draft, also admins, the ESG Unit
 * (only once it has reached them), and a supervisor of the branch it was started in or the one the RM picked.
 * A draft that was sent back (it has a submitted date) stays visible to that supervisor, read-only.
 * Keep this in step with applicationScope().
 */
export function canView(row: Pick<Row, 'rm_user_id' | 'supervisor_user_id' | 'status' | 'branch_id' | 'submitted_at'>, viewer: SessionUser): boolean {
  if (row.rm_user_id === viewer.id) return true;
  const isDraft = row.status === 'DRAFT';
  if (isDraft && row.submitted_at === null) return false;
  if (hasRole(viewer.roles, ['ADMIN'])) return !isDraft;
  if (hasRole(viewer.roles, ['ESG'])) return ESG_STATUSES.includes(row.status);
  if (!hasRole(viewer.roles, ['SUPERVISOR'])) return false;
  return row.supervisor_user_id === viewer.id || (viewer.branchId !== null && row.branch_id === viewer.branchId);
}

/**
 * Starts a draft for an RM. A released reference is reused first; otherwise reference_counters
 * increments with LAST_INSERT_ID so two RMs starting at the same moment never get the same number.
 * Originating RM and business unit are prefilled from the RM's account; the RM can change them.
 * The application's branch (used to show it to that branch's supervisors) is saved separately and cannot be changed.
 */
export async function createDraft(user: SessionUser, ip: string | null): Promise<{ id: number; referenceNo: string }> {
  const year = new Date().getUTCFullYear();
  return transaction(async (conn) => {
    const [reusable] = await query<{ sequence_no: number }>(
      'SELECT sequence_no FROM reusable_reference_numbers WHERE year = ? ORDER BY sequence_no LIMIT 1 FOR UPDATE',
      [year],
      conn,
    );
    let sequence: number;
    if (reusable) {
      sequence = Number(reusable.sequence_no);
      await execute('DELETE FROM reusable_reference_numbers WHERE year = ? AND sequence_no = ?', [year, sequence], conn);
    } else {
      await execute(
        `INSERT INTO reference_counters (year, current_value) VALUES (?, LAST_INSERT_ID(1))
         ON DUPLICATE KEY UPDATE current_value = LAST_INSERT_ID(current_value + 1)`,
        [year],
        conn,
      );
      const [seq] = await query<{ value: number }>('SELECT LAST_INSERT_ID() AS value', [], conn);
      sequence = Number(seq?.value);
    }
    const referenceNo = formatReference(year, sequence);
    const today = new Date().toISOString().slice(0, 10);
    const result = await execute(
      `INSERT INTO applications (reference_no, status, rm_user_id, branch_id, form_version, date_of_request, originating_rm, originating_business_unit)
       VALUES (?, 'DRAFT', ?, ?, ?, ?, ?, ?)`,
      [referenceNo, user.id, user.branchId, currentEngine.form.version, today, user.displayName, user.branchName],
      conn,
    );
    await audit(
      { action: 'application.create', userId: user.id, username: user.username, entityType: 'application', entityId: result.insertId, after: { referenceNo }, ip },
      conn,
    );
    return { id: result.insertId, referenceNo };
  });
}

async function load(id: number, viewer: SessionUser | null): Promise<ApplicationView | null> {
  const [row] = await query<Row>(
    `SELECT a.id, a.reference_no, a.status, a.rm_user_id, a.supervisor_user_id, a.branch_id, a.approved_category, u.display_name AS rm_name, a.form_version, a.row_version, a.updated_at,
            a.submitted_at, a.rm_attested_at, ${SELECT_FIELDS}
       FROM applications a JOIN users u ON u.id = a.rm_user_id
      WHERE a.id = ?`,
    [id],
  );
  if (!row || (viewer && !canView(row, viewer))) return null;
  const official = row.status === 'DRAFT' ? null : await loadOfficial(row.id);
  return toView(row, viewer, { ...(await loadAnswers(row.id)), official });
}

/** The application, or null when it does not exist or the viewer may not see it (both look the same). */
export function getApplication(id: number, viewer: SessionUser): Promise<ApplicationView | null> {
  return load(id, viewer);
}

/** For background jobs (email, PDF) that act for the system, not a user. Never editable. */
export function getApplicationForSystem(id: number): Promise<ApplicationView | null> {
  return load(id, null);
}

export interface DraftChanges {
  fields?: DraftPatch;
  answers?: AnswersPatch;
  comments?: CommentsPatch;
}

const defined = <T>(patch: Partial<Record<string, T>> | undefined) =>
  Object.entries(patch ?? {}).filter((e): e is [string, T] => e[1] !== undefined);

/**
 * Autosave for the whole draft: section 1-2 fields, answers to sections 3-7 and their comments, in one
 * transaction. Only the owning RM, only while DRAFT, and only when rowVersion matches the stored one
 * (optimistic locking): a second tab or a stale page gets 409 instead of overwriting.
 * Changing the exclusion-list answer is written to the audit log.
 */
export async function saveDraft(
  id: number,
  user: SessionUser,
  rowVersion: number,
  changes: DraftChanges,
  ip: string | null = null,
): Promise<ApplicationView> {
  const fields = defined(changes.fields) as [DraftField, unknown][];
  const answers = defined(changes.answers);
  const comments = defined(changes.comments);

  if (fields.length + answers.length + comments.length > 0) {
    await transaction(async (conn) => {
      const sets = fields.map(([f]) => `${FIELD_COLUMNS[f]} = ?, `).join('');
      const values = fields.map(([f, v]) => (f === 'sdgs' && v !== null ? JSON.stringify(v) : (v as string | number | null)));
      const result = await execute(
        `UPDATE applications SET ${sets}row_version = row_version + 1
          WHERE id = ? AND rm_user_id = ? AND status = 'DRAFT' AND row_version = ?`,
        [...values, id, user.id, rowVersion],
        conn,
      );
      if (result.affectedRows === 0) {
        const current = await getApplication(id, user);
        if (!current) throw new ApplicationError(404, 'Application not found.');
        if (!current.editable) throw new ApplicationError(409, 'This application can no longer be changed.');
        throw new ApplicationError(409, 'This application was changed in another window. Reload to see the latest version.');
      }

      const exclusionChanged = answers.some(([k]) => k === 'exclusion_list');
      const before = exclusionChanged ? (await loadAnswers(id, conn)).answers.exclusion_list ?? null : null;

      for (const [key, value] of answers) {
        await execute(
          `INSERT INTO answers (application_id, question_key, value_json) VALUES (?, ?, CAST(? AS JSON)) AS n
           ON DUPLICATE KEY UPDATE value_json = n.value_json`,
          [id, key, value === null ? null : JSON.stringify(value)],
          conn,
        );
      }
      for (const [key, comment] of comments) {
        await execute(
          `INSERT INTO answers (application_id, question_key, comment) VALUES (?, ?, ?) AS n
           ON DUPLICATE KEY UPDATE comment = n.comment`,
          [id, key, comment],
          conn,
        );
      }

      const after = answers.find(([k]) => k === 'exclusion_list')?.[1] ?? null;
      if (exclusionChanged && before !== after) {
        await audit(
          { action: 'application.exclusion_list', userId: user.id, username: user.username, entityType: 'application', entityId: id, before, after, ip },
          conn,
        );
      }
    });
  }

  const saved = await getApplication(id, user);
  if (!saved) throw new ApplicationError(404, 'Application not found.');
  return saved;
}
