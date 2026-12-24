import {
  count, DASH, isISODate, isJsonObject, isOwner, jsonNumber, jsonObjects, jsonText, KeystoneError, logged, moduleData, nextNumber, shortDate, thisYear, today,
  withModuleData, type Change, type Ctx, type Editing, type Figure, type Finding, type InternRoster, type JsonObject, type JsonValue, type TerminalState, type Tone,
} from '@keystone/core';
import {
  copyStatus, googleMapsLink, hoursFrom, hoursMinutes, MAX_REVIEW_PLACES, progressOf, reminderMessage, REVIEW_STATUSES, reviewsHold, reviewsSummary, workDaysOf,
  type CopyStatus, type Progress, type ReviewPlace, type ReviewsSummary, type ReviewStatus,
} from './onboard';

// Interns (docs/adr/0056, 0057): HR's register of OJT interns, batch by batch, as Ma'am Jean kept it in the spreadsheet
// "INTERNS ALPHA PREMIER GROUP": who they are and their school, when they start and end, their schedule and hours, the
// four requirements they hand in, the ID number they are given, the proof of completion issued, and how their OJT
// ended. And the weekly cleaning schedule the spreadsheet kept beside them. Kept under state.ext.interns. The batches
// in the spreadsheet were brought over once, each record keeping the row it came from (`source`); HR keeps them here
// from now on.
//
// APG Onboard came in with docs/adr/0064: each requirement's scanned copy (a file in the cloud) beside its paper, the
// CV as a fifth requirement, the intern's contact details, the hours rendered and their pace, and the Google reviews
// HR checks before the Certificate of Completion.

/** This module's id, written once: its route, its ModuleDef.id, its key under state.ext and its draft key. */
export const ID = 'interns';

/** The tag its activity-log lines carry. */
export const TAG = 'INT';

/** Where an intern's OJT stands. The spreadsheet's legend: completed, incomplete requirements, terminated. */
export const STATUSES = ['Ongoing', 'Completed', 'Incomplete requirements', 'Terminated'] as const;

export type Status = (typeof STATUSES)[number];

export const STATUS_TONE: Record<Status, Tone> = { Ongoing: 'neutral', Completed: 'good', 'Incomplete requirements': 'warn', Terminated: 'bad' };

/** The papers an intern hands in, in the spreadsheet's order, then the CV Onboard asks for too (docs/adr/0064). */
export const REQUIREMENTS = [
  { key: 'endorsement', label: 'Endorsement letter', short: 'endorsement letter' },
  { key: 'medical', label: 'Medical certificate', short: 'medical certificate' },
  { key: 'police', label: 'NBI or police clearance', short: 'NBI or police clearance' },
  { key: 'moa', label: 'MOA', short: 'MOA' },
  { key: 'cv', label: 'CV or résumé', short: 'CV' },
] as const;

export type RequirementKey = (typeof REQUIREMENTS)[number]['key'];

/** A requirement that does not apply to this intern. */
export const NOT_NEEDED = 'N/A';

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

export type Weekday = (typeof WEEKDAYS)[number];

/** One cell of the spreadsheet row an intern was brought in from, as it was written. */
export type SourceCell = {
  column: string;
  text: string;
};

/** Where a record brought over from the spreadsheet came from: the file, the tab, the row, its colour and every cell as written. */
export type Source = {
  file: string;
  sheet: string;
  /** The row's number as the spreadsheet shows it (from 1). */
  row: number;
  /** The row's fill, as ARGB ("FFF9CB9C"), or "" when it had none. */
  fill: string;
  cells: SourceCell[];
};

/** Which clearance the intern handed in. */
export const CLEARANCES = [{ value: 'nbi', label: 'NBI clearance' }, { value: 'police', label: 'Police clearance' }] as const;

export type Clearance = '' | (typeof CLEARANCES)[number]['value'];

export const GENDERS = [{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }] as const;

export type Gender = '' | (typeof GENDERS)[number]['value'];

/** A file kept for an intern in the cloud (docs/adr/0064): where it is, what it was called, and who kept it when. */
export type KeptFile = {
  /** Where the platform keeps it, under this module: "interns/IN-0001/medical-k3x9.pdf". */
  path: string;
  name: string;
  type: string;
  size: number;
  /** When it was kept, as an ISO date and time. */
  at: string;
  /** Who kept it: the member's name, or '' on a computer nobody signs in to. */
  by: string;
};

/** What came in for one place's Google review, and what HR made of it. */
export type Review = {
  status: Exclude<ReviewStatus, 'none'>;
  /** The review's own Google Maps link. */
  link: string;
  shot?: KeptFile;
  /** What HR said: why it was not found, or why it was waived. */
  note: string;
  /** When it was last sent or checked, and by whom. */
  at: string;
  by: string;
};

/** The documents an intern's record holds: the Internship Work Plan and the signed Certificate of Completion. */
export const DOCUMENTS = [
  { key: 'plan', label: 'Internship Work Plan' },
  { key: 'coc', label: 'Certificate of Completion' },
] as const;

export type DocumentKey = (typeof DOCUMENTS)[number]['key'];

export interface Intern {
  /** Keystone's own key for the record: "IN-0001". The intern's ID number is `idNo`. */
  no: string;
  name: string;
  school: string;
  /** The batch they started with: 2 for the spreadsheet's "BATCH 2". */
  batch: number;
  /** ISO dates; '' when not set; or a date as the spreadsheet wrote it, when it could not be read as one. */
  start: string;
  end: string;
  /** Their days: "Mon-Fri". */
  schedule: string;
  /** The OJT hours their school requires, and on completion the hours rendered. */
  hours: number;
  /** The ID number they were given: "APG-2026-050". */
  idNo: string;
  /** Each requirement: the ISO date it was handed in, N/A when it does not apply, '' while it is not in, or as written. */
  endorsement: string;
  medical: string;
  police: string;
  moa: string;
  /** The CV's printed copy, as the others (docs/adr/0064). */
  cv: string;
  /** Which clearance: NBI or police; '' when not said. */
  clearance: Clearance;
  /** The proof of completion issued ("Certificate"); '' while none is. */
  proof: string;
  status: Status;
  /** Served as a volunteer rather than for school credit. */
  volunteer: boolean;
  remarks: string;
  /** Brought over from HR's spreadsheet: where from, and what the row said. Absent for one added in Keystone. */
  source?: Source;
  // Onboard's (docs/adr/0064), each '' or none until given.
  email: string;
  phone: string;
  address: string;
  emergencyName: string;
  emergencyPhone: string;
  course: string;
  /** Their role: "Marketing intern". */
  role: string;
  /** For He or She on their certificate. */
  gender: Gender;
  /** The hours rendered so far, and the day they were counted up to. */
  rendered: number;
  asOf: string;
  /** Each requirement's scanned copy. */
  scans: Partial<Record<RequirementKey, KeptFile>>;
  /** What came in for each place's Google review, by the place's id. */
  reviews: Record<string, Review>;
  /** HR opened the Google reviews before 90% of the hours. */
  reviewsEarly: boolean;
  /** The work plan and the signed certificate, as files. */
  docs: Partial<Record<DocumentKey, KeptFile>>;
}

