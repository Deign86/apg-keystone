import {
  DASH, count, datesBetween, isISODate, isJsonObject, isWeekday, jsonNumber, jsonObjects, jsonText, KeystoneError, logged,
  mondayOf, moduleData, nameOf, recordOf, recordsOf, shortDate, today, withModuleData, type AttendanceTally, type Change,
  type Ctx, type DayNote, type EmployeeAttendance, type Figure, type Finding, type ISODate, type JsonObject, type JsonValue,
  type RecordDocuments, type Reference, type TerminalState,
} from '@keystone/core';

// Employee timekeeping: who came in when, and what that means for the day. Employees only (directory records of type
// Employee). A day counts as Alpha Premier Attendance counts an intern's (its docs/payroll-policy.md, docs/adr/0090):
// late and undertime by the started hour, with one 15-minute grace a week. Each day is a document of its own
// (dayDocuments), so two computers timing people in at once never save over each other.

/** This module's id, written once: its route, its ModuleDef.id and its key under state.ext. */
export const ID = 'timekeeping';
export const TAG = 'DTR';

/** The office day: 8:00 AM to 5:00 PM, Monday to Friday, with 12:00 to 1:00 PM unpaid for lunch. In minutes. */
const SHIFT = { start: 8 * 60, end: 17 * 60, lunchStart: 12 * 60, lunchEnd: 13 * 60 } as const;
const DAY_MINUTES = SHIFT.end - SHIFT.start - (SHIFT.lunchEnd - SHIFT.lunchStart);

/** Each employee may arrive up to 15 minutes late once a week (Monday to Sunday) and still be on time. */
const WEEKLY_GRACE = 15;

/** A time-out from 6:00 PM on is flagged: staying is not overtime until it is approved. */
const LATE_OUT = 18 * 60;

/** A day of this many paid minutes or fewer is a half day. */
const HALF_DAY = 4 * 60;

export const HOLIDAY_KINDS = ['Regular', 'Special'] as const;

export type HolidayKind = (typeof HOLIDAY_KINDS)[number];

export type Holiday = { date: ISODate; name: string; kind: HolidayKind };

/** How a day was recorded: the employee's own ID card, someone timing them in for them, or HR adding it afterwards. */
const SOURCES = ['Card', 'Assisted', 'Added by hand'] as const;

type Source = (typeof SOURCES)[number];

/** Why someone is timed in or out without their card. */
export const ASSIST_REASONS = ['Forgot ID card', 'Defective ID card', 'No ID card yet', 'Other'] as const;

/**
 * One employee's day. Times are 24-hour "HH:mm"; "" when not recorded. `ot` is approved overtime in hours. A day HR
 * cleared stays, with nothing on it, and counts as none. `via`, `by` and `why` say how it was recorded, by whom, and
 * why without the card; days from before cards have none.
 */
export type TimeDay = { emp: string; date: ISODate; in: string; out: string; ot: number; note: string; via?: Source; by?: string; why?: string };

/** The card an employee taps: the number a reader types for it. */
export type Card = { emp: string; card: string };

export type TimekeepingData = { days: TimeDay[]; holidays: Holiday[]; cards: Card[] };

// ---------- reading and writing the saved data ----------

/** Each day as a document of its own (docs/adr/0090), named by its employee and date. */
export const dayDocuments: RecordDocuments = { collection: 'dtr', list: 'records', key: 'id', fields: [] };

const keyOf = (d: Pick<TimeDay, 'emp' | 'date'>) => `${d.emp} ${d.date}`;

function dayOf(d: JsonObject): TimeDay {
  const day: TimeDay = { emp: jsonText(d.emp), date: jsonText(d.date), in: jsonText(d.in), out: jsonText(d.out), ot: Math.max(0, jsonNumber(d.ot)), note: jsonText(d.note) };
  const via = SOURCES.find((x) => x === d.via);
  const by = jsonText(d.by);
  const why = jsonText(d.why);

  if (via) day.via = via;

  if (by) day.by = by;

  if (why) day.why = why;

  return day;
}

const daysIn = (v: JsonValue | undefined) => jsonObjects(v).map(dayOf).filter((d) => d.emp && isISODate(d.date));

/**
 * What timekeeping has saved, checked field by field; anything unreadable is left out. Days saved before each had a
 * document of its own are under `days`; the next save moves them.
 */
