import {
  addDays, count, datesBetween, isISODate, isJsonObject, isOwner, isWeekday, jsonObjects, jsonText, KeystoneError, logged, longDate, moduleData, newestFirst,
  nextNumber, shortDate, signatureOf, signerOf, stamp, companyOf, thisYear, today, weekdayOf, withModuleData,
  type Change, type Ctx, type Editing, type Finding, type ISODate, type JsonObject, type JsonValue, type MemberGrant, type RecordDocuments, type TerminalState,
  type Tone, type WaitingItem, type WorksAs,
} from '@keystone/core';
import { kindOfReason } from './reason-kind';

// Excuse Letters (docs/adr/0084): a member tells HR about an absence, theirs or a group's, in the company's Notice of
// Absence. Whoever the CEO makes an approver, or the CEO, approves it, returns it to be changed, or declines it. A reason
// can be medical, so a letter is read only by whoever it is about, whoever filed it, the approvers and the CEO:
// firestore.rules hold that, and the activity log, which every member reads, never says who is absent, when or why.

/** This module's id, written once: its route, its ModuleDef.id, its key under state.ext and its draft key. */
export const ID = 'excuses';
export const TAG = 'EL';

export const STATUSES = ['For Review', 'Approved', 'Returned', 'Declined', 'Withdrawn', 'On file'] as const;

export type Status = (typeof STATUSES)[number];

const TONES: Record<Status, Tone> = { 'For Review': 'warn', Approved: 'good', Returned: 'warn', Declined: 'bad', Withdrawn: 'neutral', 'On file': 'neutral' };

export const statusTone = (s: Status): Tone => TONES[s];

/** Picks the letter's wording, who it is addressed to and who notes it: the person's own, from their account (docs/adr/0103). */
export type Kind = WorksAs;

export type Span = 'full' | 'half' | 'multi';

export type Half = 'morning' | 'afternoon';

/** With the signature Company Details keeps for them, drawn on the form, or by hand on the printed letter. */
export type Signing = 'kept' | 'draw' | 'hand';

/** Someone on a letter: the first is whoever it is from. */
export type Person = {
  name: string;
  /** Printed under an employee's name. */
  position: string;
  /** Their signature as drawn, a PNG data URL. */
  signature?: string;
};

/** An answer to a letter: who gave it, when, and what they wrote. */
export type Answer = { by: string; uid: string; at: string; note?: string };

/** A name and a title, as a letter prints them. */
export type Officer = { name: string; title: string };

/** Who an employee's letter is addressed to, and how it greets them. */
export type Addressed = { to: Officer[]; greeting: string };

/** A department letters come from, and who signs its interns' letters besides whoever "Noted by" names: nobody while the name is blank. */
export type Department = Officer & { department: string };

/** A letter's original file, sent outside Keystone: a PDF or a photo, as a data URL. */
export type Original = { name: string; data: string };

/** Who letters are addressed to, and who notes them: set on the screen, never in the code (docs/adr/0018). */
export type Office = {
  /** Who interns' letters go to; employees' too, on one approved before docs/adr/0103. */
  to: Officer;
  /** "Dear Ma’am Carmela:" */
  greeting: string;
  /** Who employees' letters go to. Absent until it is set. */
  employee?: Addressed;
  noted: Record<Kind, Officer[]>;
  /** The departments to pick from, and who else signs each one's interns' letters (docs/adr/0106, 0107). Absent until one is set. */
  departments?: Department[];
};

export type Letter = {
  no: string;
  /** The day it was first sent, which the letter is dated; for one on file, the day it was sent outside Keystone. */
  date: ISODate;
  /** Everyone absent, whoever it is from first. */
  people: Person[];
  kind: Kind;
  department: string;
  span: Span;
  from: ISODate;
  /** The same day as `from`, but for several days. */
  to: ISODate;
  half?: Half;
  /** "8:00 AM to 12:00 PM", with half a day. */
  hours?: string;
  category: string;
  /** Finishes the letter's first sentence, or with a `body`, why in the writer's own words, for HR. */
  reason: string;
  /** The letter's own words, in place of the company's (docs/adr/0109): paragraphs between its greeting and its closing. */
  body?: string;
  signing: Signing;
  status: Status;
  /** Who filed it: the first person, or an approver for someone without an account. Absent where nobody signs in. */
  uid?: string;
  /** The accounts of the people on it, who read it. */
  uids?: string[];
  decision?: Answer;
  /** The last answer that returned it, once it was changed and sent again. */
  returned?: Answer;
  /** Signed by hand: when an approver got the paper copy, "yyyy-MM-dd HH:mm". */
  paperIn?: string;
  /** Approved since its signatories sign by hand (docs/adr/0107): no signature of theirs prints. */
  byHand?: true;
  /** Who it was addressed to and noted by when it was approved, so a later change never rewrites it. */
  office?: Office;
  /** On file (docs/adr/0103): the letter as it was sent outside Keystone. */
  original?: Original;
}

/** The most people one letter is for. */
export const MOST_PEOPLE = 6;
export const REASON_LEAST = 30;
export const REASON_MOST = 400;

/** The least a reason says when the letter has words of its own. */
export const REASON_SAID = 3;

/** The least and the most a letter's own words come to, and the most paragraphs they are in, so it stays one page. */
export const BODY_LEAST = 40;
export const BODY_MOST = 1200;
const PARAGRAPHS_MOST = 6;

/** How long after an absence a letter may still be sent, in days. */
const LATE_DAYS = 7;

/** The most weekdays one letter covers: about three months. */
const MOST_DAYS = 60;

/** The most people under "Noted by", so an employee's letter stays one page. */
export const MOST_NOTED = 4;

/** The most people an employee's letter is addressed to. */
export const MOST_TO = 3;

/** The most a letter's original file may come to, in characters of its data URL, so the letter fits one record in the cloud. */
export const ORIGINAL_MOST = 840_000;

/** The longest one drawn signature may be, so six of them fit one record in the cloud. */
const SIGNATURE_MOST = 100_000;

export const HALF_HOURS: Record<Half, string> = { morning: '8:00 AM to 12:00 PM', afternoon: '1:00 PM to 5:00 PM' };

/** What the CEO gives a member, in User Accounts, so they answer letters: `excuseApprover: true` on their member. */
export const APPROVER: MemberGrant = {
  field: 'excuseApprover',
  label: 'Excuse letters approver',
  as: 'an excuse letters approver',
  opens: 'everyone\'s excuse letters',
  asks: {
    give: (who) => `${who} will read everyone's excuse letters, their reasons too, and approve, return or decline them.`,
    take: (who) => `${who} will no longer read or answer other people's excuse letters. The answers they gave stay.`,
  },
};

/**
 * In the cloud each letter is its own document (keystone/apg/el/{no}). A member is sent only the letters they are on;
 * an approver and an owner, every one. firestore.rules hold the same line. Locally nothing changes.
 */
export const letterDocuments: RecordDocuments = {
  collection: 'el', list: 'letters', key: 'no', fields: ['status', 'uid', 'uids', 'decision'], readBy: 'uids', readByMany: true, readAllWith: APPROVER.field,
  // The interns' apps say who is excused and when (docs/adr/0088). Only of an approved letter, and never why.
  shares: {
    collection: 'excused',
    of: (record) => {
      const l = letterFrom(record);

      if (l.status !== 'Approved') return null;

      return { no: l.no, names: names(l), uids: l.uids ?? [], from: l.from, to: l.to || l.from, ...(l.half && { half: l.half }) };
    },
  },
};