/** The weekly cleaning schedule: who cleans on each day. */
export interface RosterDay {
  day: Weekday;
  names: string[];
}

interface InternsData { interns: Intern[]; roster: RosterDay[]; places: ReviewPlace[] }

const statusOf = (v: string): Status => STATUSES.find((x) => x === v) ?? 'Ongoing';

const fileOf = (v: JsonValue | undefined): KeptFile | undefined => (isJsonObject(v) && jsonText(v.path) ? {
  path: jsonText(v.path), name: jsonText(v.name), type: jsonText(v.type), size: jsonNumber(v.size), at: jsonText(v.at), by: jsonText(v.by),
} : undefined);

/** Each key's file, kept only where there is one. */
function filesOf<K extends string>(v: JsonValue | undefined, keys: readonly K[]): Partial<Record<K, KeptFile>> {
  const out: Partial<Record<K, KeptFile>> = {};

  if (!isJsonObject(v)) return out;

  for (const k of keys) {
    const f = fileOf(v[k]);

    if (f) out[k] = f;
  }

  return out;
}

function reviewsOf(v: JsonValue | undefined): Intern['reviews'] {
  const out: Intern['reviews'] = {};

  if (!isJsonObject(v)) return out;

  for (const [id, r] of Object.entries(v)) {
    const status = isJsonObject(r) ? REVIEW_STATUSES.find((x) => x === jsonText(r.status)) : undefined;

    if (!status || !isJsonObject(r)) continue;
    const shot = fileOf(r.shot);

    out[id] = { status, link: jsonText(r.link), note: jsonText(r.note), at: jsonText(r.at), by: jsonText(r.by), ...(shot && { shot }) };
  }

  return out;
}

const oneOf = <T extends string>(v: string, options: readonly { value: T }[]): T | '' => options.find((o) => o.value === v)?.value ?? '';

const sourceOf = (v: JsonObject | undefined): Source | undefined => (v ? {
  file: jsonText(v.file), sheet: jsonText(v.sheet), row: jsonNumber(v.row), fill: jsonText(v.fill),
  cells: jsonObjects(v.cells).map((c) => ({ column: jsonText(c.column), text: jsonText(c.text) })),
} : undefined);

function internOf(r: JsonObject): Intern {
  const source = sourceOf(isJsonObject(r.source) ? r.source : undefined);

  return {
    no: jsonText(r.no), name: jsonText(r.name), school: jsonText(r.school), batch: jsonNumber(r.batch), start: jsonText(r.start), end: jsonText(r.end),
    schedule: jsonText(r.schedule), hours: jsonNumber(r.hours), idNo: jsonText(r.idNo), endorsement: jsonText(r.endorsement), medical: jsonText(r.medical),
    police: jsonText(r.police), moa: jsonText(r.moa), cv: jsonText(r.cv), clearance: oneOf(jsonText(r.clearance), CLEARANCES), proof: jsonText(r.proof),
    status: statusOf(jsonText(r.status)), volunteer: r.volunteer === true, remarks: jsonText(r.remarks), ...(source && { source }),
    email: jsonText(r.email), phone: jsonText(r.phone), address: jsonText(r.address), emergencyName: jsonText(r.emergencyName),
    emergencyPhone: jsonText(r.emergencyPhone), course: jsonText(r.course), role: jsonText(r.role), gender: oneOf(jsonText(r.gender), GENDERS),
    rendered: jsonNumber(r.rendered), asOf: jsonText(r.asOf), scans: filesOf(r.scans, REQUIREMENTS.map((q) => q.key)), reviews: reviewsOf(r.reviews),
    reviewsEarly: r.reviewsEarly === true, docs: filesOf(r.docs, DOCUMENTS.map((d) => d.key)),
  };
}

function dataOf(s: TerminalState): InternsData {
  const raw = moduleData(s, ID);

  if (!isJsonObject(raw)) return { interns: [], roster: [], places: [] };

  const roster = jsonObjects(raw.roster).flatMap((d) => {
    const day = WEEKDAYS.find((w) => w === jsonText(d.day));

    return day ? [{ day, names: Array.isArray(d.names) ? d.names.map(jsonText).filter(Boolean) : [] }] : [];
  });

  const places = jsonObjects(raw.places).map((p) => ({ id: jsonText(p.id), name: jsonText(p.name), url: jsonText(p.url) })).filter((p) => p.id && p.name);

  return { interns: jsonObjects(raw.interns).map(internOf).filter((i) => i.no), roster, places: places.slice(0, MAX_REVIEW_PLACES) };
}

/** Every intern, in the order they were saved. None saved: none (docs/adr/0018). */
export const internsOf = (s: TerminalState): Intern[] => dataOf(s).interns;

/** The cleaning schedule, every day of the week in order, each with its names (none for a day nobody cleans). */
export function rosterOf(s: TerminalState): RosterDay[] {
  const kept = dataOf(s).roster;

  return WEEKDAYS.map((day) => ({ day, names: [...(kept.find((d) => d.day === day)?.names ?? [])] }));
}

/** The places HR asks interns to review on Google Maps, in order. None until HR adds them (docs/adr/0018). */
export const placesOf = (s: TerminalState): ReviewPlace[] => dataOf(s).places;