export function dataOf(s: TerminalState): TimekeepingData {
  const raw = moduleData(s, ID);

  if (!isJsonObject(raw)) return { days: [], holidays: [], cards: [] };
  const records = daysIn(raw.records);
  const moved = new Set(records.map(keyOf));

  return {
    days: [...daysIn(raw.days).filter((d) => !moved.has(keyOf(d))), ...records],
    holidays: jsonObjects(raw.holidays)
      .map((h): Holiday => ({ date: jsonText(h.date), name: jsonText(h.name), kind: h.kind === 'Regular' ? 'Regular' : 'Special' }))
      .filter((h) => isISODate(h.date)),
    cards: jsonObjects(raw.cards).map((c) => ({ emp: jsonText(c.emp), card: jsonText(c.card) })).filter((c) => c.emp && c.card),
  };
}

const saved = (s: TerminalState, data: TimekeepingData) => withModuleData(s, ID, {
  days: [], holidays: data.holidays, cards: data.cards, records: data.days.map((d) => ({ id: keyOf(d), ...d })),
});

/** Whether there is anything on a day; one HR cleared has nothing. */
const recorded = (d: TimeDay) => !!(d.in || d.out || d.ot || d.note);

const dayFor = (data: TimekeepingData, emp: string, date: ISODate) => data.days.find((d) => d.emp === emp && d.date === date);

/** The day put where it was, or last: a day keeps its place, so saving one never rewrites the others' documents. */
function upsert(days: TimeDay[], day: TimeDay): TimeDay[] {
  const at = days.findIndex((d) => keyOf(d) === keyOf(day));

  return at < 0 ? [...days, day] : days.map((d, i) => (i === at ? day : d));
}

/** A recorded day, and a registered card, name their employee by directory code; that record is kept. */
export const refersTo: Reference = {
  tag: TAG,
  codes: (s) => {
    const data = dataOf(s);

    return [...data.days.filter(recorded).map((d) => d.emp), ...data.cards.map((c) => c.emp)];
  },
};

// ---------- clock times ----------

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

const isTime = (t: string) => TIME.test(t);

/** "08:15" → 495 minutes after midnight. */
const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** The local clock time of an instant, "08:15". */
const timeOf = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; // taste-skill-ignore: a clock time

