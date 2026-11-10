'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type AnswerValue, answersPatchSchema, commentsPatchSchema, previewResult } from '@/applications/answers';
import {
  BORROWER_TYPE_OPTIONS,
  type DraftField,
  type DraftFields,
  FACILITY_TYPE_OPTIONS,
  FIELD_COLUMNS,
  MAX_SDGS,
  type Option,
  SDG_OPTIONS,
  SECTOR_OPTIONS,
  draftPatchSchema,
  missingFields,
  totalExposure,
} from '@/applications/fields';
import { ExclusionSection } from './ExclusionSection';
import { PAGES, type PageNo, pageSections } from './pages';

const AUTOSAVE_DELAY_MS = 800;

type SaveState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved'; at: Date }
  | { kind: 'error'; message: string }
  | { kind: 'conflict'; message: string };

/**
 * Dirty and error keys: "f:<field>" for sections 1-2, "a:<question>" for an answer,
 * "c:<question>" for the comment next to it.
 */
type Key = string;

export interface ApplicationFormProps {
  id: number;
  referenceNo: string;
  rowVersion: number;
  editable: boolean;
  initial: DraftFields;
  initialAnswers: Record<string, AnswerValue>;
  initialComments: Record<string, string>;
  initialPage: PageNo;
  status: 'DRAFT' | 'SUBMITTED' | 'REFERRED';
  /** ISO date-time, set once submitted or referred. */
  submittedAt: string | null;
}

interface Values {
  fields: DraftFields;
  answers: Record<string, AnswerValue>;
  comments: Record<string, string | null>;
}

/** The value behind a key, and the schema that checks it before it is sent. */
function read(values: Values, key: Key): { group: 'fields' | 'answers' | 'comments'; name: string; value: unknown; ok: boolean; error?: string } {
  const name = key.slice(2);
  const group = key.startsWith('f:') ? 'fields' : key.startsWith('a:') ? 'answers' : 'comments';
  const value = group === 'fields' ? values.fields[name as DraftField] : group === 'answers' ? (values.answers[name] ?? null) : (values.comments[name] ?? null);
  const schema = group === 'fields' ? draftPatchSchema : group === 'answers' ? answersPatchSchema : commentsPatchSchema;
  const parsed = schema.safeParse({ [name]: value });
  return { group, name, value, ok: parsed.success, error: parsed.success ? undefined : (parsed.error.issues[0]?.message ?? 'Not valid') };
}

/** Server error keys ("customerName", "exclusion_list", "comment:exclusion_list") to page keys. */
function toKey(serverKey: string): Key {
  if (serverKey.startsWith('comment:')) return `c:${serverKey.slice(8)}`;
  return Object.hasOwn(FIELD_COLUMNS, serverKey) ? `f:${serverKey}` : `a:${serverKey}`;
}