/** Onboard's fields, which a record keeps only when they hold something, so the records from before them stay as they were. */
const ONBOARD_FIELDS = [
  'cv', 'clearance', 'email', 'phone', 'address', 'emergencyName', 'emergencyPhone', 'course', 'role', 'gender', 'rendered', 'asOf', 'scans', 'reviews',
  'reviewsEarly', 'docs',
] as const satisfies readonly (keyof Intern)[];

/** Whether an Onboard field holds anything: not blank, zero, off or an empty map. */
const held = (v: Intern[(typeof ONBOARD_FIELDS)[number]] | undefined) =>
  v !== undefined && v !== '' && v !== 0 && v !== false && !(v instanceof Object && !Object.keys(v).length);

/** A record as it is kept: a copy, so nothing saved shares an object with what a screen still holds, without empty Onboard fields. */
function copyOf(i: Intern): Partial<Intern> {
  const { source, ...rest } = i;

  const kept: Partial<Intern> = {
    ...rest, scans: { ...i.scans }, reviews: Object.fromEntries(Object.entries(i.reviews).map(([k, r]) => [k, { ...r }])), docs: { ...i.docs },
    ...(source && { source: { ...source, cells: source.cells.map((c) => ({ ...c })) } }),
  };

  for (const f of ONBOARD_FIELDS) if (!held(kept[f])) delete kept[f];

  return kept;
}

/** The state with these interns, this roster and these places kept under state.ext.interns. */
export function withInterns(s: TerminalState, interns: Intern[], roster: RosterDay[] = rosterOf(s), places: ReviewPlace[] = placesOf(s)): TerminalState {
  const days = roster.flatMap((d) => (d.names.length ? [{ day: d.day, names: [...d.names] }] : []));

  return withModuleData(s, ID, { interns: interns.map(copyOf), roster: days, ...(places.length && { places: places.map((p) => ({ ...p })) }) });
}

/** Keystone's next key for a record: "IN-0001" and on. */
export const nextInternNo = (s: TerminalState) => nextNumber(internsOf(s).map((i) => i.no), 'IN-');

/**
 * The next ID number to give an intern: this year's prefix and the number after the highest given so far, whatever
 * the year or the way it was written ("APG - 0888 012", "APG 2025 040", "APG-2026-090" → "APG-2026-091").
 */
export const nextIdNo = (s: TerminalState, ctx: Ctx) => nextNumber(internsOf(s).map((i) => i.idNo.trim()), `APG-${thisYear(ctx)}-`, 3);

// ---------- reading a record ----------

/** On their OJT now. */
export const isActive = (i: Pick<Intern, 'status'>) => i.status === 'Ongoing';

/**
 * The interns on OJT, for a screen that logs their work (SERVICES.internRoster): each one's name, ID number and role,
 * by name. Only who they are, nothing else of their record.
 */
export const internRoster: InternRoster = {
  onOjt: (s) => internsOf(s).filter(isActive).map((i) => ({ idNo: i.idNo, name: i.name, role: i.role })).sort((a, b) => a.name.localeCompare(b.name)),
};

/** The requirements not handed in yet. */
export const owed = (i: Intern) => REQUIREMENTS.filter((r) => !i[r.key].trim());

/** Still to hand in requirements: on OJT with some not in, or marked as done but with incomplete requirements. */
export const owing = (i: Intern) => (isActive(i) && owed(i).length > 0) || i.status === 'Incomplete requirements';

/** A date field as a person reads it: "Oct 16, 2026", a date as the sheet wrote it, or a dash. */
export const dateText = (v: string) => (isISODate(v) ? shortDate(v) : v.trim() || DASH);

/** What a requirement still owed says. */
export const NOT_YET = 'Not yet';

/**
 * A requirement as a person reads it: the date handed in, N/A, what the sheet wrote, or, when there is nothing, "Not
 * yet" while it is still owed and a dash once the OJT is over (the first batches' sheets never asked for them).
 */
export function requirementText(v: string, status: Status): string {
  if (v === NOT_NEEDED) return NOT_NEEDED;

  if (v.trim()) return dateText(v);

  return status === 'Ongoing' || status === 'Incomplete requirements' ? NOT_YET : DASH;
}

/** Whether a date field holds something that is not a date: what the spreadsheet wrote when it could not be read. */
export const unreadDate = (v: string) => !!v.trim() && v !== NOT_NEEDED && !isISODate(v);

/** The dates on a record to check: written in a way that is not a date, or later than today when they record the past. */
export function datesToCheck(i: Intern, ctx: Ctx): string[] {
  const on = today(ctx);

  const fields = [
    { label: 'Start date', v: i.start, past: false }, { label: 'End date', v: i.end, past: false },
    ...REQUIREMENTS.map((r) => ({ label: r.label, v: i[r.key], past: true })),
  ];

  return fields.flatMap((f) => (unreadDate(f.v) || (f.past && isISODate(f.v) && f.v > on) ? [f.label] : []));
}

/** A certificate was issued: a proof of completion written, or the signed certificate kept. */
export const certified = (i: Pick<Intern, 'proof' | 'docs'>) => !!i.proof.trim() || !!i.docs.coc;

/** Where an intern stands on their hours today, on the days their schedule names. */
export const progressFor = (i: Intern, ctx: Ctx): Progress =>
  progressOf({ required: i.hours, rendered: i.rendered, asOf: i.asOf, start: i.start, end: i.end, days: workDaysOf(i.schedule) }, today(ctx));

/**
 * Where an intern stands on the Google reviews: asked while they are on OJT with no certificate and HR has places to
 * review; open for them at 90% of their hours, or when HR opened it early.
 */
export function reviewsFor(s: TerminalState, i: Intern, ctx?: Ctx): ReviewsSummary {
  const p = ctx ? progressFor(i, ctx) : null;

  return reviewsSummary({
    places: isActive(i) ? placesOf(s) : [], certified: certified(i), percent: p?.percent ?? null, finished: !!p?.done || (!!ctx && isISODate(i.end) && i.end < today(ctx)),
    early: i.reviewsEarly, statusOf: (id) => i.reviews[id]?.status ?? 'none',
  });
}

/**
 * A requirement's two copies, as one status. A scan is asked of an intern on OJT; the batches before Keystone kept
 * scans handed in paper only, so for them the paper completes it.
 */
export const copiesOf = (i: Intern, key: RequirementKey): CopyStatus => copyStatus(i[key], !!i.scans[key], isActive(i));