/** "08:15" → "8:15 AM"; "" → "—". */
export function clock12(t: string): string {
  if (!isTime(t)) return DASH;
  const h = Number(t.slice(0, 2));

  return `${h % 12 === 0 ? 12 : h % 12}:${t.slice(3, 5)} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "75" → "1 hr 15 min". */
export function duration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;

  return [h ? `${h} hr` : '', m || !h ? `${m} min` : ''].filter(Boolean).join(' ');
}

// ---------- what a day means ----------

export type DayStatus = 'On time' | 'Grace' | 'Late' | 'Half day' | 'No time-out' | 'Absent' | 'Holiday' | 'Rest day' | 'Not in yet' | 'Upcoming';

/** What a working day with a time in counts as. */
interface Counted {
  /** Minutes late as they arrived, after the weekly grace. */
  late: number;
  /** What the late arrival costs, in hours: each started one. */
  lateHours: number;
  /** What leaving early, or coming in for the afternoon, costs, in hours: each started one not already charged as late. */
  undertimeHours: number;
  /** Four paid hours or fewer, or an arrival from noon. */
  half: boolean;
  /** The week's grace was used on this day. */
  grace: boolean;
}

export interface DayResult extends Counted {
  date: ISODate;
  record?: TimeDay;
  holiday?: Holiday;
  /** A working day on the schedule (Monday to Friday), holiday or not. */
  scheduled: boolean;
  status: DayStatus;
  /** A past day timed in but never timed out. It is not paid until HR adds the time out. */
  open: boolean;
  /** Timed out from 6:00 PM on. Paid to 5:00 PM, unless overtime was approved. */
  lateOut: boolean;
}

const cameIn = (r?: TimeDay) => !!r && isTime(r.in);
const wentOut = (r?: TimeDay) => !!r && isTime(r.out);

/** Paid minutes from one time to another: none before 8:00 AM, over lunch, or after 5:00 PM. */
function paidMinutes(from: number, to: number): number {
  const start = Math.max(from, SHIFT.start);
  const end = Math.min(to, SHIFT.end);
  const lunch = Math.max(0, Math.min(end, SHIFT.lunchEnd) - Math.max(start, SHIFT.lunchStart));

  return Math.max(0, end - start - lunch);
}

/** Hours, each started one counted whole. */
const startedHours = (minutes: number) => Math.ceil(Math.max(0, minutes) / 60);

/**
 * Counts a working day. An arrival after 8:00 and before noon is late by each started hour from 8:00, unless the week's
 * grace covers it. The rest of the eight hours not worked is undertime, by each started hour, measured from where the
 * late hours end, so no hour is charged twice. Without a time out there is no undertime to count yet.
 */
function counted(inAt: number, outAt: number | null, graceLeft: boolean): Counted {
  const after = inAt < SHIFT.lunchStart ? Math.max(0, inAt - SHIFT.start) : 0;
  const grace = graceLeft && after > 0 && after <= WEEKLY_GRACE;
  const late = grace ? 0 : after;
  const lateHours = startedHours(late);
  const start = grace ? SHIFT.start : inAt;
  const afternoon = inAt >= SHIFT.lunchStart;

  if (outAt === null) return { late, lateHours, grace, undertimeHours: 0, half: afternoon };
  const rest = paidMinutes(Math.max(start, SHIFT.start + lateHours * 60), outAt);

  return { late, lateHours, grace, undertimeHours: startedHours(DAY_MINUTES - lateHours * 60 - rest), half: afternoon || paidMinutes(start, outAt) <= HALF_DAY };
}

const NOTHING: Counted = { late: 0, lateHours: 0, undertimeHours: 0, half: false, grace: false };

/**
 * One employee's days from one date to another, in order. The weekly grace is counted from the Monday of the first
 * week, so a grace used on a Tuesday is spent for the Thursday a cut-off starts on.
 */
export function daysOf(s: TerminalState, emp: string, from: ISODate, to: ISODate, ctx: Ctx): DayResult[] {
  const data = dataOf(s);
  const t = today(ctx);
  const records = new Map(data.days.filter((d) => d.emp === emp && recorded(d)).map((d) => [d.date, d]));
  const holidays = new Map(data.holidays.map((h) => [h.date, h]));
  const graceUsed = new Set<ISODate>();
  const out: DayResult[] = [];

  for (const date of datesBetween(mondayOf(from), to)) {
    const record = records.get(date);
    const holiday = holidays.get(date);
    const scheduled = isWeekday(date);
    let day: DayResult = { ...NOTHING, date, record, holiday, scheduled, status: 'Rest day', open: false, lateOut: false };

    if (!record || !cameIn(record)) {
      if (scheduled) day.status = holiday ? 'Holiday' : date > t ? 'Upcoming' : date === t ? 'Not in yet' : 'Absent';
    } else {
      const outAt = wentOut(record) ? minutesOf(record.out) : null;

      day = { ...day, open: outAt === null && date < t, lateOut: outAt !== null && outAt >= LATE_OUT };

      if (scheduled) {
        const week = mondayOf(date);

        day = { ...day, ...counted(minutesOf(record.in), outAt, !graceUsed.has(week)) };

        if (day.grace) graceUsed.add(week);
        day.status = day.open ? 'No time-out' : day.half ? 'Half day' : day.grace ? 'Grace' : day.late ? 'Late' : 'On time';
      }
    }

    if (date >= from) out.push(day);
  }

  return out;
}

const hours = (n: number) => count(n, 'hour');

/** Why a day costs what it does, a note for each reason, for the payroll's breakdown. */
function notesOf(d: DayResult): DayNote[] {
  const came = d.record?.in ? `in ${clock12(d.record.in)}${d.record.out ? `, out ${clock12(d.record.out)}` : ''}` : '';
  const says = (kind: DayNote['kind'], minutes: number, text: string): DayNote => ({ date: d.date, kind, minutes, text });

  if (d.status === 'Absent') return [says('Absent', DAY_MINUTES, 'No time in')];

  if (d.open) return [says('No time-out', DAY_MINUTES, `Timed ${came} and never out, so not paid until the time out is added`)];

  if (!wentOut(d.record)) return [];

  return [
    ...(d.grace ? [says('Grace', 0, `This week's 15-minute grace: ${came}`)] : []),
    ...(d.lateHours ? [says('Late', d.lateHours * 60, `${hours(d.lateHours)} charged: ${came}`)] : []),
    ...(d.undertimeHours ? [says(d.half ? 'Half day' : 'Undertime', d.undertimeHours * 60, `${hours(d.undertimeHours)} short: ${came}`)] : []),
  ];
}