export function ApplicationForm(props: ApplicationFormProps) {
  const { id, referenceNo, editable } = props;
  const [values, setValues] = useState<Values>({ fields: props.initial, answers: props.initialAnswers, comments: props.initialComments });
  const [errors, setErrors] = useState<Record<Key, string>>({});
  const [save, setSave] = useState<SaveState>({ kind: 'idle' });
  const [page, setPage] = useState<PageNo>(props.initialPage);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Refs so the debounced save always sends the latest values without re-creating timers.
  const rowVersion = useRef(props.rowVersion);
  const dirty = useRef(new Set<Key>());
  const latest = useRef(values);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  latest.current = values;

  const flushRef = useRef<() => Promise<void>>(async () => {});

  const flush = useCallback(async () => {
    if (dirty.current.size === 0) return;
    if (inFlight.current) {
      // An edit arrived while a save was running: try again once it has finished.
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flushRef.current(), AUTOSAVE_DELAY_MS);
      return;
    }

    // Check locally first; invalid values stay dirty and are not sent until corrected.
    const body: Record<'fields' | 'answers' | 'comments', Record<string, unknown>> = { fields: {}, answers: {}, comments: {} };
    const sent = new Map<Key, unknown>();
    const localErrors: Record<Key, string> = {};
    for (const key of dirty.current) {
      const r = read(latest.current, key);
      if (r.ok) {
        body[r.group][r.name] = r.value;
        sent.set(key, r.value);
      } else localErrors[key] = r.error!;
    }
    setErrors((prev) => {
      const next = { ...prev };
      for (const key of dirty.current) delete next[key];
      return { ...next, ...localErrors };
    });
    if (sent.size === 0) return;

    inFlight.current = true;
    setSave({ kind: 'saving' });
    try {
      const res = await fetch(`/api/applications/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rowVersion: rowVersion.current, ...body }),
      });
      const resBody = (await res.json().catch(() => ({}))) as {
        application?: { rowVersion: number };
        error?: string;
        fieldErrors?: Record<string, string>;
      };
      if (res.ok && resBody.application) {
        rowVersion.current = resBody.application.rowVersion;
        // A value edited again while this request was in flight stays dirty.
        for (const [key, value] of sent) if (read(latest.current, key).value === value) dirty.current.delete(key);
        setSave({ kind: 'saved', at: new Date() });
      } else if (res.status === 409) {
        setSave({ kind: 'conflict', message: resBody.error ?? 'This application was changed elsewhere.' });
      } else if (res.status === 401) {
        setSave({ kind: 'error', message: 'Your session has ended. Sign in again; unsaved changes on this page will be lost.' });
      } else {
        if (resBody.fieldErrors) {
          const mapped = Object.fromEntries(Object.entries(resBody.fieldErrors).map(([k, m]) => [toKey(k), m]));
          setErrors((prev) => ({ ...prev, ...mapped }));
        }
        setSave({ kind: 'error', message: resBody.error ?? 'Could not save. Your changes are kept on this page; we will retry.' });
      }
    } catch {
      setSave({ kind: 'error', message: 'No connection. Your changes are kept on this page; we will retry.' });
    } finally {
      inFlight.current = false;
    }
  }, [id]);
  flushRef.current = flush;

  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), AUTOSAVE_DELAY_MS);
  }, [flush]);

  const readOnly = !editable || save.kind === 'conflict';

  const set = <K extends DraftField>(key: K, value: DraftFields[K]) => {
    if (readOnly) return;
    setValues((prev) => ({ ...prev, fields: { ...prev.fields, [key]: value } }));
    dirty.current.add(`f:${key}`);
    schedule();
  };

  const setAnswer = (key: string, value: AnswerValue) => {
    if (readOnly) return;
    setValues((prev) => ({ ...prev, answers: { ...prev.answers, [key]: value } }));
    dirty.current.add(`a:${key}`);
    schedule();
  };

  const setComment = (key: string, value: string) => {
    if (readOnly) return;
    setValues((prev) => ({ ...prev, comments: { ...prev.comments, [key]: value } }));
    dirty.current.add(`c:${key}`);
    schedule();
  };

  // Retry failed saves, and warn before leaving with unsaved changes.
  useEffect(() => {
    if (save.kind !== 'error') return;
    const retry = setTimeout(() => void flush(), 5000);
    return () => clearTimeout(retry);
  }, [save, flush]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current.size > 0) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const { fields } = values;
  const result = useMemo(() => previewResult(values.fields, values.answers), [values.fields, values.answers]);
  const visiblePages = PAGES.filter((p) => pageSections(p.no).some((s) => result.visibleSections.includes(s)));
  // A page that is now hidden (e.g. after answering Yes on the exclusion list) falls back to the nearest one before it.
  const current = visiblePages.filter((p) => p.no <= page && p.built).at(-1)?.no ?? 1;

  /** Saves anything pending, then submits. The server decides the outcome from the saved answers. */
  const submit = async () => {
    setSubmitting(true);
    setSubmitError('');
    try {
      if (timer.current) clearTimeout(timer.current);
      for (let i = 0; i < 20 && inFlight.current; i++) await new Promise((r) => setTimeout(r, 150));
      await flush();
      if (dirty.current.size > 0) throw new Error('Some changes could not be saved. Fix the highlighted fields, then submit again.');
      const res = await fetch(`/api/applications/${id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rowVersion: rowVersion.current }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? 'Could not submit. Try again.');
      window.location.reload();
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not submit. Try again.');
      setSubmitting(false);
    }
  };

  const go = (no: PageNo) => {
    setPage(no);
    const url = new URL(window.location.href);
    url.searchParams.set('page', String(no));
    window.history.replaceState(null, '', url);
    window.scrollTo({ top: 0 });
  };

  const missing = missingFields(fields);
  const total = totalExposure(
    draftPatchSchema.safeParse({ currentFacilityAmount: fields.currentFacilityAmount }).data?.currentFacilityAmount ?? null,
    draftPatchSchema.safeParse({ existingExposure: fields.existingExposure }).data?.existingExposure ?? null,
  );
  const fieldErrors = Object.fromEntries(
    Object.entries(errors)
      .filter(([k]) => k.startsWith('f:'))
      .map(([k, m]) => [k.slice(2), m]),
  ) as Partial<Record<DraftField, string>>;
  const field = { fields, errors: fieldErrors, set, readOnly };
  const pageInfo = PAGES.find((p) => p.no === current)!;
  const nextPage = visiblePages.find((p) => p.no > current);
  const prevPage = visiblePages.filter((p) => p.no < current).at(-1);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <p className="text-sm">
        <Link href="/applications" className="text-green-800 hover:underline">
          ← Applications
        </Link>
      </p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-sm text-slate-500">{referenceNo}</p>
          <h1 className="text-2xl font-bold">{fields.customerName ?? 'New application'}</h1>
        </div>
        <SaveIndicator state={save} editable={editable} />
      </div>

      <nav aria-label="Form pages" className="mt-4 flex flex-wrap gap-2">
        {visiblePages.map((p) => {
          const active = p.no === current;
          return (
            <button
              key={p.no}
              type="button"
              onClick={() => go(p.no)}
              disabled={!p.built}
              aria-current={active ? 'step' : undefined}
              title={p.built ? undefined : `Arrives in build step ${p.buildStep}`}
              className={`rounded-full border px-3 py-1 text-sm ${
                active
                  ? 'border-green-800 bg-green-800 text-white'
                  : p.built
                    ? 'border-slate-300 bg-white hover:bg-slate-100'
                    : 'border-dashed border-slate-300 text-slate-400'
              }`}
            >
              {p.no}. {p.short}
            </button>
          );
        })}
      </nav>

      {props.status !== 'DRAFT' && (
        <p className="mt-4 rounded border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
          {props.status === 'REFERRED' ? 'Referred to the ESG Unit' : 'Submitted'}
          {props.submittedAt ? ` on ${new Date(props.submittedAt).toLocaleString('en-GB')}` : ''}.
        </p>
      )}

      {save.kind === 'conflict' && (
        <div role="alert" className="mt-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {save.message}{' '}
          <button type="button" className="font-medium underline" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      )}

      <p className="mt-4 text-sm text-slate-600">
        Page {current} of {PAGES.length} · {pageInfo.title}
      </p>

      {current === 1 && (
        <>
          <section className="mt-2 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="font-semibold">1. Application / customer details</h2>
            <p className="mt-1 text-sm text-slate-600">
              Obtain the information from the customer. Provide details or evidence where requested.
            </p>
            <div className="mt-4 grid gap-x-6 gap-y-4 md:grid-cols-2">
              <div className="space-y-4">
                <DateField {...field} name="dateOfRequest" label="Date of Request" row="6" />
                <TextField {...field} name="customerName" label="Customer Name" row="7" required={missing.includes('customerName')} />
                <YearField {...field} name="customerSinceYear" label="Customer Since (Year)" row="8" />
                <TextField {...field} name="accountNumber" label="Account Number" row="9" />
                <TextField {...field} name="loanReference" label="Loan / Credit Reference" />
                <TextField {...field} name="natureOfBusiness" label="Nature of Business" row="10" />
                <SelectField {...field} name="sector" label="Sector" row="11" options={SECTOR_OPTIONS} required={missing.includes('sector')} />
                {fields.sector === 'OTHER' && (
                  <TextField {...field} name="sectorOther" label="If Other, State" row="12" required={missing.includes('sectorOther')} />
                )}
                <TextField {...field} name="businessLocation" label="Business Location & GPS Coordinates" row="13" />
                <TextField {...field} name="projectLocation" label="Project Location / GPS Coordinates if different" row="14" />
                <TextField {...field} name="hseOfficer" label="Health, Safety and Environment (HSE) Officer of Business, if applicable, and Contact" row="15" />
              </div>
              <div className="space-y-4">
                <SelectField {...field} name="facilityType" label="Facility Type" row="6" options={FACILITY_TYPE_OPTIONS} />
                <AmountField {...field} name="currentFacilityAmount" label="Current Facility Amount (GHS)" row="7" />
                <AmountField {...field} name="existingExposure" label="Existing Exposure (GHS)" row="8" />
                <div>
                  <Label label="Total Exposure (GHS)" row="9" />
                  <p className="mt-1 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums">
                    {total ? Number(total).toLocaleString('en-GB', { minimumFractionDigits: 2 }) : '—'}
                  </p>
                </div>
                <TextField {...field} name="tenor" label="Tenor" row="10" />
                <TextField {...field} name="purposeOfFacility" label="Purpose of Facility" row="11" />
                <SdgField {...field} />
                <TextField {...field} name="originatingRm" label="Originating RM" row="13" readOnly />
                <TextField {...field} name="originatingBusinessUnit" label="Originating Business Unit" row="14" />
                <SelectField {...field} name="borrowerType" label="Existing / New Borrower" row="15" options={BORROWER_TYPE_OPTIONS} />
              </div>
            </div>
          </section>

          <section className="mt-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="font-semibold">2. Brief project / transaction description</h2>
            <TextAreaField
              {...field}
              name="projectDescription"
              label="Provide sufficient information on the specific business activity being financed, including the nature and scale of operations, project activities, transactional cycle from sourcing raw materials to production to cashflows."
              row="17"
            />
          </section>
        </>
      )}

      {current === 2 && (
        <ExclusionSection
          value={values.answers.exclusion_list ?? null}
          comment={values.comments.exclusion_list ?? ''}
          error={errors['a:exclusion_list']}
          commentError={errors['c:exclusion_list']}
          readOnly={readOnly}
          onChange={(v) => setAnswer('exclusion_list', v)}
          onCommentChange={(v) => setComment('exclusion_list', v)}
        />
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          {prevPage && (
            <button type="button" onClick={() => go(prevPage.no)} className="rounded border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100">
              ← Back
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {current === 1 && missing.length > 0 && editable && (
            <p className="text-sm text-slate-600">Still needed: {missing.map((f) => LABELS[f]).join(', ')}</p>
          )}
          {result.blocked && current === 2 ? (
            editable &&
            (missing.length > 0 ? (
              <div className="text-right text-sm text-slate-700">
                <p>Still needed: {missing.map((f) => LABELS[f]).join(', ')}</p>
                <button type="button" onClick={() => go(1)} className="mt-1 text-green-800 underline hover:text-green-700">
                  Go to customer details
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-end gap-1">
                <button
                  type="button"
                  onClick={() => void submit()}
                  disabled={submitting || readOnly}
                  className="rounded bg-green-800 px-6 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
                >
                  {submitting ? 'Submitting…' : 'Submit'}
                </button>
                {submitError && (
                  <p role="alert" className="text-sm text-red-700">
                    {submitError}
                  </p>
                )}
              </div>
            ))
          ) : (
            nextPage && (
              <button
                type="button"
                onClick={() => go(nextPage.no)}
                disabled={!nextPage.built}
                title={nextPage.built ? undefined : `Arrives in build step ${nextPage.buildStep}`}
                className="rounded bg-green-800 px-6 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
              >
                Next: {nextPage.short}
              </button>
            )
          )}
        </div>
      </div>
    </main>
  );
}

const LABELS: Record<DraftField, string> = {
  dateOfRequest: 'Date of Request',
  customerName: 'Customer Name',
  loanReference: 'Loan / Credit Reference',
  accountNumber: 'Account Number',
  customerSinceYear: 'Customer Since',
  natureOfBusiness: 'Nature of Business',
  sector: 'Sector',
  sectorOther: 'If Other, State',
  businessLocation: 'Business Location',
  projectLocation: 'Project Location',
  hseOfficer: 'HSE Officer',
  facilityType: 'Facility Type',
  currentFacilityAmount: 'Current Facility Amount',
  existingExposure: 'Existing Exposure',
  tenor: 'Tenor',
  purposeOfFacility: 'Purpose of Facility',
  sdgs: 'SDGs Supported',
  originatingRm: 'Originating RM',
  originatingBusinessUnit: 'Originating Business Unit',
  borrowerType: 'Existing / New Borrower',
  projectDescription: 'Project description',
};

function SaveIndicator({ state, editable }: { state: SaveState; editable: boolean }) {
  if (!editable) return <p className="rounded bg-slate-100 px-3 py-1 text-sm text-slate-600">Read only</p>;
  const text =
    state.kind === 'saving'
      ? 'Saving…'
      : state.kind === 'saved'
        ? `Saved ${state.at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
        : state.kind === 'error'
          ? state.message
          : state.kind === 'conflict'
            ? 'Not saved'
            : 'Changes save automatically';
  const tone = state.kind === 'error' || state.kind === 'conflict' ? 'text-red-700' : 'text-slate-500';
  return (
    <p className={`text-sm ${tone}`} role="status" aria-live="polite">
      {text}
    </p>
  );
}

// ---- Field components -------------------------------------------------------------------------

type FieldProps<K extends DraftField> = {
  fields: DraftFields;
  errors: Partial<Record<DraftField, string>>;
  set: <F extends DraftField>(key: F, value: DraftFields[F]) => void;
  readOnly: boolean;
  name: K;
  label: string;
  row?: string;
  required?: boolean;
};

const inputClass = (error?: string, required?: boolean) =>
  `mt-1 w-full rounded border px-3 py-2 text-sm disabled:bg-slate-50 disabled:text-slate-700 ${
    error ? 'border-red-400 bg-red-50' : required ? 'border-amber-400 bg-amber-50' : 'border-slate-300 bg-white'
  }`;

function Label({ label, row, htmlFor }: { label: string; row?: string; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="block text-sm font-medium">
      {label}
      {row && <span className="ml-2 font-mono text-xs font-normal text-slate-400">row {row}</span>}
    </label>
  );
}

function ErrorText({ error }: { error?: string }) {
  return error ? <p className="mt-1 text-xs text-red-700">{error}</p> : null;
}

const asString = (v: unknown) => (typeof v === 'string' ? v : '');

function TextField({ fields, errors, set, readOnly, name, label, row, required }: FieldProps<DraftField>) {
  const id = `f-${name}`;
  return (
    <div>
      <Label label={label} row={row} htmlFor={id} />
      <input
        id={id}
        type="text"
        className={inputClass(errors[name], required)}
        value={asString(fields[name])}
        disabled={readOnly}
        aria-invalid={!!errors[name]}
        onChange={(e) => set(name, e.target.value as never)}
      />
      <ErrorText error={errors[name]} />
    </div>
  );
}

function TextAreaField({ fields, errors, set, readOnly, name, label, row }: FieldProps<DraftField>) {
  const id = `f-${name}`;
  return (
    <div className="mt-3">
      <Label label={label} row={row} htmlFor={id} />
      <textarea
        id={id}
        rows={8}
        className={inputClass(errors[name])}
        value={asString(fields[name])}
        disabled={readOnly}
        aria-invalid={!!errors[name]}
        onChange={(e) => set(name, e.target.value as never)}
      />
      <ErrorText error={errors[name]} />
    </div>
  );
}

function DateField({ fields, errors, set, readOnly, name, label, row }: FieldProps<DraftField>) {
  const id = `f-${name}`;
  return (
    <div>
      <Label label={label} row={row} htmlFor={id} />
      <input
        id={id}
        type="date"
        min="1900-01-01"
        max="2100-12-31"
        className={inputClass(errors[name])}
        value={asString(fields[name])}
        disabled={readOnly}
        onChange={(e) => set(name, (e.target.value || null) as never)}
      />
      <ErrorText error={errors[name]} />
    </div>
  );
}

function YearField({ fields, errors, set, readOnly, name, label, row }: FieldProps<DraftField>) {
  const id = `f-${name}`;
  const value = fields[name];
  return (
    <div>
      <Label label={label} row={row} htmlFor={id} />
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={1900}
        max={new Date().getFullYear()}
        className={inputClass(errors[name])}
        value={typeof value === 'number' ? value : ''}
        disabled={readOnly}
        onChange={(e) => set(name, (e.target.value === '' ? null : Number(e.target.value)) as never)}
      />
      <ErrorText error={errors[name]} />
    </div>
  );
}

function AmountField({ fields, errors, set, readOnly, name, label, row }: FieldProps<DraftField>) {
  const id = `f-${name}`;
  return (
    <div>
      <Label label={label} row={row} htmlFor={id} />
      <input
        id={id}
        type="text"
        inputMode="decimal"
        placeholder="0.00"
        className={`${inputClass(errors[name])} tabular-nums`}
        value={asString(fields[name])}
        disabled={readOnly}
        aria-invalid={!!errors[name]}
        onChange={(e) => set(name, e.target.value as never)}
      />
      <ErrorText error={errors[name]} />
    </div>
  );
}

function SelectField({ fields, errors, set, readOnly, name, label, row, options, required }: FieldProps<DraftField> & { options: readonly Option[] }) {
  const id = `f-${name}`;
  return (
    <div>
      <Label label={label} row={row} htmlFor={id} />
      <select
        id={id}
        className={inputClass(errors[name], required)}
        value={asString(fields[name])}
        disabled={readOnly}
        onChange={(e) => set(name, (e.target.value || null) as never)}
      >
        <option value="">Select…</option>
        {options.map((o) => (
          <option key={o.code} value={o.code}>
            {o.label}
          </option>
        ))}
      </select>
      <ErrorText error={errors[name]} />
    </div>
  );
}

function SdgField({ fields, errors, set, readOnly }: Omit<FieldProps<'sdgs'>, 'name' | 'label'>) {
  const chosen = fields.sdgs ?? [];
  const full = chosen.length >= MAX_SDGS;
  const toggle = (code: string) => {
    const next = chosen.includes(code) ? chosen.filter((c) => c !== code) : [...chosen, code];
    set('sdgs', (next.length ? next : null) as DraftFields['sdgs']);
  };
  return (
    <fieldset>
      <legend className="block text-sm font-medium">
        SDGs Supported (up to {MAX_SDGS})<span className="ml-2 font-mono text-xs font-normal text-slate-400">row 12</span>
      </legend>
      <div className="mt-1 max-h-48 space-y-1 overflow-y-auto rounded border border-slate-300 bg-white p-2">
        {SDG_OPTIONS.map((o) => {
          const checked = chosen.includes(o.code);
          return (
            <label key={o.code} className={`flex items-center gap-2 text-sm ${!checked && full ? 'text-slate-400' : ''}`}>
              <input type="checkbox" checked={checked} disabled={readOnly || (!checked && full)} onChange={() => toggle(o.code)} />
              {o.label}
            </label>
          );
        })}
      </div>
      <p className="mt-1 text-xs text-slate-500">{chosen.length} of {MAX_SDGS} chosen</p>
      <ErrorText error={errors.sdgs} />
    </fieldset>
  );
}
