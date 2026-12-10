import {
  addDays, count, isISODate, isJsonObject, jsonNumber, jsonObjects, jsonText, KeystoneError, logged, mondayOf, moduleData, shortDate, today,
  weekdayOf, withModuleData, type Change, type Ctx, type Figure, type ISODate, type JsonObject, type RecordDocuments, type TerminalState,
} from '@keystone/core';

// The Daily Progress Report (docs/adr/0066): what each intern did each day. Whoever keeps it adds the interns present
// that day, each starting with the day's listing work ("Look for listing and inquiries", with the listings and
// inquiries they found), then each task they did, its time, its status and its checklist. The month's totals and its top
// lister and inquirer show above it, and a day, a week or a month prints as the progress report. It was the APG Daily
// Progress Report app until it came into Keystone; its logs from March 2026 on were brought over once.
//
// Kept under state.ext['daily-progress'] as one record per day. In the cloud each day is its own document
// (keystone/apg/dpr/{date}), so the logs of a whole year are never one document, and a save writes only its day.

/** This module's id, written once: its route, its ModuleDef.id, its key under state.ext and its draft key. */
export const ID = 'daily-progress';

/** The tag its activity-log lines carry. */
export const TAG = 'DPR';

export const STATUSES = ['In progress', 'Blocked', 'Completed'] as const;

export type Status = (typeof STATUSES)[number];

/** The task every intern starts their day with: looking for listings and inquiries. */
export const LISTING_TASK = 'Look for listing and inquiries';

/** One line of a task's checklist. */
export type CheckItem = { text: string; done: boolean };

export interface Task {
  /** Its key within the records: "d20261210-3", or the key it had in the app it came from. */
  id: string;
  /** The intern, as the Interns register names them, or as typed. */
  who: string;
  /** Their ID number from the register ("APG-2026-102"), when known. */
  idNo?: string;
  task: string;
  /** As typed: "9:00 AM - 12:00 PM". */
  time: string;
  listings: number;
  inquiries: number;
  status: Status;
  checklist: CheckItem[];
}

export interface Day {
  date: ISODate;
  /** In the order they were added. */
  tasks: Task[];
}

interface ProgressData {
  /** Appended as days are first logged, so a new day never moves the others' documents. */
  days: Day[];
}

/** In the cloud each day is a document of its own, named by its date (docs/adr/0011, 0066). */
export const dayDocuments: RecordDocuments = { collection: 'dpr', list: 'days', key: 'date', fields: [] };

function taskOf(r: JsonObject): Task {
  const status = STATUSES.find((x) => x === jsonText(r.status));

  const t: Task = {
    id: jsonText(r.id), who: jsonText(r.who), task: jsonText(r.task), time: jsonText(r.time),
    listings: Math.max(0, Math.trunc(jsonNumber(r.listings))), inquiries: Math.max(0, Math.trunc(jsonNumber(r.inquiries))),
    status: status ?? 'In progress',
    checklist: jsonObjects(r.checklist).map((c) => ({ text: jsonText(c.text), done: c.done === true })),
  };

  if (jsonText(r.idNo)) t.idNo = jsonText(r.idNo);

  return t;
}

function dataOf(s: TerminalState): ProgressData {
  const raw = moduleData(s, ID);

  if (!isJsonObject(raw)) return { days: [] };

  return { days: jsonObjects(raw.days).filter((d) => isISODate(jsonText(d.date))).map((d) => ({ date: jsonText(d.date), tasks: jsonObjects(d.tasks).map(taskOf) })) };
}

const saved = (s: TerminalState, data: ProgressData) => withModuleData(s, ID, {
  days: data.days.map((d) => ({
    date: d.date,
    tasks: d.tasks.map((t) => ({ ...t, checklist: t.checklist.map((c) => ({ ...c })) })),
  })),
});

/** Every logged day, oldest first. */
export const daysOf = (s: TerminalState): Day[] => [...dataOf(s).days].sort((a, b) => a.date.localeCompare(b.date));