/**
 * The days counted for payroll, not yet priced: what timekeeping offers other parts as a service. A day counts once it
 * is timed out; a past day never timed out counts as an absence until HR adds the time out.
 */
export function tally(s: TerminalState, emp: string, from: ISODate, to: ISODate, ctx: Ctx): AttendanceTally {
  const all = daysOf(s, emp, from, to, ctx);
  const days = all.filter((d) => d.scheduled);
  const done = days.filter((d) => cameIn(d.record) && wentOut(d.record));
  const minutes = (of: (d: DayResult) => number) => done.reduce((m, d) => m + of(d) * 60, 0);
  const late = minutes((d) => d.lateHours);

  return {
    scheduled: days.length,
    worked: done.length,
    halfDays: done.filter((d) => d.half).length,
    absent: days.filter((d) => d.status === 'Absent' || d.open).length,
    regularHolidaysOff: days.filter((d) => !cameIn(d.record) && d.holiday?.kind === 'Regular' && d.date <= today(ctx)).length,
    specialHolidaysWorked: done.filter((d) => d.holiday?.kind === 'Special').length,
    regularHolidaysWorked: done.filter((d) => d.holiday?.kind === 'Regular').length,
    shortMinutes: late + minutes((d) => (d.half ? 0 : d.undertimeHours)),
    // Approved overtime counts on any day, rest days included.
    overtimeHours: all.reduce((h, d) => h + (d.record?.ot ?? 0), 0),
    dayMinutes: DAY_MINUTES,
    lateMinutes: late,
    halfDayMinutes: minutes((d) => (d.half ? d.undertimeHours : 0)),
    notes: days.flatMap(notesOf),
  };
}

export const employeeAttendance: EmployeeAttendance = { tally };

// ---------- clocking in and out ----------

function employee(s: TerminalState, emp: string) {
  const e = recordOf(s, emp);

  if (!e || e.type !== 'Employee') throw new KeystoneError('Pick an employee from the directory.', 'emp');

  return e;
}

/** How someone is timed: with their own card, or by whoever is at the computer, who says why. */
export type How = { via: 'Card' } | { via: 'Assisted'; why: string };

/** What a day keeps of how it was timed. */
function madeBy(how: How, ctx: Ctx): Pick<TimeDay, 'via' | 'by' | 'why'> {
  if (how.via === 'Card') return { via: 'Card' };
  const why = how.why.trim();

  if (!why) throw new KeystoneError('Say why they are timed without their ID card.', 'why');

  return ctx.who ? { via: 'Assisted', why, by: ctx.who.name } : { via: 'Assisted', why };
}

/** The same in the log: " (assisted: Forgot ID card)". */
const assisted = (how: How) => (how.via === 'Assisted' ? ` (assisted: ${how.why.trim()})` : '');

const lateness = (r: DayResult) => (r.grace ? ', within this week\'s grace' : r.late ? `, ${duration(r.late)} late` : '');

export function timeIn(s: TerminalState, emp: string, how: How, ctx: Ctx): Change<TimeDay> {
  const e = employee(s, emp);
  const date = today(ctx);
  const data = dataOf(s);
  const existing = dayFor(data, emp, date);

  if (cameIn(existing)) throw new KeystoneError(`${e.name} already timed in at ${clock12(existing?.in ?? '')}.`);
  const day: TimeDay = { emp, date, in: timeOf(ctx.now()), out: '', ot: existing?.ot ?? 0, note: existing?.note ?? '', ...madeBy(how, ctx) };
  const next = saved(s, { ...data, days: upsert(data.days, day) });
  const [result] = daysOf(next, emp, date, date, ctx);
  const line = `${e.name} timed in at ${clock12(day.in)}${lateness(result)}`;

  return { state: logged(next, TAG, `${line}${assisted(how)}.`, ctx), record: day, message: `${line}.` };
}

