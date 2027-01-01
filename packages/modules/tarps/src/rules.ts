import {
  addDays, companyOf, count, isISODate, isJsonObject, isWeekday, jsonNumber, jsonObjects, jsonText, KeystoneError, logged, moduleData, newestFirst, nextNumber,
  shortDate, stamp, thisYear, today, withModuleData,
  type OwnerTextAsk, type SignRead,
  type Change, type Ctx, type Finding, type ISODate, type JsonObject, type JsonValue, type RecordDocuments, type TerminalState, type Tone,
} from '@keystone/core';

// Property Leads (docs/adr/0096). A lead, `Tarp` here and in the records, is a "for lease" or "for sale" tarp someone photographed on an ocular, the numbers on it, every
// call made to them, and the listing it became. Where a tarp stands is worked out from its calls and its listing, never
// typed, so the two cannot disagree.

/** This module's id, written once: its route, its ModuleDef.id, its key under state.ext and its draft key. */
export const ID = 'tarps';
export const TAG = 'PL';

export const OFFERS = ['Lease', 'Sale', 'Lease or sale'] as const;

/** What the tarp offers; '' until someone reads it. */
export type Offer = (typeof OFFERS)[number] | '';

/** How a call went. */
export const OUTCOMES = ['Interested', 'Call back', 'No answer', 'Not available', 'Refused', 'Wrong number'] as const;

export type Outcome = (typeof OUTCOMES)[number];

/** Each outcome as a caller reads it, and where it leaves the tarp. */
export const OUTCOME_WORDS: Record<Outcome, { label: string; hint: string }> = {
  Interested: { label: 'Answered, will list with us', hint: 'Moves to In talks, until its listing is made.' },
  'Call back': { label: 'Asked to call back', hint: 'Shows under Call back, on the day you pick.' },
  'No answer': { label: 'No answer', hint: 'Shows under Call back, from the day you pick.' },
  'Not available': { label: 'Already leased or sold', hint: 'Closes the lead.' },
  Refused: { label: 'Does not want to list with us', hint: 'Closes the lead.' },
  'Wrong number': { label: 'Wrong number', hint: 'Leaves this number out. The lead closes when none is left.' },
};

export type Call = {
  /** Local time, "yyyy-MM-dd HH:mm". */
  at: string;
  /** Who called, by name; '' where nobody signs in. */
  by: string;
  number: string;
  outcome: Outcome;
  /** When to call again, after no answer or when asked to. */
  again?: ISODate;
  note?: string;
};

/** A picture of the tarp: the file it came from, and where it is kept, once it is (`StoredFiles`). */
export type Photo = { name: string; path?: string };

/** The listing the tarp became, or the one the company had already. */
export type Listing = { kind: 'made' | 'had'; link?: string; at: string; by: string };

/** What List-It answered: the listings with each number, when it was asked. */
export type Check = { at: string; found: { number: string; folders: string[] }[] };

/** The text drafted for the owner, as last changed by whoever copied it (docs/adr/0101). */
export type OwnerText = { body: string; at: string; by: string };

export type Tarp = {
  no: string;
  /** The day it was added. */
  date: ISODate;
  by: string;
  offer: Offer;
  /** As printed on the tarp, one each. A digit nobody could read is "?". */
  numbers: string[];
  contact: string;
  place: string;
  property: string;
  notes: string;
  /** The day the photo was taken. */
  taken?: ISODate;
  spot?: { lat: number; lng: number };
  photos: Photo[];
  calls: Call[];
  listing?: Listing;
  check?: Check;
  text?: OwnerText;
};

export const STATUSES = ['To call', 'Call back', 'In talks', 'Listed', 'Already listed', 'Closed', 'No number'] as const;

export type Status = (typeof STATUSES)[number];

const TONES: Record<Status, Tone> = {
  'To call': 'warn', 'Call back': 'warn', 'In talks': 'good', Listed: 'good', 'Already listed': 'neutral', Closed: 'neutral', 'No number': 'bad',
};

export const statusTone = (s: Status): Tone => TONES[s];

/** In the cloud each tarp is its own document (keystone/apg/tarps/{no}), so two callers never save over each other. */
export const tarpDocuments: RecordDocuments = { collection: 'tarps', list: 'tarps', key: 'no', fields: [] };

// ---------- phone numbers ----------

/** The numbers in a text, one to a line or split by a comma, a semicolon or a slash. */
export const numbersIn = (text: string): string[] => [...new Set(text.split(/[\n,;/]+/).map((n) => n.trim()).filter((n) => /\d/.test(n)))];

/**
 * A number's digits in the form List-It keeps them, "09171234567" or "0281234567": +63 and a missing first 0 put
 * right, and an extension ("loc. 203") or the rest of a run of lines ("to 37") left off. One abroad keeps its "+", since
 * List-It knows none of those. Null for one nobody can call: an unread digit, too few, or too many.
 */