/** On OJT, with a paper filed but no scanned copy kept, for these requirements. */
export const scansOwed = (i: Intern) => (isActive(i) ? REQUIREMENTS.filter((r) => copiesOf(i, r.key) === 'needs-scan') : []);

/** "Mon-Fri · 486 hours". */
export const hoursText = (i: Pick<Intern, 'hours'>) => (i.hours ? `${i.hours.toLocaleString('en-PH')} hours` : DASH);

/** The batches there are, latest first. */
export const batchesOf = (s: TerminalState) => [...new Set(internsOf(s).map((i) => i.batch))].sort((a, b) => b - a);

export const batchLabel = (n: number) => (n > 0 ? `Batch ${n}` : 'No batch');

// ---------- the form ----------

/** What the form edits. The hours rendered, the files and the reviews are kept on the record and changed by their own rules. */
type OnRecord = 'no' | 'batch' | 'hours' | 'source' | 'rendered' | 'asOf' | 'scans' | 'reviews' | 'reviewsEarly' | 'docs';

export type InternDraft = Editing & Omit<Intern, OnRecord> & { batch: string; hours: string };

/** The form's fields a new intern starts with empty. */
const BLANK = {
  endorsement: '', medical: '', police: '', moa: '', cv: '', clearance: '', proof: '', volunteer: false, remarks: '', email: '', phone: '', address: '',
  emergencyName: '', emergencyPhone: '', course: '', role: '', gender: '',
} as const satisfies Partial<InternDraft>;

/** A new intern: in the latest batch, starting today, on the last one's schedule, with the next ID number. */
export function newIntern(s: TerminalState, ctx: Ctx): InternDraft {
  const all = internsOf(s);
  const last = all[all.length - 1];

  return {
    ...BLANK, name: '', school: '', batch: String(batchesOf(s)[0] ?? 1), start: today(ctx), end: '', schedule: last?.schedule.trim() || 'Mon-Fri', hours: '',
    idNo: nextIdNo(s, ctx), status: 'Ongoing',
  };
}

export function internDraftOf(i: Intern): InternDraft {
  const { no, source: _s, rendered: _r, asOf: _a, scans: _sc, reviews: _rv, reviewsEarly: _e, docs: _d, ...rest } = i;

  return { ...rest, editing: no, batch: String(i.batch || ''), hours: i.hours ? String(i.hours) : '' };
}

const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').replace(/[.,]+$/, '').toLowerCase();

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A Philippine mobile number as typed ("0917 123 4567", "+63 917…") is eleven digits from 09, or twelve from 639. */
const MOBILE = /^(09\d{9}|639\d{9})$/;

/** The record as the form left it: everything the form does not edit kept as it was. */
function fromForm(d: InternDraft, original: Intern | undefined): Omit<Intern, 'no' | 'batch' | 'hours'> {
  const t = (v: string) => v.trim().replace(/\s+/g, ' ');

  return {
    name: t(d.name), school: t(d.school), start: d.start.trim(), end: d.end.trim(), schedule: d.schedule.trim(), idNo: d.idNo.trim(), endorsement: d.endorsement.trim(),
    medical: d.medical.trim(), police: d.police.trim(), moa: d.moa.trim(), cv: d.cv.trim(), clearance: d.clearance, proof: d.proof.trim(), status: d.status,
    volunteer: d.volunteer, remarks: d.remarks.trim(), email: d.email.trim(), phone: t(d.phone), address: t(d.address), emergencyName: t(d.emergencyName),
    emergencyPhone: t(d.emergencyPhone), course: t(d.course), role: t(d.role), gender: d.gender,
    rendered: original?.rendered ?? 0, asOf: original?.asOf ?? '', scans: original?.scans ?? {}, reviews: original?.reviews ?? {},
    reviewsEarly: original?.reviewsEarly ?? false, docs: original?.docs ?? {}, ...(original?.source && { source: original.source }),
  };
}

/**
 * Saves an intern, or the changes to one. It needs a name and a batch; the hours must be a number, the dates dates (or
 * what the spreadsheet wrote, left as it was), the end no earlier than the start, the ID number not someone else's, and
 * an email and mobile number, when given, ones that can be written to. Completed, or a proof of completion, waits for the
 * Google reviews (docs/adr/0064).
 */
export function saveIntern(s: TerminalState, d: InternDraft, ctx: Ctx): Change<Intern> {
  const all = internsOf(s);
  const original = d.editing ? all.find((i) => i.no === d.editing) : undefined;

  if (d.editing && !original) throw new KeystoneError(`${d.editing} is no longer saved.`);
  const name = d.name.trim().replace(/\s+/g, ' ');

  if (!name) throw new KeystoneError('Enter the intern’s name.', 'name');
  const batch = Number(d.batch.trim());

  if (!Number.isInteger(batch) || batch < 1) throw new KeystoneError('Enter the batch as a number, like 10.', 'batch');
  const hours = d.hours.trim() ? Number(d.hours.replace(/,/g, '').trim()) : 0;

  if (!Number.isFinite(hours) || hours < 0) throw new KeystoneError('Enter the OJT hours as a number, like 486.', 'hours');

  // A date is a date, or what the spreadsheet wrote, kept until someone types a date over it.
  const kept = (key: 'start' | 'end' | RequirementKey) => !!original && d[key] === original[key];

  const label: Record<'start' | 'end' | RequirementKey, string> = {
    start: 'start date', end: 'end date', endorsement: 'endorsement letter’s date', medical: 'medical certificate’s date', police: 'NBI or police clearance’s date',
    moa: 'MOA’s date', cv: 'CV’s date',
  };

  for (const key of ['start', 'end', ...REQUIREMENTS.map((r) => r.key)] as const) {
    const v = d[key].trim();

    if (v && v !== NOT_NEEDED && !isISODate(v) && !kept(key)) throw new KeystoneError(`Enter the ${label[key]} as a date.`, key);
  }

  if (isISODate(d.start) && isISODate(d.end) && d.end < d.start) throw new KeystoneError('The end date is before the start date.', 'end');
  const idNo = d.idNo.trim();
  const holder = idNo ? all.find((i) => i.no !== d.editing && i.idNo.trim().toUpperCase() === idNo.toUpperCase()) : undefined;

  if (holder) throw new KeystoneError(`${idNo} is ${holder.name}’s ID number. The next free one is ${nextIdNo(s, ctx)}.`, 'idNo');

  if (d.email.trim() && !EMAIL.test(d.email.trim())) throw new KeystoneError('Enter the email like ana.cruz@gmail.com.', 'email');

  for (const key of ['phone', 'emergencyPhone'] as const) {
    const digits = d[key].replace(/[\s()+-]/g, '');

    if (digits && !MOBILE.test(digits)) throw new KeystoneError('Enter the mobile number like 0917 123 4567.', key);
  }

  const record: Intern = { ...fromForm({ ...d, name, idNo }, original), no: original?.no ?? nextInternNo(s), batch, hours };
  const completing = record.status === 'Completed' && original?.status !== 'Completed';

  // The rule holds for an intern on OJT before this change who had no certificate yet (docs/adr/0064).
  if ((completing || (!!record.proof && !original?.proof)) && (!original || isActive(original))) {
    const reviews = reviewsFor(s, { ...record, status: original?.status ?? 'Ongoing', proof: original?.proof ?? '', docs: original?.docs ?? {} });

    if (!reviews.cleared) throw new KeystoneError(reviewsHold(record.name, reviews), completing ? 'status' : 'proof');
  }

  const who = `${record.name} (${batchLabel(batch)})`;

  if (original) {
    const changed = original.status !== record.status ? `, now ${record.status.toLowerCase()}` : '';

    return {
      state: logged(withInterns(s, all.map((i) => (i.no === original.no ? record : i))), TAG, `Intern ${who} updated${changed}.`, ctx),
      record, message: `${record.name} updated.`,
    };
  }

  return {
    state: logged(withInterns(s, [...all, record]), TAG, `Intern ${who} added.`, ctx),
    record, message: `${record.name} added to ${batchLabel(batch)}.`,
  };
}