export function timeOut(s: TerminalState, emp: string, how: How, ctx: Ctx): Change<TimeDay> {
  const e = employee(s, emp);
  const data = dataOf(s);
  const existing = dayFor(data, emp, today(ctx));

  if (!existing || !cameIn(existing)) throw new KeystoneError(`${e.name} has not timed in today.`);

  if (wentOut(existing)) throw new KeystoneError(`${e.name} already timed out at ${clock12(existing.out)}.`);
  const out = timeOf(ctx.now());

  if (minutesOf(out) <= minutesOf(existing.in)) throw new KeystoneError(`${e.name} timed in at ${clock12(existing.in)}; time out after that.`);
  const made = madeBy(how, ctx);
  // A day assisted on the way in stays marked so when its employee's card times them out.
  const day: TimeDay = made.via === 'Card' && existing.via ? { ...existing, out } : { ...existing, out, ...made };
  const line = `${e.name} timed out at ${clock12(out)}`;

  return { state: logged(saved(s, { ...data, days: upsert(data.days, day) }), TAG, `${line}${assisted(how)}.`, ctx), record: day, message: `${line}.` };
}

// ---------- ID cards ----------

/** A card's number as a reader types it, without the spaces and case that differ between readers. */
const cardNumber = (typed: string) => typed.replace(/\s+/g, '').toUpperCase();

export const hasCard = (s: TerminalState, emp: string) => dataOf(s).cards.some((c) => c.emp === emp);

/** A card held to the reader: times its employee in, or out once they are in. */
export function tapCard(s: TerminalState, typed: string, ctx: Ctx): Change<TimeDay> {
  const card = cardNumber(typed);
  const data = dataOf(s);

  if (!card) throw new KeystoneError('Tap an ID card on the reader.', 'card');
  const owner = data.cards.find((c) => c.card === card);

  if (!owner) throw new KeystoneError('This card is not registered to an employee.', 'card');

  return cameIn(dayFor(data, owner.emp, today(ctx))) ? timeOut(s, owner.emp, { via: 'Card' }, ctx) : timeIn(s, owner.emp, { via: 'Card' }, ctx);
}

/** Registers the card an employee taps, in place of any they had. The log never says its number. */
export function setCard(s: TerminalState, emp: string, typed: string, ctx: Ctx): Change<Card> {
  const e = employee(s, emp);
  const card = cardNumber(typed);
  const data = dataOf(s);

  if (!card) throw new KeystoneError('Tap the card on the reader, or type its number.', 'card');
  const taken = data.cards.find((c) => c.card === card && c.emp !== emp);

  if (taken) throw new KeystoneError(`This card is already ${nameOf(s, taken.emp)}'s.`, 'card');
  const line = `ID card registered for ${e.name}.`;

  return { state: logged(saved(s, { ...data, cards: [...data.cards.filter((c) => c.emp !== emp), { emp, card }] }), TAG, line, ctx), record: { emp, card }, message: line };
}

/** Takes an employee's card away, so it times nobody in: a lost one, or someone who left. */
export function removeCard(s: TerminalState, emp: string, ctx: Ctx): Change<Card> {
  const data = dataOf(s);
  const had = data.cards.find((c) => c.emp === emp);
  const name = nameOf(s, emp);

  if (!had) throw new KeystoneError(`${name} has no ID card registered.`);
  const line = `ID card taken off ${name}.`;

  return { state: logged(saved(s, { ...data, cards: data.cards.filter((c) => c.emp !== emp) }), TAG, line, ctx), record: had, message: line };
}

// ---------- correcting a day ----------

export interface DayDraft { emp: string; date: ISODate; in: string; out: string; ot: string; note: string }

export function dayDraftOf(s: TerminalState, emp: string, date: ISODate): DayDraft {
  const d = dayFor(dataOf(s), emp, date);

  return { emp, date, in: d?.in ?? '', out: d?.out ?? '', ot: d?.ot ? String(d.ot) : '', note: d?.note ?? '' };
}

/** Empties a day: everything recorded on it goes, and it counts as if nobody came. */
export function clearDay(s: TerminalState, emp: string, date: ISODate, ctx: Ctx): Change<TimeDay> {
  const e = employee(s, emp);
  const data = dataOf(s);
  const was = dayFor(data, emp, date);
  const line = `${shortDate(date)} cleared for ${e.name}.`;

  if (!was || !recorded(was)) throw new KeystoneError(`${e.name} has nothing recorded on ${shortDate(date)}.`);
  const day: TimeDay = { emp, date, in: '', out: '', ot: 0, note: '' };

  return { state: logged(saved(s, { ...data, days: upsert(data.days, day) }), TAG, line, ctx), record: day, message: line };
}