export const dayOf = (s: TerminalState, date: ISODate): Day | undefined => dataOf(s).days.find((d) => d.date === date);

// ---------- who is on a day ----------

/** Who a task is for, as one key: the ID number, or the name in capitals. */
export const personKey = (p: { who: string; idNo?: string }) => p.idNo?.trim() || p.who.trim().toUpperCase();

/** One intern's tasks on one day, the listing task first. */
export interface PersonDay {
  key: string;
  who: string;
  idNo?: string;
  tasks: Task[];
}

/** The listing work first, then any task with listings or inquiries, then the rest as added. */
function listingScore(t: Task): number {
  const lower = t.task.toLowerCase();

  if (lower.includes('look for') && (lower.includes('listing') || lower.includes('inquir'))) return 3;

  if (t.listings > 0 || t.inquiries > 0) return 2;

  return lower.includes('listing') || lower.includes('inquir') ? 1 : 0;
}

/** Who was on a day, in the order they were added, each with their tasks. */
export function peopleOf(day: Day | undefined): PersonDay[] {
  const people = new Map<string, PersonDay>();

  for (const t of day?.tasks ?? []) {
    const key = personKey(t);
    const p = people.get(key) ?? { key, who: t.who, ...(t.idNo && { idNo: t.idNo }), tasks: [] };
    p.tasks.push(t);
    people.set(key, p);
  }

  return [...people.values()].map((p) => ({ ...p, tasks: [...p.tasks].sort((a, b) => listingScore(b) - listingScore(a)) }));
}

/** Whether an intern did anything on the day beyond being added: removing them then loses work. */
export function loggedWork(p: PersonDay): boolean {
  if (p.tasks.length !== 1) return p.tasks.length > 1;
  const [t] = p.tasks;

  return t.task !== LISTING_TASK || t.listings > 0 || t.inquiries > 0 || t.checklist.length > 0 || t.status !== 'In progress';
}

// ---------- changes ----------

const readDate = (date: ISODate) => {
  if (!isISODate(date)) throw new KeystoneError('Choose the day.', 'date');

  return date;
};

/** The data with one day changed (added when new, at the end), and that day's tasks. */
function withDay(data: ProgressData, date: ISODate, change: (tasks: Task[]) => Task[]): ProgressData {
  const exists = data.days.some((d) => d.date === date);
  const days = exists ? data.days.map((d) => (d.date === date ? { ...d, tasks: change(d.tasks) } : d)) : [...data.days, { date, tasks: change([]) }];

  // A day left with no one on it is no longer kept.
  return { days: days.filter((d) => d.tasks.length > 0) };
}

/** The next key on a day: "d20261210-4", after the highest given there. */
function nextId(tasks: Task[], date: ISODate, n = 1): string[] {
  const prefix = `d${date.replace(/-/g, '')}-`;
  const highest = tasks.reduce((max, t) => (t.id.startsWith(prefix) ? Math.max(max, Number(t.id.slice(prefix.length)) || 0) : max), 0);

  return Array.from({ length: n }, (_, i) => `${prefix}${highest + i + 1}`);
}

/** A task found on its day, with the data it is in. */
interface Found {
  data: ProgressData;
  task: Task;
}

/** The task on a day, or the sentence for when it is gone (someone else removed it). */
function found(s: TerminalState, date: ISODate, id: string): Found {
  const data = dataOf(s);
  const task = data.days.find((d) => d.date === date)?.tasks.find((t) => t.id === id);

  if (!task) throw new KeystoneError(`That task is no longer on ${shortDate(date)}.`);

  return { data, task };
}

function changed(s: TerminalState, data: ProgressData, date: ISODate, task: Task, message = ''): Change<Task> {
  return { state: saved(s, withDay(data, date, (tasks) => tasks.map((t) => (t.id === task.id ? task : t)))), record: task, message };
}

/** Someone to add to a day: an intern from the register, or a name typed. */
export type Person = { who: string; idNo?: string };

/**
 * Adds the interns present on a day, each with the day's listing task. Someone already on the day is not added twice.
 */