/** Removes an intern from the register. */
export function removeIntern(s: TerminalState, no: string, ctx: Ctx): Change<Intern> {
  const all = internsOf(s);
  const i = all.find((x) => x.no === no);

  if (!i) throw new KeystoneError(`${no} is not saved.`);

  return {
    state: logged(withInterns(s, all.filter((x) => x.no !== no)), TAG, `Intern ${i.name} (${batchLabel(i.batch)}) removed.`, ctx),
    record: i, message: `${i.name} removed.`,
  };
}

/** Marks an intern's requirement handed in today. */
export function receiveRequirement(s: TerminalState, no: string, key: RequirementKey, ctx: Ctx): Change<Intern> {
  const all = internsOf(s);
  const i = all.find((x) => x.no === no);
  const req = REQUIREMENTS.find((r) => r.key === key);

  if (!i || !req) throw new KeystoneError(`${no} is not saved.`);
  const record = { ...i, [key]: today(ctx) };

  return {
    state: logged(withInterns(s, all.map((x) => (x.no === no ? record : x))), TAG, `${i.name} handed in the ${req.short}.`, ctx),
    record, message: `${i.name}’s ${req.short} marked handed in today.`,
  };
}

// ---------- Onboard: hours, files and reviews (docs/adr/0064) ----------

/** The intern, or the sentence for one that is gone. */
function find(s: TerminalState, no: string) {
  const all = internsOf(s);
  const i = all.find((x) => x.no === no);

  if (!i) throw new KeystoneError(`${no} is not saved.`);

  return { all, i };
}

/** The state with one intern's record replaced. */
const replaced = (s: TerminalState, all: Intern[], record: Intern) => withInterns(s, all.map((x) => (x.no === record.no ? record : x)));

/** "Records hours rendered so far": hours and minutes as of a day no later than today. */
export function updateHours(s: TerminalState, no: string, hours: string, minutes: string, asOf: string, ctx: Ctx): Change<Intern> {
  const { all, i } = find(s, no);
  const h = hours.trim() ? Number(hours.replace(/,/g, '').trim()) : 0;
  const m = minutes.trim() ? Number(minutes.trim()) : 0;

  if (!Number.isFinite(h) || h < 0) throw new KeystoneError('Enter the hours as a number, like 120.', 'rendered');

  if (!Number.isInteger(m) || m < 0 || m > 59) throw new KeystoneError('Enter the minutes from 0 to 59.', 'minutes');

  if (!isISODate(asOf)) throw new KeystoneError('Enter the day the hours were counted up to.', 'asOf');

  if (asOf > today(ctx)) throw new KeystoneError('The hours cannot be counted up to a day still to come.', 'asOf');
  const rendered = hoursFrom(h, m);

  if (i.hours && rendered > i.hours * 2) throw new KeystoneError(`That is more than twice the ${i.hours} hours ${i.name} needs. Check the number.`, 'rendered');
  const record = { ...i, rendered, asOf };

  return {
    state: logged(replaced(s, all, record), TAG, `${i.name}’s hours updated to ${hoursMinutes(rendered)} as of ${shortDate(asOf)}.`, ctx),
    record, message: `${i.name}: ${hoursMinutes(rendered)} as of ${shortDate(asOf)}.`,
  };
}

/** The most one file may be. */
export const MAX_FILE_BYTES = 15 * 1024 * 1024;