/** Saves a day as HR corrects it: a forgotten time-in or time-out, approved overtime, a note. Empty clears the day. */
export function saveDay(s: TerminalState, d: DayDraft, ctx: Ctx): Change<TimeDay> {
  const e = employee(s, d.emp);

  if (!isISODate(d.date)) throw new KeystoneError('Enter the date to correct.', 'date');

  if (d.date > today(ctx)) throw new KeystoneError(`${shortDate(d.date)} has not come yet.`, 'date');
  const tin = d.in.trim();
  const tout = d.out.trim();
  const ot = d.ot.trim() === '' ? 0 : Number(d.ot);
  const remark = d.note.trim();

  if (tin && !isTime(tin)) throw new KeystoneError('Enter the time in as hours and minutes, like 08:00.', 'in');

  if (tout && !isTime(tout)) throw new KeystoneError('Enter the time out as hours and minutes, like 17:00.', 'out');

  if (tout && !tin) throw new KeystoneError('Enter the time in as well as the time out.', 'in');

  if (tin && tout && minutesOf(tout) <= minutesOf(tin)) throw new KeystoneError('The time out must be after the time in.', 'out');

  if (!Number.isFinite(ot) || ot < 0 || ot > 16) throw new KeystoneError('Enter overtime as hours, from 0 to 16.', 'ot');

  if (!tin && !ot && !remark) return clearDay(s, d.emp, d.date, ctx);

  const data = dataOf(s);
  const when = shortDate(d.date);
  const was = dayFor(data, d.emp, d.date);
  const day: TimeDay = { emp: d.emp, date: d.date, in: tin, out: tout, ot, note: remark };

  if (tin && !cameIn(was)) {
    // A day nobody timed in on is added on someone's word, so it says why, and by whom.
    if (!remark) throw new KeystoneError(`Say in the note why ${when} is added by hand.`, 'note');
    day.via = 'Added by hand';

    if (ctx.who) day.by = ctx.who.name;
  } else {
    // A correction keeps how the day was first recorded.
    if (was?.via) day.via = was.via;

    if (was?.by) day.by = was.by;

    if (was?.why) day.why = was.why;
  }

  const times = tin ? `in ${clock12(tin)}${tout ? `, out ${clock12(tout)}` : ''}` : 'no time in';
  const extra = ot ? `, ${ot} hr overtime` : '';

  return {
    state: logged(saved(s, { ...data, days: upsert(data.days, day) }), TAG, `${when} for ${e.name} corrected: ${times}${extra}.`, ctx),
    record: day, message: `${when} saved for ${e.name}.`,
  };
}

// ---------- holidays ----------

export interface HolidayDraft { date: ISODate; name: string; kind: HolidayKind }

export const newHoliday = (ctx: Ctx): HolidayDraft => ({ date: today(ctx), name: '', kind: 'Regular' });

export function saveHoliday(s: TerminalState, h: HolidayDraft, ctx: Ctx): Change<Holiday> {
  const name = h.name.trim();

  if (!isISODate(h.date)) throw new KeystoneError('Enter the holiday\'s date.', 'date');

  if (!name) throw new KeystoneError('Enter the holiday\'s name.', 'name');
  const data = dataOf(s);
  const holiday: Holiday = { date: h.date, name, kind: h.kind };
  const holidays = [...data.holidays.filter((x) => x.date !== h.date), holiday].sort((a, b) => a.date.localeCompare(b.date));
  const line = `${shortDate(h.date)} set as a ${h.kind.toLowerCase()} holiday: ${name}.`;

  return { state: logged(saved(s, { ...data, holidays }), TAG, line, ctx), record: holiday, message: line };
}

export function removeHoliday(s: TerminalState, date: ISODate, ctx: Ctx): Change<Holiday> {
  const data = dataOf(s);
  const h = data.holidays.find((x) => x.date === date);

  if (!h) throw new KeystoneError(`${shortDate(date)} is not a holiday.`);
  const line = `${shortDate(date)} is no longer a holiday.`;

  return { state: logged(saved(s, { ...data, holidays: data.holidays.filter((x) => x.date !== date) }), TAG, line, ctx), record: h, message: line };
}

// ---------- one date's attendance, and what timekeeping tells Overview and Home ----------

export interface BoardRow { emp: string; name: string; position: string; day: DayResult }