export function digitsOf(number: string): string | null {
  if (number.includes('?')) return null;
  const line = number.replace(/\s*\b(?:loc(?:al)?|ext(?:ension)?|to)\b[\s.]*[\d\s-]*$/i, '').trim();

  if (/^\+(?!63)/.test(line)) {
    const abroad = line.replace(/\D/g, '');

    return abroad.length >= 8 && abroad.length <= 15 ? `+${abroad}` : null;
  }

  const digits = line.replace(/\D/g, '').replace(/^63(?=\d{9,})0?/, '0').replace(/^9(?=\d{9}$)/, '09');

  return /^(09\d{9}|0[2-8]\d{7,8}|[2-9]\d{6,7})$/.test(digits) ? digits : null;
}

/** Whether two numbers reach the same phone: a Metro Manila landline is written with or without its 02. */
const samePhone = (a: string, b: string) => a === b || `02${a}` === b || a === `02${b}`;

const callable = (t: Pick<Tarp, 'numbers'>): string[] => t.numbers.flatMap((n) => digitsOf(n) ?? []);

/** The latest of the calls that fit. */
const lastOf = (calls: Call[], fits: (c: Call) => boolean): Call | undefined => [...calls].reverse().find(fits);

/** The numbers still worth calling, as printed: readable, and not found to be wrong. */
export function numbersToCall(t: Pick<Tarp, 'numbers' | 'calls'>): string[] {
  return t.numbers.filter((n) => {
    const digits = digitsOf(n);

    return digits !== null && lastOf(t.calls, (c) => digitsOf(c.number) === digits)?.outcome !== 'Wrong number';
  });
}

// ---------- reading what is saved ----------

const oneOf = <T extends string>(all: readonly T[], v: JsonValue | undefined): T | undefined => all.find((x) => x === v);
const texts = (v: JsonValue | undefined): string[] => (Array.isArray(v) ? v.map(jsonText).filter(Boolean) : []);

function callFrom(c: JsonObject): Call[] {
  const outcome = oneOf(OUTCOMES, c.outcome);

  if (!outcome) return [];
  const again = jsonText(c.again);
  const note = jsonText(c.note);

  return [{ at: jsonText(c.at), by: jsonText(c.by), number: jsonText(c.number), outcome, ...(isISODate(again) && { again }), ...(note && { note }) }];
}

function tarpFrom(r: JsonObject): Tarp {
  const t: Tarp = {
    no: jsonText(r.no), date: jsonText(r.date), by: jsonText(r.by), offer: oneOf(OFFERS, r.offer) ?? '', numbers: texts(r.numbers), contact: jsonText(r.contact),
    place: jsonText(r.place), property: jsonText(r.property), notes: jsonText(r.notes),
    photos: jsonObjects(r.photos).map((p) => ({ name: jsonText(p.name), ...(jsonText(p.path) && { path: jsonText(p.path) }) })),
    calls: jsonObjects(r.calls).flatMap(callFrom),
  };

  if (isISODate(jsonText(r.taken))) t.taken = jsonText(r.taken);

  if (isJsonObject(r.spot)) t.spot = { lat: jsonNumber(r.spot.lat), lng: jsonNumber(r.spot.lng) };

  if (isJsonObject(r.listing)) {
    const link = jsonText(r.listing.link);

    t.listing = { kind: r.listing.kind === 'had' ? 'had' : 'made', at: jsonText(r.listing.at), by: jsonText(r.listing.by), ...(isWebLink(link) && { link }) };
  }

  if (isJsonObject(r.check)) t.check = { at: jsonText(r.check.at), found: jsonObjects(r.check.found).map((f) => ({ number: jsonText(f.number), folders: texts(f.folders).filter(isFolder) })) };

  if (isJsonObject(r.text) && jsonText(r.text.body)) t.text = { body: jsonText(r.text.body), at: jsonText(r.text.at), by: jsonText(r.text.by) };

  return t;
}

const raw = (s: TerminalState): JsonObject => {
  const data = moduleData(s, ID);

  return isJsonObject(data) ? data : {};
};

export const tarpsOf = (s: TerminalState): Tarp[] => newestFirst(jsonObjects(raw(s).tarps).map(tarpFrom));
export const tarpOf = (s: TerminalState, no: string) => tarpsOf(s).find((t) => t.no === no);

/** The state with these tarps added or changed. Every other is kept exactly as it was read, so a save never writes it. */
function withTarps(s: TerminalState, changed: Tarp[]): TerminalState {
  const data = raw(s);
  const next = new Map(changed.map((t): [string, JsonObject] => [t.no, JSON.parse(JSON.stringify(t))]));

  const tarps = jsonObjects(data.tarps).map((r) => {
    const t = next.get(jsonText(r.no));
    next.delete(jsonText(r.no));

    return t ?? r;
  });

  return withModuleData(s, ID, { ...data, tarps: [...tarps, ...next.values()] });
}