export function addPeople(s: TerminalState, date: ISODate, people: Person[], ctx: Ctx): Change<Task[]> {
  readDate(date);
  const data = dataOf(s);
  const day = data.days.find((d) => d.date === date);
  const present = new Set((day?.tasks ?? []).map(personKey));

  const picked = people.flatMap((p): Person[] => {
    const who = p.who.trim().replace(/\s+/g, ' ');

    return who ? [{ who, ...(p.idNo?.trim() && { idNo: p.idNo.trim() }) }] : [];
  });

  if (!picked.length) throw new KeystoneError('Pick the interns present, or type a name.', 'who');
  const fresh = picked.filter((p, i) => !present.has(personKey(p)) && picked.findIndex((q) => personKey(q) === personKey(p)) === i);

  if (!fresh.length) {
    throw new KeystoneError(`${picked.length === 1 ? `${picked[0].who} is` : 'They are'} already on ${shortDate(date)}.`, 'who');
  }

  const ids = nextId(day?.tasks ?? [], date, fresh.length);
  const added: Task[] = fresh.map((p, i) => ({ id: ids[i], ...p, task: LISTING_TASK, time: '', listings: 0, inquiries: 0, status: 'In progress', checklist: [] }));
  const names = fresh.map((p) => p.who).join(', ');

  return {
    state: logged(saved(s, withDay(data, date, (tasks) => [...tasks, ...added])), TAG, `${names} logged on ${shortDate(date)}.`, ctx),
    record: added,
    message: `${fresh.length === 1 ? names : count(fresh.length, 'intern')} added to ${shortDate(date)}.`,
  };
}

/** A checklist typed or pasted: one line each, without the bullet or box it was copied with. */
export function checklistFrom(text: string): CheckItem[] {
  return text.split('\n').map((l) => l.trim().replace(/^(?:\u2610|\u2611|\[[ xX]?\]|[-*•])\s*/, '').trim()).filter(Boolean).map((t) => ({ text: t, done: false }));
}

/**
 * A task for someone on the day. Several lines pasted at once are one task: the first line is the task, the rest its
 * checklist.
 */
export function addTask(s: TerminalState, date: ISODate, key: string, text: string): Change<Task> {
  readDate(date);
  const data = dataOf(s);
  const day = data.days.find((d) => d.date === date);
  const person = peopleOf(day).find((p) => p.key === key);

  if (!person) throw new KeystoneError(`Add them to ${shortDate(date)} first.`);
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  if (!lines.length) throw new KeystoneError(`Type what ${person.who} did.`, 'task');

  const task: Task = {
    id: nextId(day?.tasks ?? [], date)[0], who: person.who, ...(person.idNo && { idNo: person.idNo }), task: lines[0].replace(/^[•\-*]\s*/, ''), time: '',
    listings: 0, inquiries: 0, status: 'In progress', checklist: checklistFrom(lines.slice(1).join('\n')),
  };

  return { state: saved(s, withDay(data, date, (tasks) => [...tasks, task])), record: task, message: `Task added for ${person.who}.` };
}

/** Sets how many listings or inquiries a task found: a whole number, 0 or more. */
export function setCount(s: TerminalState, date: ISODate, id: string, field: 'listings' | 'inquiries', value: number): Change<Task> {
  if (!Number.isInteger(value) || value < 0) throw new KeystoneError(`${field === 'listings' ? 'Listings' : 'Inquiries'} are a whole number, 0 or more.`, field);
  const { data, task } = found(s, date, id);

  return changed(s, data, date, { ...task, [field]: value });
}

/** A task's status. Completing it ticks its whole checklist; reopening it clears the ticks. */
export function setStatus(s: TerminalState, date: ISODate, id: string, status: Status): Change<Task> {
  const { data, task } = found(s, date, id);

  if (status === task.status) return { state: s, record: task, message: '' };

  const checklist = status === 'Completed' ? task.checklist.map((c) => ({ ...c, done: true }))
    : task.status === 'Completed' ? task.checklist.map((c) => ({ ...c, done: false })) : task.checklist;

  return changed(s, data, date, { ...task, status, checklist });
}