/** Every employee in the directory with their day on a date: today, unless another is asked for. */
export function boardOf(s: TerminalState, ctx: Ctx, date: ISODate = today(ctx)): BoardRow[] {
  return recordsOf(s, 'Employee').map((e) => ({ emp: e.code, name: e.name, position: e.detail, day: daysOf(s, e.code, date, date, ctx)[0] }));
}

/** What a date's attendance can be narrowed to, and which rows each keeps. */
const SHOWN = {
  Everyone: () => true,
  'In the office': (d) => cameIn(d.record) && !wentOut(d.record) && !d.open,
  'Timed out': (d) => wentOut(d.record),
  Late: (d) => d.late > 0,
  'Half day': (d) => d.half,
  Assisted: (d) => d.record?.via === 'Assisted',
  'Added by hand': (d) => d.record?.via === 'Added by hand',
  'No time-out': (d) => d.open,
  'Not in': (d) => !cameIn(d.record),
} satisfies Record<string, (d: DayResult) => boolean>;

export type Show = keyof typeof SHOWN;

// SAFETY: SHOWN is a literal in this file, so its keys are exactly the names of Show.
export const SHOWS = Object.keys(SHOWN) as Show[];

/** A date's rows of one kind, and of names or positions holding what was typed. */
export function narrowed(rows: BoardRow[], show: Show, find = ''): BoardRow[] {
  const typed = find.trim().toLowerCase();

  return rows.filter((r) => SHOWN[show](r.day) && `${r.name} ${r.position}`.toLowerCase().includes(typed));
}

/** What else is worth knowing about a day: its holiday, what is charged, how it was recorded, the note. */
export function remarksOf(d: DayResult): string {
  const by = d.record?.by ? ` by ${d.record.by}` : '';

  return [
    d.holiday ? `${d.holiday.name} (${d.holiday.kind.toLowerCase()} holiday)` : '',
    d.lateHours ? `${hours(d.lateHours)} late charged` : '',
    d.undertimeHours ? `${hours(d.undertimeHours)} undertime` : '',
    d.grace && d.status !== 'Grace' ? 'This week\'s grace used' : '',
    d.lateOut ? 'Out after 6:00 PM' : '',
    d.record?.via === 'Assisted' ? `Assisted${by}: ${d.record.why ?? ''}` : '',
    d.record?.via === 'Added by hand' ? `Added by hand${by}` : '',
    d.record?.note ?? '',
  ].filter(Boolean).join(' · ');
}

/** A cell of a CSV file. One a spreadsheet would run as a formula is kept as text. */
const csvCell = (text: string) => `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;

/** A date's attendance as a CSV file: a line for each row given. */
export function attendanceCsv(rows: BoardRow[]): string {
  const lines = rows.map(({ emp, name, position, day }) => [emp, name, position, day.date, day.record?.in ?? '', day.record?.out ?? '', day.status, day.record?.via ?? '', remarksOf(day)]);

  return [['Code', 'Employee', 'Position', 'Date', 'Time in', 'Time out', 'Status', 'Recorded', 'Remarks'], ...lines].map((l) => l.map(csvCell).join(',')).join('\r\n');
}

export const inToday = (rows: BoardRow[]) => rows.filter((r) => cameIn(r.day.record));

/** Past days timed in but never timed out, newest first: each needs a correction before payroll. */
export function missingTimeOuts(s: TerminalState, ctx: Ctx) {
  const t = today(ctx);

  return dataOf(s).days
    .filter((d) => cameIn(d) && !wentOut(d) && d.date < t)
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function timekeepingStat(s: TerminalState, ctx: Ctx): [string, string] {
  const rows = boardOf(s, ctx);

  return ['In today', `${inToday(rows).length} of ${rows.length}`];
}

export function timekeepingFigure(s: TerminalState, ctx: Ctx): Figure {
  const rows = boardOf(s, ctx);

  return { label: 'Employees in today', value: `${inToday(rows).length} of ${rows.length}`, caption: `${narrowed(rows, 'Late').length} late` };
}

export function timekeepingFinding(s: TerminalState, ctx: Ctx): Finding | null {
  const open = missingTimeOuts(s, ctx);

  if (!open.length) return null;
  const first = open[0];
  const more = open.length > 1 ? ` ${count(open.length - 1, 'other day')} also ${open.length === 2 ? 'has' : 'have'} no time-out.` : '';

  return { priority: 8, text: `${nameOf(s, first.emp)} did not time out on ${shortDate(first.date)}.${more}` };
}