function needed(s: TerminalState, no: string): Tarp {
  const t = tarpOf(s, no);

  if (!t) throw new KeystoneError(`${no} is no longer here. Someone may have deleted it.`);

  return t;
}

const whoIs = (ctx: Ctx) => ctx.who?.name ?? '';
const byWhom = (ctx: Ctx) => (ctx.who ? ` by ${ctx.who.name}` : '');

// ---------- where a tarp stands ----------

/** The last call that says where the tarp stands: a wrong number says nothing of the others. */
export function lastWord(t: Pick<Tarp, 'numbers' | 'calls'>): Call | undefined {
  const live = numbersToCall(t).map(digitsOf);

  return lastOf(t.calls, (c) => c.outcome !== 'Wrong number' && live.includes(digitsOf(c.number)));
}

export function statusOf(t: Tarp): Status {
  if (t.listing) return t.listing.kind === 'had' ? 'Already listed' : 'Listed';

  if (!callable(t).length) return 'No number';

  if (!numbersToCall(t).length) return 'Closed';

  switch (lastWord(t)?.outcome) {
    case undefined: return 'To call';
    case 'Interested': return 'In talks';
    case 'Not available':
    case 'Refused': return 'Closed';
    default: return 'Call back';
  }
}

/** Whether nothing is left to do about it. */
const settled = (t: Tarp) => ['Listed', 'Already listed', 'Closed'].includes(statusOf(t));

/** The day a tarp to call back is due. */
export const dueOf = (t: Tarp): ISODate | undefined => (statusOf(t) === 'Call back' ? lastWord(t)?.again : undefined);

/** Whether a tarp to call back is due today or was before. One with no day is due. */
export const isDue = (t: Tarp, ctx: Ctx) => statusOf(t) === 'Call back' && (dueOf(t) ?? '') <= today(ctx);

/** The next weekday after today: when a call nobody answered is tried again, unless the caller says otherwise. */
export function nextTry(ctx: Ctx): ISODate {
  let day = addDays(today(ctx), 1);

  while (!isWeekday(day)) day = addDays(day, 1);

  return day;
}

/** Other tarps with a phone number of this one: the same owner, so one call may settle them all. */
export function sameOwner(s: TerminalState, t: Tarp): Tarp[] {
  const mine = callable(t);

  return mine.length ? tarpsOf(s).filter((o) => o.no !== t.no && callable(o).some((a) => mine.some((b) => samePhone(a, b)))) : [];
}

// ---------- the board: a column for each place a tarp can stand ----------

export const COLUMNS = ['call', 'back', 'talks', 'listed', 'closed', 'unread'] as const;

export type Column = (typeof COLUMNS)[number];

const COLUMN: Record<Column, { label: string; holds: readonly Status[]; empty: string; calls: readonly Outcome[] }> = {
  call: { label: 'To call', holds: ['To call'], empty: 'Nobody left to call.', calls: [] },
  back: { label: 'Call back', holds: ['Call back'], empty: 'Owners to call again.', calls: ['No answer', 'Call back'] },
  talks: { label: 'In talks', holds: ['In talks'], empty: 'Owners who will list with us.', calls: ['Interested'] },
  listed: { label: 'Listed', holds: ['Listed', 'Already listed'], empty: 'Leads that are now listings.', calls: [] },
  closed: { label: 'Closed', holds: ['Closed'], empty: 'Leased, sold or not interested.', calls: ['Not available', 'Refused'] },
  unread: { label: 'No number', holds: ['No number'], empty: 'Every lead has a number.', calls: [] },
};

export const columnLabel = (c: Column) => COLUMN[c].label;
export const columnTone = (c: Column): Tone => TONES[COLUMN[c].holds[0]];
export const columnEmpty = (c: Column) => COLUMN[c].empty;
export const columnOf = (t: Tarp): Column => COLUMNS.find((c) => COLUMN[c].holds.includes(statusOf(t))) ?? 'call';

/** The tarps that hold every word typed, a number however it is spaced. */
export function foundTarps(tarps: Tarp[], query: string): Tarp[] {
  const digits = query.replace(/\D/g, '');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);

  return tarps.filter((t) => {
    const text = [t.no, t.place, t.contact, t.property, t.notes, t.offer, ...t.numbers].join(' ').toLowerCase();

    return words.every((w) => text.includes(w)) || (digits.length >= 4 && /^[\d\s()+.-]+$/.test(query) && t.numbers.some((n) => n.replace(/\D/g, '').includes(digits) || (digitsOf(n) ?? '').includes(digits)));
  });
}

/** The tarps in each column, newest first. Those to call back come the soonest first. */
export function boardOf(tarps: Tarp[]): Record<Column, Tarp[]> {
  const board: Record<Column, Tarp[]> = { call: [], back: [], talks: [], listed: [], closed: [], unread: [] };

  for (const t of tarps) board[columnOf(t)].push(t);
  board.back.sort((a, b) => (dueOf(a) ?? '').localeCompare(dueOf(b) ?? ''));

  return board;
}