// ---------- reading what is saved ----------

const oneOf = <T extends string>(all: readonly T[], v: JsonValue | undefined, or: T): T => all.find((x) => x === v) ?? or;

const KINDS: readonly Kind[] = ['intern', 'employee'];
const SPANS: readonly Span[] = ['full', 'half', 'multi'];
const SIGNINGS: readonly Signing[] = ['kept', 'draw', 'hand'];

/** A drawn signature, or nothing for anything else: only a picture drawn here ever reaches the paper. */
const drawnOf = (v: JsonValue | undefined) => (/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(jsonText(v)) ? jsonText(v) : '');

function answerOf(v: JsonValue | undefined): Answer | undefined {
  if (!isJsonObject(v)) return undefined;
  const note = jsonText(v.note);

  return { by: jsonText(v.by), uid: jsonText(v.uid), at: jsonText(v.at), ...(note && { note }) };
}

const officersOf = (v: JsonValue | undefined): Officer[] => jsonObjects(v).map((o) => ({ name: jsonText(o.name), title: jsonText(o.title) }));

function officeFrom(v: JsonValue | undefined): Office | undefined {
  if (!isJsonObject(v)) return undefined;
  const to = isJsonObject(v.to) ? v.to : {};
  const noted = isJsonObject(v.noted) ? v.noted : {};

  const employee = isJsonObject(v.employee) ? { to: officersOf(v.employee.to), greeting: jsonText(v.employee.greeting) } : undefined;
  const departments = jsonObjects(v.departments).map((d) => ({ department: jsonText(d.department), name: jsonText(d.name), title: jsonText(d.title) })).filter((d) => d.department);

  return {
    to: { name: jsonText(to.name), title: jsonText(to.title) }, greeting: jsonText(v.greeting), ...(employee?.to.length && { employee }),
    noted: { intern: officersOf(noted.intern), employee: officersOf(noted.employee) },
    ...(departments.length && { departments }),
  };
}

/** A kept original: only a PDF or a JPEG, so nothing else is ever opened as one. */
function originalOf(v: JsonValue | undefined): Original | undefined {
  if (!isJsonObject(v)) return undefined;
  const data = jsonText(v.data);

  return /^data:(application\/pdf|image\/jpeg);base64,/.test(data.slice(0, 40)) ? { name: jsonText(v.name), data } : undefined;
}

export const isPdf = (o: Original) => o.data.startsWith('data:application/pdf');

/**
 * A letter on file is kept as one For Review with `onFile` beside it (docs/adr/0103): the cloud's rules, which let a member
 * keep their own letter under that status only, then need no status of their own for it.
 */
function letterFrom(r: JsonObject): Letter {
  const l: Letter = {
    no: jsonText(r.no), date: jsonText(r.date),
    people: jsonObjects(r.people).map((p) => {
      const signature = drawnOf(p.signature);

      return { name: jsonText(p.name), position: jsonText(p.position), ...(signature && { signature }) };
    }),
    kind: oneOf(KINDS, r.kind, 'intern'), department: jsonText(r.department), span: oneOf(SPANS, r.span, 'full'), from: jsonText(r.from), to: jsonText(r.to),
    category: jsonText(r.category), reason: jsonText(r.reason), signing: oneOf(SIGNINGS, r.signing, 'hand'), status: oneOf(STATUSES, r.status, 'For Review'),
  };

  const decision = answerOf(r.decision);
  const returned = answerOf(r.returned);
  const office = officeFrom(r.office);
  const original = originalOf(r.original);
  const body = jsonText(r.body);

  if (r.onFile === true && l.status === 'For Review') l.status = 'On file';

  if (original) l.original = original;

  if (body) l.body = body;

  if (l.span === 'half') {
    l.half = r.half === 'afternoon' ? 'afternoon' : 'morning';
    l.hours = jsonText(r.hours);
  }

  if (jsonText(r.uid)) l.uid = jsonText(r.uid);

  if (Array.isArray(r.uids)) l.uids = r.uids.map(jsonText).filter(Boolean);

  if (decision) l.decision = decision;

  if (returned) l.returned = returned;

  if (jsonText(r.paperIn)) l.paperIn = jsonText(r.paperIn);

  if (r.byHand === true) l.byHand = true;

  if (office) l.office = office;

  return l;
}

/** The module's data as it is saved, or empty. */
const raw = (s: TerminalState): JsonObject => {
  const data = moduleData(s, ID);

  return isJsonObject(data) ? data : {};
};

/** The letters this person's Keystone holds, newest first: in the cloud, only those they may read. */
export const lettersOf = (s: TerminalState): Letter[] => newestFirst(jsonObjects(raw(s).letters).map(letterFrom));

export const letterOf = (s: TerminalState, no: string) => lettersOf(s).find((l) => l.no === no);

/** Who letters go to and who notes them, blank until HR sets it. */
export const officeOf = (s: TerminalState): Office => officeFrom(raw(s).office) ?? { to: { name: '', title: '' }, greeting: '', noted: { intern: [], employee: [] } };

/**
 * Who this letter is addressed to, by its kind: nobody yet for an employee's until Letter settings name them. One
 * already approved keeps whom it was approved with.
 */
export function addressedTo(l: Pick<Letter, 'kind' | 'office'>, now: Office): Addressed {
  const office = l.office ?? now;

  if (l.kind === 'employee' && (office.employee || !l.office)) return office.employee ?? { to: [], greeting: '' };

  return { to: office.to.name ? [office.to] : [], greeting: office.greeting };
}

/**
 * Who signs under "Noted by": on an intern's letter whoever is set for its department, then whoever notes every letter of its
 * kind, each once (docs/adr/0106, 0107). Nobody notes a letter they are on. An approved one keeps those it was approved with.
 */
export function signatoriesOf(l: Pick<Letter, 'kind' | 'department' | 'people' | 'office'>, now: Office): Officer[] {
  const { noted, departments } = l.office ?? now;

  // Approved before departments had signatories: as it was.
  if (!departments) return noted[l.kind];
  const theirs = departments.filter((d) => l.kind === 'intern' && d.name && nameKey(d.department) === nameKey(l.department)).map(({ name, title }) => ({ name, title }));
  const taken = new Set(names(l).map(nameKey));

  return [...theirs, ...noted[l.kind]].filter((o) => !taken.has(nameKey(o.name)) && taken.add(nameKey(o.name)));
}

/** The departments to pick from, each once: none until Letter settings name them, and then whoever writes a letter types theirs. */
export const departmentsOf = (office: Office): string[] => (office.departments ?? []).map((d) => d.department).filter((d, i, all) => all.findIndex((x) => nameKey(x) === nameKey(d)) === i);

/**
 * The state with one letter added or changed. Every other letter is kept exactly as it was read, so a save never
 * writes someone else's.
 */
function withLetter(s: TerminalState, l: Letter): TerminalState {
  const data = raw(s);
  const letters = jsonObjects(data.letters);
  const next: JsonObject = JSON.parse(JSON.stringify(l.status === 'On file' ? { ...l, status: 'For Review', onFile: true } : l));
  const known = letters.some((r) => r.no === l.no);

  return withModuleData(s, ID, { ...data, letters: known ? letters.map((r) => (r.no === l.no ? next : r)) : [...letters, next], ...(!known && { last: l.no }) });
}