/** What a scanned copy or document may be: a PDF or a picture; the CV may also be a Word file. */
export const FILE_TYPES: Record<'scan' | 'document', readonly { extension: string; type: string }[]> = {
  scan: [{ extension: 'pdf', type: 'application/pdf' }, { extension: 'jpg', type: 'image/jpeg' }, { extension: 'jpeg', type: 'image/jpeg' }, { extension: 'png', type: 'image/png' }],
  document: [
    { extension: 'pdf', type: 'application/pdf' }, { extension: 'jpg', type: 'image/jpeg' }, { extension: 'jpeg', type: 'image/jpeg' }, { extension: 'png', type: 'image/png' },
    { extension: 'doc', type: 'application/msword' }, { extension: 'docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  ],
};

export type FileKey = RequirementKey | DocumentKey | `review-${string}`;

/** The kinds a file takes: the CV and the work plan are documents, the rest scans of papers and pictures. */
export const kindOf = (key: FileKey | 'shot'): 'scan' | 'document' => (key === 'cv' || key === 'plan' ? 'document' : 'scan');

/**
 * A picked file as it will be kept, or the sentence why it cannot be: its type from its name, at most 15 MB. `nonce`
 * makes its path its own, so a replacement never overwrites the file it replaces before the record moves to it.
 */
export function fileFor(no: string, key: FileKey, picked: { name: string; size: number }, nonce: string, ctx: Ctx): KeptFile {
  const extension = picked.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';
  const kind = kindOf(key);
  const type = FILE_TYPES[kind].find((t) => t.extension === extension)?.type;

  if (!type) throw new KeystoneError(kind === 'document' ? 'Choose a PDF, Word file, JPG or PNG.' : 'Choose a PDF, JPG or PNG.');

  if (picked.size > MAX_FILE_BYTES) throw new KeystoneError(`${picked.name} is larger than 15 MB. Scan it at a lower resolution, or as a PDF.`);

  if (!picked.size) throw new KeystoneError(`${picked.name} is empty.`);

  return { path: `${ID}/${no}/${key}-${nonce}.${extension}`, name: picked.name.slice(-120), type, size: picked.size, at: ctx.now().toISOString(), by: ctx.who?.name ?? '' };
}

/** Keeps a requirement's scanned copy on the record, in place of any before it, which is then no longer kept. */
export function keepScan(s: TerminalState, no: string, key: RequirementKey, file: KeptFile, ctx: Ctx): Change<Intern> {
  const { all, i } = find(s, no);
  const req = REQUIREMENTS.find((r) => r.key === key);

  if (!req) throw new KeystoneError(`${key} is not a requirement.`);
  const before = i.scans[key];
  const record = { ...i, scans: { ...i.scans, [key]: file } };

  return {
    state: logged(replaced(s, all, record), TAG, `${i.name}’s ${req.short} scanned copy ${before ? 'replaced' : 'added'}.`, ctx),
    record, message: `${i.name}’s ${req.short} kept.`,
  };
}

/** Takes a requirement's scanned copy off the record. The screen then removes the file. */
export function dropScan(s: TerminalState, no: string, key: RequirementKey, ctx: Ctx): Change<Intern> {
  const { all, i } = find(s, no);
  const req = REQUIREMENTS.find((r) => r.key === key);
  const removed = i.scans[key];

  if (!req || !removed) throw new KeystoneError(`${i.name} has no scanned copy of the ${req?.short ?? key} kept.`);
  const { [key]: _gone, ...scans } = i.scans;
  const record = { ...i, scans };

  return { state: logged(replaced(s, all, record), TAG, `${i.name}’s ${req.short} scanned copy removed.`, ctx), record, message: `${i.name}’s ${req.short} scanned copy removed.` };
}

/** Sets the day a requirement's paper came in ('' for not yet, or N/A when it is not needed). */
export function filePaper(s: TerminalState, no: string, key: RequirementKey, on: string, ctx: Ctx): Change<Intern> {
  const { all, i } = find(s, no);
  const req = REQUIREMENTS.find((r) => r.key === key);

  if (!req) throw new KeystoneError(`${key} is not a requirement.`);

  if (on && on !== NOT_NEEDED && !isISODate(on)) throw new KeystoneError(`Enter the day the ${req.short} came in as a date.`, key);

  if (isISODate(on) && on > today(ctx)) throw new KeystoneError(`The ${req.short} cannot have come in on a day still to come.`, key);
  const record = { ...i, [key]: on };
  const said = on === NOT_NEEDED ? `${i.name}’s ${req.short} marked not needed.` : on ? `${i.name}’s ${req.short} physical copy filed ${shortDate(on)}.` : `${i.name}’s ${req.short} physical copy marked not in.`;

  return { state: logged(replaced(s, all, record), TAG, said, ctx), record, message: said };
}

/** Says which clearance the intern handed in: NBI or police. */
export function setClearance(s: TerminalState, no: string, value: string, ctx: Ctx): Change<Intern> {
  const { all, i } = find(s, no);
  const clearance = oneOf(value, CLEARANCES);
  const record = { ...i, clearance };
  const said = clearance ? `${i.name}’s clearance: ${CLEARANCES.find((c) => c.value === clearance)?.label}.` : `${i.name}’s clearance not said.`;

  return { state: logged(replaced(s, all, record), TAG, said, ctx), record, message: said };
}

/**
 * Keeps the work plan or the signed Certificate of Completion. The certificate waits for the Google reviews, and once
 * kept it is the proof of completion.
 */
export function keepDocument(s: TerminalState, no: string, key: DocumentKey, file: KeptFile, ctx: Ctx): Change<Intern> {
  const { all, i } = find(s, no);
  const doc = DOCUMENTS.find((d) => d.key === key);

  if (!doc) throw new KeystoneError(`${key} is not a document.`);

  if (key === 'coc' && isActive(i)) {
    const reviews = reviewsFor(s, i, ctx);

    if (!reviews.cleared) throw new KeystoneError(reviewsHold(i.name, reviews));
  }

  const before = i.docs[key];
  const record = { ...i, docs: { ...i.docs, [key]: file }, ...(key === 'coc' && !i.proof.trim() && { proof: 'Certificate' }) };

  return {
    state: logged(replaced(s, all, record), TAG, `${i.name}’s ${doc.label} ${before ? 'replaced' : 'kept'}.`, ctx),
    record, message: `${i.name}’s ${doc.label} kept.`,
  };
}

/** Takes a document off the record. The proof of completion written stays. */
export function dropDocument(s: TerminalState, no: string, key: DocumentKey, ctx: Ctx): Change<Intern> {
  const { all, i } = find(s, no);
  const doc = DOCUMENTS.find((d) => d.key === key);
  const removed = i.docs[key];

  if (!doc || !removed) throw new KeystoneError(`${i.name} has no ${doc?.label ?? key} kept.`);
  const { [key]: _gone, ...docs } = i.docs;
  const record = { ...i, docs };

  return { state: logged(replaced(s, all, record), TAG, `${i.name}’s ${doc.label} removed.`, ctx), record, message: `${i.name}’s ${doc.label} removed.` };
}

const placeOf = (s: TerminalState, id: string) => {
  const place = placesOf(s).find((p) => p.id === id);

  if (!place) throw new KeystoneError('That place is no longer on the list to review.');

  return place;
};

/**
 * Records a review the intern sent: its Google Maps link, and its screenshot when there is one. Another intern's same
 * link is refused, and a verified review stays as it is.
 */
export function sendReview(s: TerminalState, no: string, placeId: string, link: string, shot: KeptFile | undefined, ctx: Ctx): Change<Intern> {
  const { all, i } = find(s, no);
  const place = placeOf(s, placeId);
  const kept = googleMapsLink(link);

  if (!kept) throw new KeystoneError('Paste the review’s own Google Maps link, like https://maps.app.goo.gl/…', 'link');
  const before = i.reviews[placeId];

  if (before?.status === 'verified') throw new KeystoneError(`${i.name}’s review of ${place.name} is verified already.`);
  const twin = all.find((x) => x.no !== no && Object.values(x.reviews).some((r) => r.link === kept));

  if (twin) throw new KeystoneError(`${twin.name} sent that same link. Ask ${i.name} for the link to their own review.`, 'link');

  const review: Review = { status: 'sent', link: kept, note: '', at: ctx.now().toISOString(), by: ctx.who?.name ?? '', ...((shot ?? before?.shot) && { shot: shot ?? before?.shot }) };
  const record = { ...i, reviews: { ...i.reviews, [placeId]: review } };

  return {
    state: logged(replaced(s, all, record), TAG, `${i.name}’s Google review of ${place.name} sent.`, ctx),
    record, message: `${i.name}’s review of ${place.name} is ready to check.`,
  };
}

/** HR's check of a review sent: verified on Google Maps, or not found there, with a few words the intern reads. */
export function checkReview(s: TerminalState, no: string, placeId: string, found: boolean, note: string, ctx: Ctx): Change<Intern> {
  const { all, i } = find(s, no);
  const place = placeOf(s, placeId);
  const r = i.reviews[placeId];

  if (!r || r.status === 'waived') throw new KeystoneError(`${i.name} has not sent a review of ${place.name}.`);
  const why = note.trim();

  if (!found && !why) throw new KeystoneError('Say what was wrong, for the intern to read: “The link opens another review.”', 'note');
  const record = { ...i, reviews: { ...i.reviews, [placeId]: { ...r, status: found ? 'verified' as const : 'not-found' as const, note: found ? '' : why, at: ctx.now().toISOString(), by: ctx.who?.name ?? '' } } };
  const said = found ? `${i.name}’s Google review of ${place.name} verified.` : `${i.name}’s Google review of ${place.name} not found.`;

  return { state: logged(replaced(s, all, record), TAG, said, ctx), record, message: said };
}

/** The CEO waives a place's review for an intern, with the reason (no Google account, say). */
export function waiveReview(s: TerminalState, no: string, placeId: string, reason: string, ctx: Ctx): Change<Intern> {
  if (ctx.who && !isOwner(ctx.who)) throw new KeystoneError('Only the CEO waives a Google review.');
  const { all, i } = find(s, no);
  const place = placeOf(s, placeId);
  const why = reason.trim();

  if (!why) throw new KeystoneError('Say why it is waived: “No Google account.”', 'reason');
  const record = { ...i, reviews: { ...i.reviews, [placeId]: { status: 'waived' as const, link: i.reviews[placeId]?.link ?? '', note: why, at: ctx.now().toISOString(), by: ctx.who?.name ?? '' } } };

  return { state: logged(replaced(s, all, record), TAG, `${i.name}’s Google review of ${place.name} waived: ${why}`, ctx), record, message: `${i.name}’s review of ${place.name} waived.` };
}

/** Opens the Google reviews for an intern before 90% of their hours. */
export function openReviewsEarly(s: TerminalState, no: string, ctx: Ctx): Change<Intern> {
  const { all, i } = find(s, no);
  const record = { ...i, reviewsEarly: true };

  return { state: logged(replaced(s, all, record), TAG, `${i.name}’s Google reviews opened early.`, ctx), record, message: `${i.name} can send their Google reviews now.` };
}

/** Adds a place interns review before their certificate. */
export function addPlace(s: TerminalState, name: string, url: string, nonce: string, ctx: Ctx): Change<ReviewPlace> {
  const places = placesOf(s);
  const n = name.trim().replace(/\s+/g, ' ');

  if (!n) throw new KeystoneError('Enter the place’s name as Google Maps shows it.', 'place');

  if (places.length >= MAX_REVIEW_PLACES) throw new KeystoneError(`Interns review at most ${MAX_REVIEW_PLACES} places.`, 'place');

  if (places.some((p) => p.name.toLowerCase() === n.toLowerCase())) throw new KeystoneError(`${n} is on the list already.`, 'place');
  const link = url.trim() ? googleMapsLink(url) : '';

  if (link === null) throw new KeystoneError('Paste the place’s Google Maps link, or leave it blank.', 'placeUrl');
  const slug = n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'place';
  const record = { id: `${slug}-${nonce}`, name: n, url: link };

  return {
    state: logged(withInterns(s, internsOf(s), rosterOf(s), [...places, record]), TAG, `${n} added to the places interns review on Google.`, ctx),
    record, message: `Interns review ${n} before their certificate.`,
  };
}

/** Takes a place off the list. What interns sent for it stays on their records. */
export function removePlace(s: TerminalState, id: string, ctx: Ctx): Change<ReviewPlace> {
  const record = placeOf(s, id);

  return {
    state: logged(withInterns(s, internsOf(s), rosterOf(s), placesOf(s).filter((p) => p.id !== id)), TAG, `${record.name} taken off the places interns review on Google.`, ctx),
    record, message: `${record.name} is no longer reviewed.`,
  };
}

/** What a reminder to the intern says is still owed, one line each. */
export function owedLines(i: Intern): string[] {
  if (!isActive(i)) return [];

  return REQUIREMENTS.flatMap((r) => {
    const st = copiesOf(i, r.key);
    const copy = r.key === 'cv' ? 'soft copy' : 'scanned copy';
    const label = r.label;

    if (st === 'missing') return [`${label}: ${copy} and physical copy`];

    if (st === 'needs-scan') return [`${label}: ${copy}`];

    return st === 'needs-paper' ? [`${label}: physical copy`] : [];
  });
}

/** The details an intern can give that are still empty. */
export const missingDetails = (i: Intern) => [
  ...(i.phone ? [] : ['mobile number']), ...(i.school ? [] : ['school']), ...(i.course ? [] : ['course']), ...(i.emergencyName ? [] : ['emergency contact']),
  ...(i.hours ? [] : ['required OJT hours']), ...(i.start ? [] : ['start date']),
];

/** The reminder HR copies and sends to an intern. */
export function reminderFor(s: TerminalState, i: Intern, ctx: Ctx): string {
  const reviews = reviewsFor(s, i, ctx);
  const places = reviews.open ? placesOf(s).filter((p) => ['none', 'not-found'].includes(i.reviews[p.id]?.status ?? 'none')).map((p) => p.name) : [];

  return reminderMessage({ firstName: i.name.split(' ')[0] ?? '', owed: owedLines(i), details: missingDetails(i), reviews: places });
}

// ---------- the cleaning schedule ----------

/** Puts someone on a day of the cleaning schedule. */
export function addToRoster(s: TerminalState, day: Weekday, name: string, ctx: Ctx): Change<RosterDay> {
  const who = name.trim().replace(/\s+/g, ' ');

  if (!who) throw new KeystoneError(`Enter who cleans on ${day}.`, `roster.${day}`);
  const roster = rosterOf(s);
  const on = roster.find((d) => d.day === day) ?? { day, names: [] };

  if (on.names.some((n) => nameKey(n) === nameKey(who))) throw new KeystoneError(`${who} already cleans on ${day}.`, `roster.${day}`);
  const record = { day, names: [...on.names, who] };

  return {
    state: logged(withInterns(s, internsOf(s), roster.map((d) => (d.day === day ? record : d))), TAG, `${who} put on the cleaning schedule for ${day}.`, ctx),
    record, message: `${who} cleans on ${day}.`,
  };
}

/** Takes someone off a day of the cleaning schedule. */
export function removeFromRoster(s: TerminalState, day: Weekday, name: string, ctx: Ctx): Change<RosterDay> {
  const roster = rosterOf(s);
  const on = roster.find((d) => d.day === day);

  if (!on?.names.includes(name)) throw new KeystoneError(`${name} is not on ${day}.`);
  const record = { day, names: on.names.filter((n) => n !== name) };

  return {
    state: logged(withInterns(s, internsOf(s), roster.map((d) => (d.day === day ? record : d))), TAG, `${name} taken off the cleaning schedule for ${day}.`, ctx),
    record, message: `${name} no longer cleans on ${day}.`,
  };
}

/** The names the cleaning schedule offers: the interns on OJT, as their names are written. */
export const rosterSuggestions = (s: TerminalState) => [...new Set(internsOf(s).filter(isActive).map((i) => i.name))];

// ---------- what it tells Home and Overview ----------

const ended = (i: Intern, ctx: Ctx) => isActive(i) && isISODate(i.end) && i.end < today(ctx);

/** Completed, with no proof of completion issued yet. */
export const certificateDue = (i: Intern) => i.status === 'Completed' && !i.proof.trim();

/** The sentence under the screen's title. */
export function internsLine(s: TerminalState): string {
  const all = internsOf(s);

  if (!all.length) return 'No interns yet. Add each one as their OJT starts: their school, dates, requirements and ID number.';
  const active = all.filter(isActive).length;
  const papers = all.filter(owing).length;
  const batches = batchesOf(s).filter((b) => b > 0);

  return `${count(all.length, 'intern')} in ${count(batches.length, 'batch', 'batches')}; ${active} on OJT now${papers ? `, ${papers} still owing requirements` : ''}.`;
}

/** "the police clearance and MOA". */
const papersText = (i: Intern) => {
  const names = owed(i).map((r) => r.short);

  return names.length > 1 ? `the ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : `the ${names[0]}`;
};

/** The one thing most worth saying about the interns, if anything. */
export function internsFinding(s: TerminalState, ctx: Ctx): Finding | null {
  const all = internsOf(s);
  const past = all.filter((i) => ended(i, ctx));

  if (past.length === 1) return { priority: 6, text: `${past[0].name}’s OJT was to end on ${shortDate(past[0].end)}; mark how it ended.` };

  if (past.length) return { priority: 6, text: `${count(past.length, 'intern')} are past their end date and still on OJT; mark how each ended.` };
  const behind = all.filter(owing);
  const one = behind[0];

  if (behind.length === 1) return { priority: 5, text: owed(one).length ? `${one.name} still owes ${papersText(one)}.` : `${one.name}’s requirements are marked incomplete.` };

  if (behind.length) return { priority: 5, text: `${count(behind.length, 'intern')} still owe requirements.` };
  const toCheck = all.filter((i) => reviewsFor(s, i, ctx).toCheck > 0);

  if (toCheck.length === 1) return { priority: 5, text: `${toCheck[0].name} sent Google reviews to check.` };

  if (toCheck.length) return { priority: 5, text: `${count(toCheck.length, 'intern')} sent Google reviews to check.` };
  const slow = all.filter((i) => isActive(i) && progressFor(i, ctx).behind);

  if (slow.length === 1) return { priority: 4, text: `${slow[0].name} is behind on their OJT hours.` };

  if (slow.length) return { priority: 4, text: `${count(slow.length, 'intern')} are behind on their OJT hours.` };
  const scans = all.filter((i) => scansOwed(i).length > 0);

  if (scans.length === 1) return { priority: 4, text: `${scans[0].name}’s scanned copies are not all kept yet.` };

  if (scans.length) return { priority: 4, text: `${count(scans.length, 'intern')} still need scanned copies kept.` };
  const due = all.filter(certificateDue);

  if (due.length === 1) return { priority: 4, text: `${due[0].name} completed their OJT; their certificate is still to be issued.` };

  if (due.length) return { priority: 4, text: `${count(due.length, 'intern')} completed their OJT with no certificate issued yet.` };

  return null;
}

/** Overview's cell: the interns on OJT. */
export function internsFigure(s: TerminalState): Figure {
  const all = internsOf(s);

  return {
    label: 'Interns on OJT', value: String(all.filter(isActive).length),
    caption: `${all.filter(owing).length} owing requirements · ${count(all.filter(certificateDue).length, 'certificate')} to issue`,
  };
}