/**
 * What moving a tarp to a column takes. Where it stands follows from what happened to it, so a move says what did: how a
 * call went, that it was listed, or that the last of those was a mistake. `no` is why it cannot go there.
 */
export type Move =
  | { by: 'call'; outcomes: readonly Outcome[] }
  | { by: 'listing' | 'undo-call' | 'undo-listing' | 'number' }
  | { by: 'no'; why: string };

export function moveOf(t: Tarp, to: Column): Move | null {
  const from = columnOf(t);

  if (from === to) return null;

  if (t.listing) {
    const { listing: _listing, ...before } = t;
    const back = columnOf(before);

    return to === back ? { by: 'undo-listing' } : { by: 'no', why: `${t.no} is marked as listed. If it is not, move it back to ${columnLabel(back)} first.` };
  }

  if (to === 'listed') return { by: 'listing' };

  if (to === 'unread') return { by: 'no', why: `${t.no} has a number to call. To take it off, edit the lead.` };

  if (from === 'unread') return { by: 'number' };

  if (to === 'call') {
    return columnOf({ ...t, calls: t.calls.slice(0, -1) }) === 'call' ? { by: 'undo-call' } : { by: 'no', why: `${t.no} was called more than once, so it is no longer to call. Open it to take calls back.` };
  }

  const left = numbersToCall(t).length;

  if (!left) return { by: 'no', why: `Every number on ${t.no} was wrong. Edit the lead to add another.` };

  // With one number left, finding it wrong closes the tarp too.
  return { by: 'call', outcomes: to === 'closed' && left === 1 ? [...COLUMN.closed.calls, 'Wrong number'] : COLUMN[to].calls };
}

export const offerText = (o: Offer) => (o ? `For ${o.toLowerCase()}` : '');

/** What names a tarp in a list: the place, else what is on it. */
export const titleOf = (t: Pick<Tarp, 'place' | 'property' | 'contact'>) => t.place || t.property || t.contact || 'Place not noted';

/** "No answer, Nov 2, 2026 · again Nov 3, 2026" */
export function lastCallText(t: Tarp): string {
  const c = lastWord(t) ?? t.calls.at(-1);

  if (!c) return 'Not called yet';

  return `${c.outcome}, ${shortDate(c.at.slice(0, 10))}${c.again && statusOf(t) === 'Call back' ? ` · again ${shortDate(c.again)}` : ''}`;
}

export function tarpsLine(s: TerminalState, ctx: Ctx): string {
  const tarps = tarpsOf(s);

  if (!tarps.length) return 'Photos of “for lease” and “for sale” tarps, to call and turn into listings.';
  const due = tarps.filter((t) => isDue(t, ctx)).length;
  const toCall = tarps.filter((t) => statusOf(t) === 'To call').length;
  const made = tarps.filter((t) => statusOf(t) === 'Listed').length;

  return `${count(toCall, 'lead')} to call${due ? `, and ${due} due a call back` : ''}. ${made} of ${tarps.length} became ${made === 1 ? 'a listing' : 'listings'}.`;
}

export function tarpsFinding(s: TerminalState, ctx: Ctx): Finding | null {
  const due = tarpsOf(s).filter((t) => isDue(t, ctx)).length;

  return due ? { priority: 8, text: `${count(due, 'property owner')} ${due === 1 ? 'is' : 'are'} due a call back.` } : null;
}

/** How many wait for a caller: never called, or due a call back. */
export const waitingCalls = (s: TerminalState, ctx: Ctx) => tarpsOf(s).filter((t) => statusOf(t) === 'To call' || isDue(t, ctx)).length;

// ---------- adding and changing ----------

export type TarpDraft = {
  /** The tarp being changed, or '' for a new one. */
  editing: string;
  offer: Offer;
  /** One to a line. */
  numbers: string;
  contact: string;
  place: string;
  property: string;
  notes: string;
  taken: string;
  photos: Photo[];
};

export const newTarp = (): TarpDraft => ({ editing: '', offer: '', numbers: '', contact: '', place: '', property: '', notes: '', taken: '', photos: [] });

export const tarpDraftOf = (t: Tarp): TarpDraft => ({
  editing: t.no, offer: t.offer, numbers: t.numbers.join('\n'), contact: t.contact, place: t.place, property: t.property, notes: t.notes, taken: t.taken ?? '', photos: t.photos,
});

/** Whether there is anything left on a form for Claude to read off its photos (docs/adr/0102). */
export const unread = (d: TarpDraft) => !d.numbers.trim() || !d.offer || !d.property.trim();

/** A form with what Claude read in the boxes still empty. What a person put in stays. */
export const withRead = (d: TarpDraft, r: SignRead): TarpDraft => ({
  ...d, numbers: d.numbers.trim() ? d.numbers : r.numbers.join('\n'), offer: d.offer || r.offer, property: d.property.trim() ? d.property : r.property,
});