/** Ticks or unticks one checklist line. */
export function toggleCheck(s: TerminalState, date: ISODate, id: string, index: number): Change<Task> {
  const { data, task } = found(s, date, id);

  if (!task.checklist[index]) throw new KeystoneError('That checklist item is no longer there.');

  return changed(s, data, date, { ...task, checklist: task.checklist.map((c, i) => (i === index ? { ...c, done: !c.done } : c)) });
}

/** A task as its form holds it: the description, the time, the checklist as edited, and lines to add to it. */
export interface TaskDraft {
  task: string;
  time: string;
  checklist: CheckItem[];
  /** New checklist lines, typed or pasted, one per line. */
  more: string;
}

export const taskDraftOf = (t: Task): TaskDraft => ({ task: t.task, time: t.time, checklist: t.checklist.map((c) => ({ ...c })), more: '' });

/**
 * Saves a task's form. The description cannot be left blank (remove the task instead); a checklist line left blank is
 * removed, and the lines typed under it are added.
 */
export function editTask(s: TerminalState, date: ISODate, id: string, d: TaskDraft): Change<Task> {
  const { data, task } = found(s, date, id);

  if (!d.task.trim()) throw new KeystoneError('A task needs a description. Remove it instead.', 'task');
  const checklist = [...d.checklist.filter((c) => c.text.trim()).map((c) => ({ text: c.text.trim(), done: c.done })), ...checklistFrom(d.more)];

  return changed(s, data, date, { ...task, task: d.task.trim(), time: d.time.trim(), checklist }, `Task saved for ${task.who}.`);
}

/** Removes a task. Their last task gone, the intern is off the day. */
export function removeTask(s: TerminalState, date: ISODate, id: string): Change<Task> {
  const { data, task } = found(s, date, id);

  return { state: saved(s, withDay(data, date, (tasks) => tasks.filter((t) => t.id !== id))), record: task, message: `Task removed from ${task.who}.` };
}

/** Takes an intern off a day, with every task they had on it. */
export function removePerson(s: TerminalState, date: ISODate, key: string, ctx: Ctx): Change<PersonDay> {
  const data = dataOf(s);
  const person = peopleOf(data.days.find((d) => d.date === date)).find((p) => p.key === key);

  if (!person) throw new KeystoneError(`They are no longer on ${shortDate(date)}.`);

  return {
    state: logged(saved(s, withDay(data, date, (tasks) => tasks.filter((t) => personKey(t) !== key))), TAG, `${person.who} taken off ${shortDate(date)}.`, ctx),
    record: person,
    message: `${person.who} taken off ${shortDate(date)}.`,
  };
}

// ---------- what it says ----------