/** The next number this year, after the last given out: "EL-2026-0004". A member does not see everyone's letters, so it is kept apart. */
export function nextLetterNo(s: TerminalState, ctx: Ctx): string {
  const year = `EL-${thisYear(ctx)}-`;

  return nextNumber([jsonText(raw(s).last), ...lettersOf(s).map((l) => l.no)].filter((no) => no.startsWith(year)), year);
}

// ---------- how a letter reads ----------

export const isGroup = (l: Pick<Letter, 'people'>) => l.people.length > 1;
export const names = (l: Pick<Letter, 'people'>) => l.people.map((p) => p.name).filter(Boolean);

/** "Bianca S. Torres and 2 others" */
export function whose(l: Pick<Letter, 'people'>): string {
  const others = l.people.length - 1;

  return `${l.people[0]?.name ?? ''}${others > 0 ? ` and ${others} ${others === 1 ? 'other' : 'others'}` : ''}`;
}

/** What they are, for a list: "Interns", or an employee's position. */
export const whatTheyAre = (l: Pick<Letter, 'people' | 'kind'>) =>
  (l.kind === 'intern' ? (isGroup(l) ? 'Interns' : 'Intern') : isGroup(l) ? 'Employees' : l.people[0]?.position || 'Employee');

type Days = Pick<Letter, 'span' | 'from' | 'to' | 'half'>;

/** The days a letter takes: the one it names, or the weekdays from one to the other. */
function daysTaken(l: Days): ISODate[] {
  if (!isISODate(l.from)) return [];

  if (l.span !== 'multi') return [l.from];

  // Never counts past what a letter may cover, whatever was typed.
  return isISODate(l.to) && l.to <= addDays(l.from, 370) ? datesBetween(l.from, l.to).filter(isWeekday) : [];
}

/** "Half a day", "1 day", "3 days" */
export const daysText = (l: Days) => (l.span === 'half' ? 'Half a day' : count(daysTaken(l).length, 'day'));

/** "Jan 4, 2027 to Jan 6, 2027", "Jan 5, 2027, afternoon" */
export const whenText = (l: Days) => (l.span === 'multi' ? `${shortDate(l.from)} to ${shortDate(l.to)}` : `${shortDate(l.from)}${l.span === 'half' ? `, ${l.half}` : ''}`);