/** What Claude read, to hold against the photo before saving. */
export function readLine(r: SignRead): string {
  const read = [...r.numbers, offerText(r.offer), r.property].filter(Boolean);

  if (!read.length) return 'Claude found nothing it could read on the photo. Fill this in yourself.';

  return `Claude read: ${read.join(' · ')}. ${r.numbers.length ? 'Check every digit against the photo before you save.' : 'It found no phone number. Check the photo before you save.'}`;
}

/** The next numbers this year, after the last given out, which a deleted tarp's stays. */
function nextNos(s: TerminalState, ctx: Ctx, n: number): string[] {
  const year = `${TAG}-${thisYear(ctx)}-`;
  const used = [jsonText(raw(s).last), ...jsonObjects(raw(s).tarps).map((t) => jsonText(t.no))].filter((no) => no.startsWith(year));
  const nos: string[] = [];

  for (let i = 0; i < n; i++) nos.push(nextNumber([...used, ...nos.slice(-1)], year));

  return nos;
}

const withNew = (s: TerminalState, added: Tarp[]) => {
  const next = withTarps(s, added);

  return added.length ? withModuleData(next, ID, { ...raw(next), last: added[added.length - 1].no }) : next;
};

export function saveTarp(s: TerminalState, d: TarpDraft, ctx: Ctx): Change<Tarp> {
  const numbers = numbersIn(d.numbers);
  const [contact, place, property, notes] = [d.contact, d.place, d.property, d.notes].map((v) => v.trim());

  if (d.numbers.trim() && !numbers.length) throw new KeystoneError('Enter the number on the tarp in digits, like 0917 123 4567.', 'numbers');

  if (!numbers.length && !place && !d.photos.length) throw new KeystoneError('Enter the number on the tarp or its place, or add its photo.', 'numbers', 'place');

  if (d.taken && (!isISODate(d.taken) || d.taken > today(ctx))) throw new KeystoneError('Enter the day the photo was taken, today or before.', 'taken');
  const old = d.editing ? needed(s, d.editing) : undefined;
  const { taken: _taken, ...kept } = old ?? { no: nextNos(s, ctx, 1)[0], date: today(ctx), by: whoIs(ctx), calls: [] };
  const t: Tarp = { ...kept, offer: d.offer, numbers, contact, place, property, notes, photos: d.photos, ...(d.taken && { taken: d.taken }) };
  // What List-It said was of the numbers it had then.

  if (t.check && !sameNumbers(t, t.check)) delete t.check;

  // A text drafted from what the lead said before would say it to the owner.
  if (old?.text && JSON.stringify(aboutOf(old)) !== JSON.stringify(aboutOf(t))) delete t.text;
  const message = `${t.no} ${old ? 'changed' : 'added'}.`;

  return { state: logged(old ? withTarps(s, [t]) : withNew(s, [t]), TAG, `${t.no} ${old ? 'changed' : 'added'}${byWhom(ctx)}.`, ctx), record: t, message };
}

export function deleteTarp(s: TerminalState, no: string, ctx: Ctx): Change<Tarp> {
  const t = needed(s, no);
  const data = raw(s);
  const state = withModuleData(s, ID, { ...data, tarps: jsonObjects(data.tarps).filter((r) => r.no !== no) });

  return { state: logged(state, TAG, `${no} deleted${byWhom(ctx)}.`, ctx), record: t, message: `${no} deleted.` };
}

/** Where the photos of `t` that no other tarp shows are kept: the same photo on two tarps is one file. */
export function photosOnlyOf(s: TerminalState, t: Tarp): string[] {
  const elsewhere = new Set(tarpsOf(s).flatMap((o) => (o.no === t.no ? [] : o.photos.flatMap((p) => p.path ?? []))));

  return t.photos.flatMap((p) => (p.path && !elsewhere.has(p.path) ? [p.path] : []));
}

// ---------- the text to the owner ----------

/** The numbers a text reaches: mobile ones, and any abroad. A landline takes none. */
export const numbersToText = (t: Pick<Tarp, 'numbers' | 'calls'>): string[] => numbersToCall(t).filter((n) => /^(09|\+)/.test(digitsOf(n) ?? ''));

/** Whether its owner is still to be written to: somebody to reach, and nothing settled. */
export const wantsText = (t: Tarp) => !settled(t) && numbersToCall(t).length > 0;

/** The longest anything told of a lead may be: what the server takes of each (apps/server/src/owner-text.ts). */
const TOLD = 900;

/** What a text says of the property. */
const aboutOf = (t: Tarp) => ({
  offer: offerText(t.offer), property: t.property.slice(0, TOLD), place: t.place.slice(0, TOLD), contact: t.contact.slice(0, TOLD), notes: t.notes.slice(0, TOLD),
});