/** "Thursday, Dec 10, 2026". */
export function dayLabel(date: ISODate): string {
  return `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][weekdayOf(date)]}, ${shortDate(date)}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "December 2026". */
export const monthLabel = (date: ISODate) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

/** The month's work: its tasks, listings and inquiries, and who found the most of each. */
export interface MonthTotals {
  tasks: number;
  listings: number;
  inquiries: number;
  /** "BEA (12)", or "" when nobody found any. Several who tie are all named. */
  topLister: string;
  topInquirer: string;
  /** The days of the month with anything logged. */
  days: ISODate[];
}

function top(byPerson: Map<string, number>): string {
  const most = Math.max(0, ...byPerson.values());

  if (!most) return '';

  return `${[...byPerson].flatMap(([who, n]) => (n === most ? [who] : [])).sort((a, b) => a.localeCompare(b)).join(', ')} (${most})`;
}

export function monthTotals(s: TerminalState, date: ISODate): MonthTotals {
  const month = date.slice(0, 7);
  const days = daysOf(s).filter((d) => d.date.startsWith(month));
  const tasks = days.flatMap((d) => d.tasks);
  const listings = new Map<string, number>();
  const inquiries = new Map<string, number>();

  for (const t of tasks) {
    if (t.listings) listings.set(t.who, (listings.get(t.who) ?? 0) + t.listings);

    if (t.inquiries) inquiries.set(t.who, (inquiries.get(t.who) ?? 0) + t.inquiries);
  }

  return {
    tasks: tasks.length, listings: tasks.reduce((n, t) => n + t.listings, 0), inquiries: tasks.reduce((n, t) => n + t.inquiries, 0),
    topLister: top(listings), topInquirer: top(inquiries), days: days.map((d) => d.date),
  };
}

/** The sentence under the title: who is logged today, and the month's listings and inquiries. */
export function progressLine(s: TerminalState, ctx: Ctx): string {
  const t = today(ctx);
  const on = peopleOf(dayOf(s, t)).length;
  const m = monthTotals(s, t);

  if (!m.tasks && !on) return 'Nothing logged this month yet. Add the interns present today, then what each one does.';

  return `${on ? `${count(on, 'intern')} logged today` : 'Nobody logged today yet'}; ${count(m.listings, 'listing')} and ${count(m.inquiries, 'inquiry', 'inquiries')} found in ${monthLabel(t)}.`;
}

export const progressStat = (s: TerminalState, ctx: Ctx): [string, string] => ['Logged today', String(peopleOf(dayOf(s, today(ctx))).length)];

export function progressFigure(s: TerminalState, ctx: Ctx): Figure {
  const m = monthTotals(s, today(ctx));

  return { label: 'Listings this month', value: String(m.listings), caption: `${count(m.inquiries, 'inquiry', 'inquiries')}${m.topLister ? ` · most by ${m.topLister}` : ''}` };
}

// ---------- the progress report ----------

export const SCOPES = [{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week (Mon–Fri)' }, { value: 'month', label: 'Month' }] as const;

export type Scope = (typeof SCOPES)[number]['value'];

export interface ReportPeriod {
  scope: Scope;
  from: ISODate;
  to: ISODate;
  /** "Thursday, Dec 10, 2026", "Dec 7–11, 2026", "December 2026". */
  label: string;
}

/** The day, the Monday-to-Friday week, or the month a date falls in. */
export function reportPeriod(date: ISODate, scope: Scope): ReportPeriod {
  if (scope === 'day') return { scope, from: date, to: date, label: dayLabel(date) };

  if (scope === 'week') {
    const from = mondayOf(date);
    const to = addDays(from, 4);
    const [fy, fm, fd] = [from.slice(0, 4), Number(from.slice(5, 7)), Number(from.slice(8))];
    const [ty, tm, td] = [to.slice(0, 4), Number(to.slice(5, 7)), Number(to.slice(8))];
    const short = (m: number) => MONTHS[m - 1].slice(0, 3);
    const label = fy !== ty ? `${shortDate(from)} – ${shortDate(to)}` : fm !== tm ? `${short(fm)} ${fd} – ${short(tm)} ${td}, ${ty}` : `${short(fm)} ${fd}–${td}, ${ty}`;

    return { scope, from, to, label };
  }

  const from = `${date.slice(0, 7)}-01`;
  const [y, m] = [Number(date.slice(0, 4)), Number(date.slice(5, 7))];
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const to = addDays(next, -1);

  return { scope, from, to, label: monthLabel(date) };
}

export interface Report {
  period: ReportPeriod;
  days: { date: ISODate; people: PersonDay[] }[];
  tasks: number;
}

export function reportOf(s: TerminalState, period: ReportPeriod): Report {
  const days = daysOf(s).filter((d) => d.date >= period.from && d.date <= period.to).map((d) => ({ date: d.date, people: peopleOf(d) }));

  return { period, days, tasks: days.reduce((n, d) => n + d.people.reduce((m, p) => m + p.tasks.length, 0), 0) };
}

/** "Daily progress report December 2026.pdf". */
export const reportFile = (p: ReportPeriod) => `Daily progress report ${p.label.replace(/^\w+, /, '')}.pdf`;