/** The reason as a sentence of its own: "As we are required…" is said "We are required…". */
export function reasonText(l: Pick<Letter, 'reason'>): string {
  const said = l.reason.trim().replace(/^as\s+/i, '');

  // One on file may say why only in its original.
  if (!said) return 'In the original letter.';

  return said.charAt(0).toUpperCase() + said.slice(1) + (/[.!?]$/.test(said) ? '' : '.');
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "January 05, 2027": the company's letters pad the day. */
export const letterDate = (d: ISODate) => (isISODate(d) ? longDate(d).replace(/ (\d),/, ' 0$1,') : '');

const letterDay = (d: ISODate) => (isISODate(d) ? `${WEEKDAYS[weekdayOf(d)]}, ${letterDate(d)}` : '');

/** Words a reason may start with that read better in lower case in the middle of a sentence. */
const LOWERED = /^(As|Because|Since|Due|My|Our|We|The|A|An|There|This|That|It)\b/;

/** The letter's first paragraph in its parts: the request, the days (empty until picked), and the reason (empty until given). */
export function openingOf(l: Pick<Letter, 'kind' | 'people' | 'date' | 'reason' | 'hours'> & Days) {
  const we = isGroup(l) ? 'We are' : 'I am';
  const employee = l.kind === 'employee';
  const reason = l.reason.trim().replace(/\s+/g, ' ').replace(LOWERED, (w) => w.toLowerCase());
  const [from, to] = [letterDay(l.from), letterDay(l.to)];
  let when = '';

  if (l.span === 'half') when = from && `on the ${l.half} of ${from}${l.hours ? ` (${l.hours})` : ''}`;
  else if (l.span === 'multi') when = from && to && (employee ? `for ${daysText(l)}, from ${from} to ${to}` : `from ${from} to ${to} (${daysText(l)})`);
  else when = from && `${employee && l.from === addDays(l.date, 1) ? 'tomorrow, ' : 'on '}${from}`;

  return {
    asks: employee ? `${we} writing to respectfully request permission to be absent from work ` : `${we} respectfully requesting permission to take a leave of absence `,
    when: when && when + (employee ? ', ' : ' '),
    reason: reason && (/[.!?]$/.test(reason) ? reason : `${reason}.`),
  };
}

const WORDS: Record<Kind, { sorry: string; sorryAll: string; thanks: string; closing: string }> = {
  intern: {
    sorry: 'I kindly ask for your understanding and I apologize for any inconvenience my absence may cause. I will make sure to complete or properly coordinate my pending tasks before leaving.',
    sorryAll: 'We kindly ask for your understanding and we apologize for any inconvenience our absence may cause. We will make sure to complete or properly coordinate our pending tasks before leaving.',
    thanks: 'Thank you for your kind consideration.', closing: 'Respectfully,',
  },
  employee: {
    sorry: 'I kindly ask for your understanding regarding my unavailability on the said date. I apologize for any inconvenience my absence may cause. I will make sure to complete or properly coordinate my pending tasks before leaving.',
    sorryAll: 'We kindly ask for your understanding regarding our unavailability on the said date. We apologize for any inconvenience our absence may cause. We will make sure to complete or properly coordinate our pending tasks before leaving.',
    thanks: 'Thank you for your kind understanding and consideration.', closing: 'Very respectfully yours,',
  },
};

/** The rest of the letter's fixed words, as the company's 2026 Notice of Absence has them. */
export function wordsOf(l: Pick<Letter, 'kind' | 'people'>) {
  const { sorry, sorryAll, thanks, closing } = WORDS[l.kind];

  return { sorry: isGroup(l) ? sorryAll : sorry, thanks, closing };
}

// ---------- a letter in its own words (docs/adr/0109) ----------

/** Stands in a letter's own words for the days, until they are picked. */
export const DAYS_BLANK = '[the days]';

/** The days as a letter's own words say them: "on Monday, January 04, 2027". */
export const daysSaid = (l: Parameters<typeof openingOf>[0]) => openingOf(l).when.trim().replace(/^tomorrow, /, 'on ').replace(/,$/, '') || DAYS_BLANK;

/** The company's words for this letter, to start writing from. */
export function companyWords(l: Letter): string {
  const { asks, when, reason } = openingOf(l);
  const { sorry, thanks } = wordsOf(l);

  return [`${asks}${daysSaid(l)}${reason ? `${when.endsWith(', ') ? ',' : ''} ${reason}` : '.'}`, sorry, thanks].join('\n\n');
}

/** Claude's words with this letter's days where it left `mark` for them. */
export const withDays = (words: string, mark: string, l: Letter) => words.split(mark).join(daysSaid(l));

/** A letter's own words after its days changed: where they said the days before, they say these. Anything else is as written. */
export const movedDays = (body: string, before: Letter, after: Letter) => body.split(daysSaid(before)).join(daysSaid(after));

/** The paragraphs of a letter's own words: what a blank line parts. */
export const paragraphsOf = (body: string) => body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

/** What the letter's own words may have got wrong since they were written, for its writer to look at, or null. */
export function bodyDoubt(l: Letter): string | null {
  if (!l.body) return null;

  if (!l.body.includes(daysSaid(l))) return `The letter does not say “${daysSaid(l)}”. Check that its days are right.`;

  if (isGroup(l) && /\b(I|my)\b/.test(l.body)) return 'This letter is for a group, and it says “I” or “my”. Check its words.';

  if (!isGroup(l) && /\b(we|our)\b/i.test(l.body) && !/\bI\b/.test(l.body)) return 'This letter is for one person, and it says “we” or “our”. Check its words.';

  return null;
}

// ---------- who may do what ----------

/** Whether this person answers letters: the CEO, or whoever the CEO made an approver. */
export const approves = (ctx: Ctx) => isOwner(ctx.who) || !!ctx.who?.grants?.includes(APPROVER.field);

/** Whether this person changes who letters go to: whoever answers them, or whoever is there where nobody signs in. */
export const setsOffice = (ctx: Ctx) => !ctx.who || approves(ctx);

const filedBy = (l: Letter, ctx: Ctx) => !ctx.who || l.uid === ctx.who.uid;
const isOn = (l: Letter, ctx: Ctx) => !!ctx.who && !!l.uids?.includes(ctx.who.uid);

/** Why a letter can no longer be changed by this person, or null while they may change or withdraw it. */
export function letterLock(l: Letter, ctx: Ctx): string | null {
  if (l.status !== 'For Review' && l.status !== 'Returned' && l.status !== 'On file') return `${l.no} is ${l.status.toLowerCase()} and can no longer be changed.`;

  if (!filedBy(l, ctx)) return isOn(l, ctx) ? `Only whoever filed ${l.no} can change it.` : l.status === 'On file' ? `${l.no} is changed only by whoever saved it.` : `${l.no} is changed only by whoever filed it. Return it to ask for a change.`;

  return null;
}

/** Why this person cannot answer a letter, or null when they can. */
export function answerRefusal(l: Letter, ctx: Ctx): string | null {
  if (!ctx.who) return 'Letters are answered by HR, signed in to APG\'s records in the cloud. This copy of Keystone keeps its records on this computer, where nobody signs in.';

  if (!approves(ctx)) return 'HR answers this letter. The answer shows here once it is given.';

  if (l.status !== 'For Review') return `${l.no} is already ${l.status.toLowerCase()}.`;

  if (!isOwner(ctx.who) && isOn(l, ctx)) return `You are on ${l.no}, so another approver or the CEO answers it.`;

  return null;
}

export const deletes = (ctx: Ctx) => !ctx.who || isOwner(ctx.who);

// ---------- two letters for one day ----------

const nameKey = (name: string) => name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ');

/** The half days a letter takes: "2027-01-05 morning". */
const halves = (l: Days) => daysTaken(l).flatMap((d) => (l.span === 'half' ? [`${d} ${l.half}`] : [`${d} morning`, `${d} afternoon`]));

/** The first of `letters` that already takes one of this one's half days for someone on it, and who. */
function clash(l: Letter, letters: readonly Letter[]): { who: string; with: Letter } | null {
  const taken = new Set(halves(l));
  const people = new Map(names(l).map((n) => [nameKey(n), n]));

  for (const x of letters) {
    if (x.no === l.no || !halves(x).some((h) => taken.has(h))) continue;
    const same = names(x).find((n) => people.has(nameKey(n)));

    if (same) return { who: same, with: x };
  }

  return null;
}

// ---------- the form ----------

export interface LetterDraft extends Editing {
  /** Whoever it is from: whoever is signed in, or for an approver, anyone without an account. */
  name: string;
  kind: Kind;
  position: string;
  department: string;
  /** For a group: the same days and the same reason. */
  group: boolean;
  others: { name: string; position: string; signature: string }[];
  span: Span;
  from: string;
  to: string;
  half: Half;
  hours: string;
  category: string;
  /** Someone picked the kind of reason: it no longer follows what they type (docs/adr/0111). */
  categoryPicked?: boolean;
  reason: string;
  /** The letter's own words (docs/adr/0109); without them it prints the company's. */
  body?: string;
  signing: Signing;
  /** Drawn on the form. */
  signature: string;
  /** Saving a letter already sent outside Keystone (docs/adr/0103): no signature, and nothing goes to HR. */
  sent?: boolean;
  /** The day it was sent. */
  sentOn?: string;
  original?: Original;
}

export const blankOther = () => ({ name: '', position: '', signature: '' });

/** Whether Company Details keeps a signature for this name, to sign with. */
export const hasKept = (s: TerminalState, name: string) => !!signatureOf(companyOf(s), name);

/** The department to start with: as Letter settings name it, or as given while they name none; '' for one they do not name. */
function startsIn(s: TerminalState, given: string): string {
  const departments = departmentsOf(officeOf(s));

  return departments.length ? departments.find((x) => nameKey(x) === nameKey(given)) ?? '' : given;
}

/**
 * The department a letter starts in, of those on the account of whoever it is from (docs/adr/0108): theirs, or in more than one,
 * `before` if it is among them, and else left to pick.
 */
function oneOfTheirs(s: TerminalState, theirs: readonly string[] | undefined, before: string): string {
  const all = (theirs ?? []).flatMap((d) => startsIn(s, d) || []);

  return all.length > 1 ? all.find((d) => nameKey(d) === nameKey(before)) ?? '' : all[0] ?? '';
}

/** The department for a name typed on a letter: '' when their account leaves it to pick, and nothing for a name with no account. */
export function departmentFor(s: TerminalState, name: string, known: readonly Known[]): string | undefined {
  const uid = accountOf(name, known);

  return uid === undefined ? undefined : oneOfTheirs(s, known.find((k) => k.uid === uid)?.departments, '');
}

/**
 * A new letter, for the next day, with this person's department by their account (docs/adr/0108), or else the one they gave last, and
 * the position they gave last. `known` are the accounts; until they are read, one's own is as it was at sign-in.
 */
export function newLetter(s: TerminalState, ctx: Ctx, known: readonly Known[] = []): LetterDraft {
  const name = signerOf(ctx) ?? '';
  const before = name ? lettersOf(s).find((l) => filedBy(l, ctx) && l.people[0]?.name === name) : undefined;
  const tomorrow = addDays(today(ctx), 1);
  const own = known.find((k) => k.uid === ctx.who?.uid) ?? ctx.who;
  const last = startsIn(s, before?.department ?? '');
  // In more than one and none given before, it is theirs to pick.
  const department = oneOfTheirs(s, own?.departments, last) || (own?.departments?.length ? '' : last);

  return {
    name, kind: ctx.who?.worksAs ?? before?.kind ?? 'intern', position: before?.people[0]?.position ?? '', department, group: false, others: [blankOther()],
    span: 'full', from: tomorrow, to: tomorrow, half: 'morning', hours: HALF_HOURS.morning, category: 'Other', reason: '', signing: hasKept(s, name) ? 'kept' : 'draw', signature: '',
  };
}

/** A letter already sent outside Keystone, to put on file (docs/adr/0103): from today, until its own days are given. */
export function sentLetter(s: TerminalState, ctx: Ctx, known: readonly Known[] = []): LetterDraft {
  const now = today(ctx);

  return { ...newLetter(s, ctx, known), from: now, to: now, signing: 'hand', sent: true, sentOn: now };
}

export function letterDraftOf(l: Letter): LetterDraft {
  const [first, ...others] = l.people;

  return {
    editing: l.no, name: first?.name ?? '', kind: l.kind, position: first?.position ?? '', department: l.department, group: others.length > 0,
    others: others.length ? others.map((p) => ({ name: p.name, position: p.position, signature: p.signature ?? '' })) : [blankOther()],
    span: l.span, from: l.from, to: l.to, half: l.half ?? 'morning', hours: l.hours ?? HALF_HOURS.morning, category: l.category, categoryPicked: l.category !== kindOfReason(l.reason, l.body), reason: l.reason, signing: l.signing,
    signature: first?.signature ?? '', ...(l.status === 'On file' && { sent: true, sentOn: l.date }), ...(l.original && { original: l.original }), ...(l.body && { body: l.body }),
  };
}

/** A saved draft back in the form (docs/adr/0041): over a new letter, its group as typed. */
export const letterDraftFrom = (s: TerminalState, ctx: Ctx, d: Partial<LetterDraft>): LetterDraft => ({ ...newLetter(s, ctx), ...d, others: d.others?.length ? d.others : [blankOther()] });

/** Nothing typed worth keeping as a draft. One to put on file never is: its file is too large to keep twice. */
export const letterDraftBlank = (d: LetterDraft) => !!d.sent || !d.editing && !d.reason.trim() && !d.body?.trim() && !d.signature && !(d.group && d.others.some((o) => o.name.trim() || o.signature));

/** What the Drafts list calls one: never the reason. */
export const letterDraftTitle = (d: LetterDraft) => `${d.editing ? `Changes to ${d.editing}` : 'Letter'}${isISODate(d.from) ? ` for ${shortDate(d.from)}` : ''}`;

const clean = (x: string) => x.trim().replace(/\s+/g, ' ');

/**
 * Whether the person a letter is from is an employee or an intern, by their account, or undefined when it does not say: then
 * whoever writes the letter does. `known` are the accounts; until they are read, one's own is as it was at sign-in.
 */
export function kindOf(d: Pick<LetterDraft, 'name'>, ctx: Ctx, known: readonly Known[]): Kind | undefined {
  if (!ctx.who) return undefined;
  const { uid, worksAs } = ctx.who;

  if (!approves(ctx) || nameKey(d.name) === nameKey(signerOf(ctx) ?? '')) return known.find((k) => k.uid === uid)?.worksAs ?? worksAs;
  const account = accountOf(d.name, known);

  return known.find((k) => k.uid === account)?.worksAs;
}

/** The form with its kind as the account of whoever it is from says (docs/adr/0103). */
export const withKind = (d: LetterDraft, ctx: Ctx, known: readonly Known[]): LetterDraft => ({ ...d, kind: kindOf(d, ctx, known) ?? d.kind });

/** The letter as the form shows it now, nothing checked: what the paper previews, and what sending checks and saves. */
export function letterPreview(s: TerminalState, d: LetterDraft, ctx: Ctx): Letter {
  const original = d.editing ? letterOf(s, d.editing) : undefined;

  const person = (p: { name: string; position: string; signature: string }, drawn: boolean): Person => ({
    name: clean(p.name), position: d.kind === 'employee' ? clean(p.position) : '', ...(drawn && drawnOf(p.signature) && { signature: p.signature }),
  });

  return {
    no: original?.no ?? nextLetterNo(s, ctx), date: d.sent ? d.sentOn ?? '' : original?.date ?? today(ctx),
    people: [person(d, d.signing === 'draw'), ...(d.group ? d.others.map((o) => person(o, d.signing !== 'hand')) : [])],
    kind: d.kind, department: clean(d.department), span: d.span, from: d.from, to: d.span === 'multi' ? d.to : d.from,
    ...(d.span === 'half' && { half: d.half, hours: clean(d.hours) }),
    category: d.categoryPicked ? d.category : kindOfReason(d.reason, d.sent ? undefined : d.body), reason: clean(d.reason), signing: d.signing, status: d.sent ? 'On file' : 'For Review',
    ...(d.sent && d.original && { original: d.original }),
    ...(!d.sent && d.body !== undefined && { body: d.body }),
  };
}

function checkPeople(s: TerminalState, d: LetterDraft, l: Letter, me: string | undefined): void {
  const [first, ...others] = l.people;

  if (!first.name) throw new KeystoneError('Enter the name of whoever will be absent.', 'name');

  // What one on file prints is its own, already sent.
  const filed = l.status === 'On file';

  if (l.kind === 'employee' && !first.position && !filed) throw new KeystoneError('Enter the position. It prints under the name.', 'position');

  if (!l.department) throw new KeystoneError('Enter the department.', 'department');

  if (d.group && !others.length) throw new KeystoneError('Add at least one other person, or choose “One person”.', 'group');

  if (l.people.length > MOST_PEOPLE) throw new KeystoneError(`One letter is for at most ${MOST_PEOPLE} people.`, 'group');

  for (const [i, o] of others.entries()) {
    if (!o.name) throw new KeystoneError('Enter the name of everyone in the group, or remove the empty line.', `others.${i}.name`);

    if (l.kind === 'employee' && !o.position && !filed) throw new KeystoneError(`Enter ${o.name}'s position. It prints under their name.`, `others.${i}.position`);

    if (l.people.findIndex((p) => nameKey(p.name) === nameKey(o.name)) !== i + 1) throw new KeystoneError(`${o.name} is on the letter twice.`, `others.${i}.name`);
  }

  if (filed) return;

  // Nobody signs for someone else: a kept signature is used only by the one it is kept for.
  if (l.signing === 'kept' && me && nameKey(first.name) !== nameKey(me)) throw new KeystoneError(`Only ${first.name} signs with their kept signature. Have them draw it here, or sign the printed copy.`, 'signing');

  if (l.signing === 'kept' && !hasKept(s, first.name)) throw new KeystoneError(`Company Details keeps no signature for ${first.name}. Draw it here, or sign the printed copy.`, 'signing');

  if (l.signing === 'draw' && !first.signature) throw new KeystoneError('Sign the letter before sending it.', 'signing');
  const unsigned = l.signing === 'hand' ? undefined : others.find((o) => !o.signature);

  if (unsigned) throw new KeystoneError(`${unsigned.name} still has to sign.`);

  const large = l.people.find((p) => (p.signature?.length ?? 0) > SIGNATURE_MOST);

  if (large) throw new KeystoneError(`${large.name}'s signature is too large to save. Clear it and sign again.`);
}

function checkDays(l: Letter, ctx: Ctx): void {
  if (!isISODate(l.from)) throw new KeystoneError(l.span === 'multi' ? 'Choose the first day of the absence.' : 'Choose the day of the absence.', 'from');

  if (l.span === 'multi') {
    if (!isISODate(l.to) || l.to <= l.from) throw new KeystoneError('Choose a last day after the first.', 'to');
    const days = daysTaken(l).length;

    if (!days && l.to <= addDays(l.from, 6)) throw new KeystoneError('Those days are a weekend. Choose at least one weekday.', 'from', 'to');

    if (!days || days > MOST_DAYS) throw new KeystoneError(`One letter covers at most ${MOST_DAYS} weekdays. Talk to HR about a longer leave.`, 'to');
  }

  if (l.status === 'On file') return;

  if (l.from < addDays(today(ctx), -LATE_DAYS)) throw new KeystoneError(`A letter is sent at most ${LATE_DAYS} days after the absence. Talk to HR about an earlier one.`, 'from');
}

/** What a letter in its own words needs (docs/adr/0109): why, for HR's records, and words that fit its page. */
function checkBody(l: Letter & { body: string }): void {
  if (l.reason.length < REASON_SAID || l.reason.length > REASON_MOST) throw new KeystoneError(`Say why in a few words, at most ${REASON_MOST} characters.`, 'reason');

  if (l.body.length < BODY_LEAST || l.body.length > BODY_MOST) throw new KeystoneError(`Write the letter in ${BODY_LEAST} to ${BODY_MOST} characters, or go back to the company’s words.`, 'body');

  if (paragraphsOf(l.body).length > PARAGRAPHS_MOST) throw new KeystoneError(`Write the letter in at most ${PARAGRAPHS_MOST} paragraphs, so it stays one page.`, 'body');

  if (l.body.includes(DAYS_BLANK)) throw new KeystoneError(`The letter still says “${DAYS_BLANK}”. Put the days there.`, 'body');
}

function checkReason(l: Letter): void {
  if (l.body !== undefined) {
    checkBody({ ...l, body: l.body });

    return;
  }

  if (l.reason.length < REASON_LEAST || l.reason.length > REASON_MOST) throw new KeystoneError(`Give the reason in ${REASON_LEAST} to ${REASON_MOST} characters.`, 'reason');
}

/** What one on file needs: the day it was sent, and the original or why. */
function checkOnFile(l: Letter, ctx: Ctx): void {
  if (!isISODate(l.date)) throw new KeystoneError('Choose the day it was sent.', 'sentOn');

  if (l.date > today(ctx)) throw new KeystoneError('A letter already sent was sent today or earlier.', 'sentOn');

  if (l.original && l.original.data.length > ORIGINAL_MOST) throw new KeystoneError('That PDF is too large to keep with the letter: 600 KB is the most. Save it smaller, or pick a photo of it.', 'original');

  if (!l.original && !l.reason) throw new KeystoneError('Pick the original letter, or give the reason.', 'original', 'reason');

  if (l.reason.length > REASON_MOST) throw new KeystoneError(`Give the reason in at most ${REASON_MOST} characters.`, 'reason');
}

/** Refuses a group of employees and interns: their letters go to different people (docs/adr/0103). */
function checkOneKind(l: Letter, known: readonly Known[]): void {
  for (const [i, p] of l.people.slice(1).entries()) {
    const account = accountOf(p.name, known);
    const is = known.find((k) => k.uid === account)?.worksAs;

    if (is && is !== l.kind) throw new KeystoneError(`${p.name} is an ${is} and ${l.people[0].name} an ${l.kind}, so their letters go to different people. Send one for each.`, `others.${i}.name`);
  }
}

/** Someone with an account, as the accounts service lists them. */
export type Known = { uid: string; name: string; signatory?: string; worksAs?: WorksAs; departments?: string[] };

/** Said in place of sending a letter that would not reach everyone on it. */
export const ACCOUNTS_UNREAD = 'Keystone could not look up the accounts of the people on this letter, so they would not see it. Check the internet and send it again.';

/** The one account this name is, or nothing when none or more than one is. */
function accountOf(name: string, known: readonly Known[]): string | undefined {
  const found = known.filter((k) => nameKey(k.name) === nameKey(name) || (k.signatory && nameKey(k.signatory) === nameKey(name)));

  return found.length === 1 ? found[0].uid : undefined;
}

/**
 * Sends a new letter to HR, or a changed one again, which waits for a new answer. `known` are the accounts, so
 * everyone on a group's letter who has one reads it on theirs, and says who it is addressed to (docs/adr/0103). The log names
 * the letter and who filed it, no more. One already sent outside Keystone is put on file instead, and waits for nobody.
 */
export function sendLetter(s: TerminalState, typedIn: LetterDraft, ctx: Ctx, known: readonly Known[] = []): Change<Letter> {
  const d = withKind(typedIn, ctx, known);
  const original = d.editing ? letterOf(s, d.editing) : undefined;

  if (d.editing && !original) throw new KeystoneError(`${d.editing} is no longer among your letters.`);
  const lock = original ? letterLock(original, ctx) : null;

  if (lock) throw new KeystoneError(lock);
  const me = signerOf(ctx);
  const typed = letterPreview(s, d, ctx);
  // Only an approver files for someone else; anyone else's letter is from themselves, whatever the form holds.
  const from = me && !approves(ctx) ? original?.people[0]?.name ?? me : typed.people[0].name;
  const l: Letter = { ...typed, people: [{ ...typed.people[0], name: from }, ...typed.people.slice(1)], ...(typed.body !== undefined && { body: typed.body.trim() }) };

  checkPeople(s, d, l, me);
  checkDays(l, ctx);

  if (d.sent) checkOnFile(l, ctx);
  else {
    checkReason(l);
    checkOneKind(l, known);
  }

  const twice = clash(l, lettersOf(s).filter(holds));

  if (twice) throw new KeystoneError(`${twice.who} already has a letter for ${whenText(twice.with)}: ${twice.with.no}, ${twice.with.status.toLowerCase()}.`, 'from');

  if (ctx.who) {
    const mine = original?.uid ?? ctx.who.uid;
    const own = !approves(ctx) || nameKey(from) === nameKey(me ?? '');

    l.uid = mine;
    l.uids = [...new Set([own ? mine : accountOf(from, known), ...l.people.slice(1).map((p) => accountOf(p.name, known))])].filter((u) => u !== undefined);
  }

  const by = ctx.who?.name ?? from;

  if (d.sent) {
    return {
      state: logged(withLetter(s, l), TAG, original ? `${l.no}, on file, changed by ${by}.` : `${l.no} put on file by ${by}, sent outside Keystone.`, ctx),
      record: l, message: original ? `${l.no} saved.` : `${l.no} saved. Nothing was sent to HR.`,
    };
  }

  const returned = original?.status === 'Returned' ? original.decision : original?.returned;

  if (returned) l.returned = returned;

  return {
    state: logged(withLetter(s, l), TAG, original ? `${l.no} changed and sent to HR again by ${by}.` : `${l.no} sent to HR by ${by}.`, ctx),
    record: l, message: original ? `${l.no} sent to HR again.` : `${l.no} sent to HR.`,
  };
}

/** Whether a letter holds its days: one waiting, approved or on file. A returned one does not until it is sent again. */
const holds = (l: Letter) => l.status === 'For Review' || l.status === 'Approved' || l.status === 'On file';

/** Takes back a letter HR has not approved. It stays on record as withdrawn, and its days are free again. */
export function withdrawLetter(s: TerminalState, no: string, ctx: Ctx): Change<Letter> {
  const l = letterOf(s, no);

  if (!l) throw new KeystoneError(`${no} is no longer among your letters.`);
  const lock = letterLock(l, ctx);

  if (lock) throw new KeystoneError(lock);
  const { decision, ...rest } = l;
  const record: Letter = { ...rest, status: 'Withdrawn', ...(decision && { returned: decision }) };

  return { state: logged(withLetter(s, record), TAG, `${no} withdrawn by ${ctx.who?.name ?? names(l)[0]}.`, ctx), record, message: `${no} withdrawn.` };
}

// ---------- HR's answer ----------

export type Verdict = 'Approved' | 'Returned' | 'Declined';

/** Waiting for an answer, the soonest absence first. */
export const waitingLetters = (s: TerminalState) => lettersOf(s).filter((l) => l.status === 'For Review').sort((a, b) => a.from.localeCompare(b.from) || a.no.localeCompare(b.no));

/** Whether the letter is signed by hand and HR has no paper copy yet. */
export const awaitsPaper = (l: Letter) => l.signing === 'hand' && !l.paperIn;

function answering(s: TerminalState, no: string, ctx: Ctx) {
  const l = letterOf(s, no);

  if (!l) throw new KeystoneError(`${no} is no longer among the letters.`);
  const refusal = answerRefusal(l, ctx);

  if (refusal || !ctx.who) throw new KeystoneError(refusal ?? '');

  return { l, by: signerOf(ctx) ?? ctx.who.name, uid: ctx.who.uid };
}

/** Notes that the hand-signed paper is with HR, which lets the letter be approved. */
export function paperReceived(s: TerminalState, no: string, ctx: Ctx): Change<Letter> {
  const { l } = answering(s, no, ctx);
  const record: Letter = { ...l, paperIn: stamp(ctx.now()) };

  return { state: logged(withLetter(s, record), TAG, `Paper copy of ${no} received by ${ctx.who?.name}.`, ctx), record, message: `Paper copy of ${no} received. You can approve it now.` };
}

/** Approves a letter, returns it to be changed, or declines it. Returning and declining say why. */
export function answerLetter(s: TerminalState, no: string, verdict: Verdict, note: string, ctx: Ctx): Change<Letter> {
  const { l, by, uid } = answering(s, no, ctx);
  const said = note.trim();

  if (verdict !== 'Approved' && !said) throw new KeystoneError(verdict === 'Returned' ? 'Write what to change before returning it.' : 'Write why before declining it.', 'note');
  const record: Letter = { ...l, status: verdict, decision: { by, uid, at: stamp(ctx.now()), ...(said && { note: said }) } };

  if (verdict === 'Approved') {
    const office = officeOf(s);

    if (!addressedTo(l, office).to.length) throw new KeystoneError(`Set who ${l.kind === 'employee' ? 'employees’' : 'interns’'} letters go to first, under Letter settings.`);

    if (awaitsPaper(l)) throw new KeystoneError(`Mark the paper copy of ${no} as received first.`);
    const twice = clash(l, lettersOf(s).filter((x) => x.status === 'Approved'));

    if (twice) throw new KeystoneError(`${twice.who} is already excused on ${whenText(twice.with)}, in ${twice.with.no}.`);
    record.office = office;
    record.byHand = true;
  }

  return { state: logged(withLetter(s, record), TAG, `${no} ${verdict.toLowerCase()} by ${ctx.who?.name}.`, ctx), record, message: `${no} ${verdict.toLowerCase()}.` };
}

/** Removes a letter for good: the CEO, or whoever is there where nobody signs in. Its number is never given again. */
export function deleteLetter(s: TerminalState, no: string, ctx: Ctx): Change<Letter> {
  const l = letterOf(s, no);

  if (!deletes(ctx)) throw new KeystoneError('Only the CEO deletes excuse letters.');

  if (!l) throw new KeystoneError(`${no} is no longer among the letters.`);
  const data = raw(s);
  // The highest number given out stays the last, so the next letter never takes a deleted one's.
  const last = [jsonText(data.last), ...lettersOf(s).map((x) => x.no)].sort().at(-1) ?? '';

  return {
    state: logged(withModuleData(s, ID, { ...data, letters: jsonObjects(data.letters).filter((r) => r.no !== no), last }), TAG, `${no} deleted by ${ctx.who?.name ?? 'whoever uses this computer'}.`, ctx),
    record: l, message: `${no} deleted.`,
  };
}

/**
 * Whether this name's signature prints under "Noted by": only on a letter approved before signatories signed by hand
 * (docs/adr/0107), for whoever approved it. Every other line is left blank to sign.
 */
export const printsSignature = (l: Pick<Letter, 'status' | 'signing' | 'decision' | 'byHand'>, name: string) =>
  l.status === 'Approved' && !l.byHand && l.signing !== 'hand' && !!l.decision && nameKey(l.decision.by) === nameKey(name);

/** Who signs the printed letter under "Noted by": "Ana Cruz, Ben Aquino". */
export const signatoriesText = (s: TerminalState, l: Letter) => signatoriesOf(l, officeOf(s)).map((o) => o.name).join(', ');

/** What is left to do on paper, said before a letter is approved. */
export function signingLine(s: TerminalState, l: Letter): string {
  const who = signatoriesText(s, l);

  return who ? `To be signed by hand on the printed letter: ${who}.` : 'Nobody is under “Noted by”, so nobody signs it for the company.';
}

/** What a letter that is answered says of it, for its filer: "Approved by Ana Cruz on Nov 2, 2026." */
export const answerLine = (a: Answer, status: string) => `${status} by ${a.by} on ${shortDate(a.at.slice(0, 10))}.`;

/** Whether a letter prints and saves as a PDF: every one sent, until it is declined or withdrawn. One on file is its own original. */
export const prints = (l: Pick<Letter, 'status'>) => l.status !== 'Declined' && l.status !== 'Withdrawn' && l.status !== 'On file';

export const pdfName = (l: Pick<Letter, 'no'>) => `${l.no} excuse letter.pdf`;

/** The earlier approved letters of the people on this one: "Bianca S. Torres: 1 approved", or "None approved". */
export function earlierLetters(s: TerminalState, l: Letter): string {
  const approved = lettersOf(s).filter((x) => x.no !== l.no && x.status === 'Approved');

  const had = names(l).flatMap((n) => {
    const own = approved.filter((x) => names(x).some((y) => nameKey(y) === nameKey(n)));

    if (!own.length) return [];

    return [isGroup(l) ? `${n}: ${own.length} approved` : `${own.length} approved, the last for ${whenText(own[0])}`];
  });

  return had.join('; ') || 'None approved';
}

/** Whoever else is excused on one of the letter's days. */
export function alsoOut(s: TerminalState, l: Letter): string {
  const days = new Set(daysTaken(l));
  const own = new Set(names(l).map(nameKey));
  const out = lettersOf(s).filter((x) => x.no !== l.no && x.status === 'Approved' && daysTaken(x).some((d) => days.has(d))).flatMap(names).filter((n) => !own.has(nameKey(n)));

  return [...new Set(out)].join(', ') || 'Nobody else';
}

// ---------- the calendar ----------

/** A month, "2026-11". */
export const monthOf = (d: ISODate) => d.slice(0, 7);
export const monthBefore = (month: string) => monthOf(addDays(`${month}-01`, -1));
export const monthAfter = (month: string) => monthOf(addDays(`${month}-01`, 31));

/** "November 2026" */
export const monthName = (month: string) => longDate(`${month}-01`).replace(' 1,', '');

/** Each day of a month with the letters that take it: those waiting, approved or on file. */
export function absencesIn(s: TerminalState, month: string): { date: ISODate; letters: Letter[] }[] {
  const days = datesBetween(`${month}-01`, addDays(`${monthAfter(month)}-01`, -1)).map((date) => ({ date, letters: new Array<Letter>() }));
  const held = lettersOf(s).filter(holds).sort((a, b) => whose(a).localeCompare(whose(b)) || a.no.localeCompare(b.no));

  for (const l of held) for (const d of daysTaken(l)) if (monthOf(d) === month) days[Number(d.slice(8)) - 1].letters.push(l);

  return days;
}

/** The month in a sentence. Whoever does not answer letters holds only their own, so theirs never says that nobody is absent. */
export function absencesLine(s: TerminalState, month: string, ctx: Ctx): string {
  const letters = [...new Map(absencesIn(s, month).flatMap((d) => d.letters).map((l) => [l.no, l])).values()];
  const waiting = letters.filter((l) => l.status === 'For Review').length;
  const still = waiting ? ` ${count(waiting, 'letter')} still ${waiting === 1 ? 'waits' : 'wait'} for HR.` : '';

  if (ctx.who && !approves(ctx)) return `${letters.length ? `You are on ${count(letters.length, 'letter')} this month.${still}` : 'You are on no letter this month.'} Only HR and the CEO see everyone’s.`;

  if (!letters.length) return 'Nobody has a letter for this month.';
  const people = new Set(letters.flatMap(names).map(nameKey)).size;

  return `${people} ${people === 1 ? 'person' : 'people'} absent on ${count(letters.length, 'letter')}.${still}`;
}

// ---------- who letters go to ----------

export type OfficeDraft = Office;

export const blankOfficer = (): Officer => ({ name: '', title: '' });

/** Saves who letters are addressed to and who notes them. Letters already approved keep whom they were approved with. */
export function saveOffice(s: TerminalState, d: OfficeDraft, ctx: Ctx): Change<Office> {
  if (!setsOffice(ctx)) throw new KeystoneError('Only the CEO and whoever answers excuse letters change this.');
  const officer = (o: Officer): Officer => ({ name: clean(o.name), title: clean(o.title) });
  const to = officer(d.to);
  const greeting = clean(d.greeting);

  if (!to.name) throw new KeystoneError('Enter who letters are addressed to.', 'to.name');

  if (!to.title) throw new KeystoneError('Enter their title, like HR Officer.', 'to.title');

  if (!greeting) throw new KeystoneError('Enter the greeting, like Dear Ma’am Ana:', 'greeting');

  const noted = (kind: Kind) => d.noted[kind].map(officer).filter((o, i) => {
    if (!o.name && o.title) throw new KeystoneError('Enter the name that goes with this title.', `noted.${kind}.${i}.name`);

    return !!o.name;
  });

  const given = (d.employee?.to ?? []).map(officer);
  const greets = clean(d.employee?.greeting ?? '');

  for (const [i, o] of given.entries()) {
    if (!o.name && o.title) throw new KeystoneError('Enter the name that goes with this title.', `employee.to.${i}.name`);

    if (o.name && !o.title) throw new KeystoneError(`Enter ${o.name}'s title, like President.`, `employee.to.${i}.title`);
  }

  const theirs = given.filter((o) => o.name);

  if (theirs.length > MOST_TO) throw new KeystoneError(`At most ${MOST_TO} people are on an employee's letter, so it stays one page.`);

  if (theirs.length && !greets) throw new KeystoneError('Enter how employees’ letters greet them, like Dear Sir Ben and Ma’am Ana:', 'employee.greeting');

  if (!theirs.length && greets) throw new KeystoneError('Enter who employees’ letters are addressed to.', 'employee.to.0.name');

  const departments = (d.departments ?? []).map((x): Department => ({ department: clean(x.department), ...officer(x) })).filter((x, i) => {
    if (!x.department && (x.name || x.title)) throw new KeystoneError('Enter the department this person signs for.', `departments.${i}.department`);

    if (!x.name && x.title) throw new KeystoneError('Enter the name that goes with this title.', `departments.${i}.name`);

    return !!x.department;
  });

  const office: Office = { to, greeting, ...(theirs.length && { employee: { to: theirs, greeting: greets } }), noted: { intern: noted('intern'), employee: noted('employee') }, ...(departments.length && { departments }) };

  if (office.noted.intern.length > MOST_NOTED || office.noted.employee.length > MOST_NOTED) throw new KeystoneError(`At most ${MOST_NOTED} people note a letter, so it stays one page.`);

  for (const x of departmentsOf(office)) {
    if (signatoriesOf({ kind: 'intern', department: x, people: [] }, office).length > MOST_NOTED) throw new KeystoneError(`At most ${MOST_NOTED} people sign a letter, and ${x}’s would have more.`);
  }

  return { state: logged(withModuleData(s, ID, { ...raw(s), office }), TAG, 'Excuse letter settings saved.', ctx), record: office, message: 'Letter settings saved.' };
}

// ---------- what it tells the rest of Keystone ----------

/** The letters waiting that this person may answer. */
const toAnswer = (s: TerminalState, ctx: Ctx) => waitingLetters(s).filter((l) => !answerRefusal(l, ctx));

/** This person's letters HR returned, which wait for them. */
const toChange = (s: TerminalState, ctx: Ctx) => lettersOf(s).filter((l) => l.status === 'Returned' && filedBy(l, ctx));

/** "today", "tomorrow", "on Jan 5, 2027" */
function soon(d: ISODate, ctx: Ctx): string {
  if (d === today(ctx)) return 'today';

  return d === addDays(today(ctx), 1) ? 'tomorrow' : `on ${shortDate(d)}`;
}

export function lettersFinding(s: TerminalState, ctx: Ctx): Finding | null {
  const [back] = toChange(s, ctx);

  if (back) return { priority: 40, text: `HR returned ${back.no}: it needs a change before they can approve it.` };
  const waiting = toAnswer(s, ctx);

  if (!waiting.length) return null;

  return { priority: 30, text: `${count(waiting.length, 'excuse letter')} ${waiting.length === 1 ? 'waits' : 'wait'} for you, the first for an absence ${soon(waiting[0].from, ctx)}.` };
}

/** The sentence under the title. */
export function lettersLine(s: TerminalState, ctx: Ctx): string {
  const finding = lettersFinding(s, ctx);

  if (finding) return finding.text;
  const letters = lettersOf(s);

  if (!letters.length) return approves(ctx) ? 'No letters yet. They show here once someone sends one.' : 'No letters yet. Write one here and HR answers it.';
  const waiting = waitingLetters(s).length;

  if (waiting) return `${count(waiting, 'letter')} ${waiting === 1 ? 'is' : 'are'} with HR.`;

  return letters.some((l) => l.status === 'On file') ? 'No letter waits for HR.' : 'Every letter has an answer.';
}

export function lettersWaiting(s: TerminalState, ctx: Ctx): WaitingItem[] {
  return [...toChange(s, ctx), ...toAnswer(s, ctx)].map((l) => ({ no: l.no, who: `${whose(l)} · absent ${whenText(l)}`, amount: null, status: l.status, tone: statusTone(l.status), rank: 3 }));
}

export const lettersWithHr = (s: TerminalState) => waitingLetters(s).length;