/** What Claude is told to write to this tarp's owner. Never a phone number, nor the calls that reached somebody else. */
export const askOf = (s: TerminalState, t: Tarp, ctx: Ctx): OwnerTextAsk => ({
  from: whoIs(ctx), company: companyOf(s).name, ...aboutOf(t),
  calls: t.calls.flatMap((c) => (c.outcome === 'Wrong number' ? [] : [`${shortDate(c.at.slice(0, 10))}: ${OUTCOME_WORDS[c.outcome].label}${c.note ? `. ${c.note}` : ''}`.slice(0, TOLD)])),
});

/**
 * Keeps a text on its tarp: one just drafted from `ask`, or one changed by hand (no `ask`). Kept, or not: a tarp deleted
 * while Claude was writing, or that says something else by now, is left as it is.
 */
export function keepText(s: TerminalState, no: string, body: string, ctx: Ctx, ask?: OwnerTextAsk): Change<boolean> {
  const t = tarpOf(s, no);

  if (!t || !body.trim() || (ask && JSON.stringify(askOf(s, t, ctx)) !== JSON.stringify(ask))) return { state: s, record: false, message: '' };

  return { state: withTarps(s, [{ ...t, text: { body: body.trim(), at: stamp(ctx.now()), by: whoIs(ctx) } }]), record: true, message: '' };
}

/** Opens the phone's messages with the text in it, ready to send. Both ?& so an iPhone and an Android read the body. */
export const smsLink = (number: string, body: string) => `sms:${digitsOf(number)}?&body=${encodeURIComponent(body)}`;

// ---------- calls ----------

export type CallDraft = { number: string; outcome: Outcome | ''; again: string; note: string };

/** Whether a call that went this way is followed by another, on a day the caller picks. */
export const callsAgain = (o: Outcome | '') => o === 'Call back' || o === 'No answer';

export function logCall(s: TerminalState, no: string, d: CallDraft, ctx: Ctx): Change<Tarp> {
  const t = needed(s, no);

  if (!t.numbers.includes(d.number) || !digitsOf(d.number)) throw new KeystoneError('Pick the number you called.', 'number');

  if (!d.outcome) throw new KeystoneError('Pick how the call went.', 'outcome');

  if (callsAgain(d.outcome) && (!isISODate(d.again) || d.again < today(ctx))) throw new KeystoneError('Pick the day to call again, today or later.', 'again');
  const note = d.note.trim();
  const call: Call = { at: stamp(ctx.now()), by: whoIs(ctx), number: d.number, outcome: d.outcome, ...(callsAgain(d.outcome) && { again: d.again }), ...(note && { note }) };
  const next: Tarp = { ...t, calls: [...t.calls, call] };

  // The log, which every member reads, names the tarp and how it went, never the owner or their number.
  return { state: logged(withTarps(s, [next]), TAG, `${no} called${byWhom(ctx)}: ${d.outcome.toLowerCase()}.`, ctx), record: next, message: `Call saved. ${no} is now ${statusOf(next).toLowerCase()}.` };
}

/** Takes back the last call, logged by mistake. */
export function undoCall(s: TerminalState, no: string, ctx: Ctx): Change<Tarp> {
  const t = needed(s, no);

  if (!t.calls.length) throw new KeystoneError(`${no} has no call to take back.`);
  const next: Tarp = { ...t, calls: t.calls.slice(0, -1) };

  return { state: logged(withTarps(s, [next]), TAG, `${no}: last call taken back${byWhom(ctx)}.`, ctx), record: next, message: `Last call taken back. ${no} is now ${statusOf(next).toLowerCase()}.` };
}

// ---------- listings ----------

const isWebLink = (link: string) => /^https:\/\/[^\s/]+\.[^\s/]+(\/\S*)?$/.test(link);

/** A Google Drive id: what List-It names a listing's folder by. */
const isFolder = (id: string) => /^[\w-]{10,}$/.test(id);

export const folderLink = (id: string) => `https://drive.google.com/drive/folders/${id}`;

export type ListingDraft = { kind: Listing['kind']; link: string };

/** How a tarp's listing is noted unless the caller says otherwise: made from it once its owner agreed, else one the company had. */
export const listingDraft = (t: Tarp, folder?: string): ListingDraft => ({ kind: folder && statusOf(t) !== 'In talks' ? 'had' : 'made', link: folder ? folderLink(folder) : '' });

export function markListed(s: TerminalState, no: string, d: ListingDraft, ctx: Ctx): Change<Tarp> {
  const t = needed(s, no);
  const link = d.link.trim();

  if (link && !isWebLink(link)) throw new KeystoneError('Paste the listing’s whole link, starting with https://.', 'link');
  const next: Tarp = { ...t, listing: { kind: d.kind, at: stamp(ctx.now()), by: whoIs(ctx), ...(link && { link }) } };
  const said = d.kind === 'made' ? 'became a listing' : 'was already a listing';

  return { state: logged(withTarps(s, [next]), TAG, `${no} ${said}, marked${byWhom(ctx)}.`, ctx), record: next, message: `${no} ${said}.` };
}

export function unmarkListed(s: TerminalState, no: string, ctx: Ctx): Change<Tarp> {
  const { listing: _listing, ...next } = needed(s, no);

  return { state: logged(withTarps(s, [next]), TAG, `${no} is no longer marked as listed${byWhom(ctx)}.`, ctx), record: next, message: `${no} is now ${statusOf(next).toLowerCase()}.` };
}

// ---------- is the number in List-It already ----------

/** The numbers to ask List-It about, in its own form: it knows none abroad. */
export const numbersToCheck = (t: Pick<Tarp, 'numbers'>): string[] => [...new Set(callable(t).filter((n) => !n.startsWith('+')))];

const sameNumbers = (t: Pick<Tarp, 'numbers'>, c: Check) => {
  const [now, then] = [new Set(numbersToCheck(t)), new Set(c.found.map((f) => f.number))];

  return now.size === then.size && [...now].every((n) => then.has(n));
};

/** Whether List-It should be asked again: never asked, or not since yesterday, about a tarp not settled. */
export const needsCheck = (t: Tarp, ctx: Ctx) => !settled(t) && numbersToCheck(t).length > 0 && (!t.check || t.check.at.slice(0, 10) < today(ctx));

/** The listings List-It has under this tarp's numbers, each once. */
export const matchesOf = (t: Tarp): string[] => [...new Set(t.check?.found.flatMap((f) => f.folders) ?? [])];

/** "2 listings", "None found", "Not checked" */
export function matchText(t: Tarp): string {
  if (!t.check) return 'Not checked';
  const n = matchesOf(t).length;

  return n ? count(n, 'listing') : 'None found';
}

/** Keeps what List-It answered. A tarp deleted, or whose numbers changed, since it was asked is left as it is. */
export function keepChecks(s: TerminalState, answers: { no: string; found: Check['found'] }[], ctx: Ctx): Change<number> {
  const at = stamp(ctx.now());

  const next = answers.flatMap(({ no, found }): Tarp[] => {
    const t = tarpOf(s, no);
    const check = { at, found: found.map((f) => ({ number: f.number, folders: f.folders.filter(isFolder) })) };

    return t && sameNumbers(t, check) ? [{ ...t, check }] : [];
  });

  return { state: withTarps(s, next), record: next.filter((t) => matchesOf(t).length).length, message: '' };
}

// ---------- many at once: photos, and a sheet of what is on them ----------

/** The columns a sheet may have, by the heading of each. */
const HEADINGS = ['photo', 'taken', 'lat', 'lng', 'place', 'offer', 'numbers', 'contact', 'property', 'notes', 'unsure', 'group'] as const;

type Row = Record<(typeof HEADINGS)[number], string>;

/** A CSV's rows of cells: quoted cells may hold commas, quotes written twice, and new lines. */
export function csvCells(text: string): string[][] {
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;

  const endCell = () => { rows[rows.length - 1].push(cell); cell = ''; };

  const body = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < body.length; i++) {
    const c = body[i];

    if (quoted) {
      if (c !== '"') cell += c;
      else if (body[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') endCell();
    else if (c === '\n') { endCell(); rows.push([]); } else if (c !== '\r') cell += c;
  }

  endCell();

  return rows.filter((r) => r.some((v) => v.trim()));
}

/** A sheet's rows by its headings, in any order. Refuses one that is not about tarps. */
export function sheetRows(text: string): Row[] {
  const [head = [], ...rows] = csvCells(text);
  const at = head.map((h) => h.trim().toLowerCase());

  if (!at.includes('photo') || !at.includes('numbers')) throw new KeystoneError('That sheet needs a heading row with at least “photo” and “numbers”.');
  const cell = (r: string[], c: string) => (at.includes(c) ? r[at.indexOf(c)] ?? '' : '').trim();

  return rows.map((r) => ({
    photo: cell(r, 'photo'), taken: cell(r, 'taken'), lat: cell(r, 'lat'), lng: cell(r, 'lng'), place: cell(r, 'place'), offer: cell(r, 'offer'), numbers: cell(r, 'numbers'),
    contact: cell(r, 'contact'), property: cell(r, 'property'), notes: cell(r, 'notes'), unsure: cell(r, 'unsure'), group: cell(r, 'group'),
  }));
}

function offerFrom(text: string): Offer {
  const lease = /lease|rent/i.test(text);
  const sale = /sale|sell/i.test(text);

  if (/both/i.test(text) || (lease && sale)) return 'Lease or sale';

  return lease ? 'Lease' : sale ? 'Sale' : '';
}

function spotFrom(r: Row): Tarp['spot'] {
  const [lat, lng] = [Number(r.lat), Number(r.lng)];

  return r.lat && r.lng && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : undefined;
}

/** What a sheet says is hard to read: words, or only yes or no. */
const unsureNote = (said: string) => (/^(no?|false|0)$/i.test(said) ? [] : [/^(y|yes|true|1)$/i.test(said) ? 'Something on it is hard to read.' : `Hard to read: ${said}`]);

/** A photo's file name without its ending or capitals: a photo made smaller for sharing keeps the first and not the rest. */
const stem = (name: string) => name.trim().toLowerCase().replace(/\.[a-z0-9]+$/, '');

export interface Imported {
  added: number;
  /** Tarps here already that got a photo they were missing. */
  filled: number;
  /** Photos and rows here already. */
  known: number;
}

/**
 * Tarps from photos, each kept already (`path`), and the rows of a sheet about them, if there is one. Rows with the same
 * `group` are one tarp. A photo no row names becomes a tarp of its own, its number to be read from it. What is here
 * already is left alone, but a photo it was missing is added, so the same files can be imported again.
 */
export function importTarps(s: TerminalState, rows: Row[], pictures: Required<Photo>[], ctx: Ctx): Change<Imported> {
  const here = tarpsOf(s);
  const paths = new Set(here.flatMap((t) => t.photos.flatMap((p) => p.path ?? [])));
  const named = new Map(rows.map((r) => [stem(r.photo), true]));
  const done: Imported = { added: 0, filled: 0, known: 0 };
  const changed = new Map<string, Tarp>();
  const added: Omit<Tarp, 'no'>[] = [];
  const blank = { date: today(ctx), by: whoIs(ctx), offer: '' as const, numbers: [], contact: '', place: '', property: '', notes: '', calls: [] };

  /** Puts a picture on a tarp here that names it and has none. */
  const fill = (picture: Required<Photo>): boolean => {
    const t = here.map((x) => changed.get(x.no) ?? x).find((x) => x.photos.some((p) => !p.path && stem(p.name) === stem(picture.name)));

    if (!t || paths.has(picture.path)) return false;
    paths.add(picture.path);
    changed.set(t.no, { ...t, photos: t.photos.map((p) => (!p.path && stem(p.name) === stem(picture.name) ? picture : p)) });
    done.filled += 1;

    return true;
  };

  const groups = new Map<string, Row[]>();

  rows.forEach((r, i) => {
    const key = r.group ? `group ${r.group.toLowerCase()}` : `row ${i}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  });

  for (const group of groups.values()) {
    const photos = group.filter((r) => r.photo).map((r): Photo => pictures.find((p) => stem(p.name) === stem(r.photo)) ?? { name: r.photo });
    const kept = photos.flatMap((p) => (p.path ? [{ name: p.name, path: p.path }] : []));

    // Here already: one of its photos is, or one goes by the name of a photo that is.
    if (photos.some((p) => (p.path && paths.has(p.path)) || here.some((t) => t.photos.some((x) => stem(x.name) === stem(p.name) && (!x.path || !p.path))))) {
      if (!kept.filter(fill).length) done.known += 1;
      continue;
    }

    kept.forEach((p) => paths.add(p.path));
    const all = (pick: (r: Row) => string) => [...new Set(group.map(pick).filter(Boolean))];
    const taken = all((r) => r.taken.slice(0, 10)).filter((d) => isISODate(d) && d <= today(ctx)).sort()[0];
    const spot = group.map(spotFrom).find(Boolean);
    const offers = new Set(group.map((r) => offerFrom(r.offer)).filter(Boolean));

    added.push({
      ...blank, photos, numbers: numbersIn(all((r) => r.numbers).join('\n')), contact: all((r) => r.contact).join(', '), place: all((r) => r.place)[0] ?? '',
      property: all((r) => r.property).join(', '), offer: offers.size > 1 ? 'Lease or sale' : [...offers][0] ?? '',
      notes: [...all((r) => r.notes), ...all((r) => r.unsure).flatMap(unsureNote)].join('\n'), ...(taken && { taken }), ...(spot && { spot }),
    });
  }

  for (const p of pictures.filter((x) => !named.has(stem(x.name)))) {
    if (paths.has(p.path)) done.known += 1;
    else if (!fill(p)) {
      paths.add(p.path);
      added.push({ ...blank, photos: [p] });
    }
  }

  const nos = nextNos(s, ctx, added.length);
  const tarps = added.map((t, i): Tarp => ({ no: nos[i], ...t }));

  done.added = tarps.length;

  if (!done.added && !done.filled) return { state: s, record: done, message: done.known ? 'Those are all here already.' : 'There was no lead in those files.' };

  const message = [
    done.added && `${count(done.added, 'lead')} added`, done.filled && `${count(done.filled, 'missing photo')} filled in`, done.known && `${done.known} here already`,
  ].filter(Boolean).join(', ');

  return { state: logged(withNew(withTarps(s, [...changed.values()]), tarps), TAG, `${message}${byWhom(ctx)}.`, ctx), record: done, message: `${message}.` };
}
