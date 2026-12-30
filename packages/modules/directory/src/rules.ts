import {
  addDays, addMonths, count, isISODate, KeystoneError, logged, recordOf, recordsOf, shortDate, today, DIRECTORY_TAG,
  type Change, type ClientContract, type ClientPaper, type Ctx, type DirectoryRecord, type Finding, type ISODate, type KeptFile, type TerminalState, type Tone, type WaitingItem,
} from '@keystone/core';

// A client's record (docs/adr/0100): their contracts and the papers they gave, kept on their directory record so that
// whoever opens the Directory, and nobody else, is sent them. Where a contract stands is worked out from its dates.

export const ID = 'directory';

/** How many days before its last day a contract is said to end soon, and a paper to expire. */
const SOON_DAYS = 30;

/** What contracts and papers are usually called, offered as they are typed. Anything else can be typed. */
export const CONTRACT_NAMES = ['Virtual Office', 'Office Lease'];
export const PAPER_NAMES = ['Valid ID', 'Business Permit', 'BIR Registration', 'SEC Registration', 'DTI Registration', 'Secretary’s Certificate', 'Authorization Letter'];

export interface Standing { status: string; tone: Tone }

const nameKey = (x: string) => x.trim().toLowerCase();

export const contractsOf = (d: DirectoryRecord): ClientContract[] => d.contracts ?? [];
export const papersOf = (d: DirectoryRecord): ClientPaper[] => d.papers ?? [];

/** Every file kept for a client, to remove with their record. */
export const filesOf = (d: DirectoryRecord): KeptFile[] => [...contractsOf(d).flatMap((c) => c.file ?? []), ...papersOf(d).map((p) => p.file)];

/** Whether another contract for the same thing goes on after this one ends. */
const renewed = (d: DirectoryRecord, c: ClientContract) =>
  !!c.until && contractsOf(d).some((x) => x.id !== c.id && nameKey(x.what) === nameKey(c.what) && (!x.until || x.until > c.until!));

const running = (c: ClientContract, day: ISODate) => c.from <= day && (!c.until || c.until >= day);

/** Whether a contract runs out within the month with nothing after it. */
const endsSoon = (d: DirectoryRecord, c: ClientContract, day: ISODate) => running(c, day) && !!c.until && c.until <= addDays(day, SOON_DAYS) && !renewed(d, c);

/** Where one contract stands today. */
export function contractStanding(d: DirectoryRecord, c: ClientContract, ctx: Ctx): Standing {
  const day = today(ctx);

  if (c.from > day) return { status: 'Not started', tone: 'neutral' };

  if (!running(c, day)) return { status: renewed(d, c) ? 'Renewed' : 'Ended', tone: 'neutral' };

  return endsSoon(d, c, day) ? { status: 'Ends soon', tone: 'warn' } : { status: 'Active', tone: 'good' };
}

/** A client's contracts in one word, as the register shows it, and the day it turns on, if any: the first to end soon, or the last to end. */
export function clientStanding(d: DirectoryRecord, ctx: Ctx): Standing & { until?: ISODate } {
  const day = today(ctx);
  const all = contractsOf(d);
  const now = all.filter((c) => running(c, day));
  const soon = now.filter((c) => endsSoon(d, c, day)).map((c) => c.until!).sort()[0];

  if (!all.length) return { status: 'No contract', tone: 'neutral' };

  if (soon) return { status: 'Ends soon', tone: 'warn', until: soon };

  if (now.length) return { status: 'Active', tone: 'good', until: lastDay(now) };

  return all.some((c) => c.from > day) ? { status: 'Not started', tone: 'neutral' } : { status: 'Ended', tone: 'neutral', until: lastDay(all) };
}

/** The last day of the contract that runs the longest; none when one has no end. */
export const lastDay = (contracts: readonly ClientContract[]): ISODate | undefined =>
  (contracts.some((c) => !c.until) ? undefined : contracts.map((c) => c.until!).sort().at(-1));

/** Where a paper that expires stands, or nothing to say while it is good. */
export function paperStanding(p: ClientPaper, ctx: Ctx): Standing | null {
  const day = today(ctx);

  if (!p.until || p.until > addDays(day, SOON_DAYS)) return null;

  return p.until < day ? { status: 'Expired', tone: 'bad' } : { status: 'Expires soon', tone: 'warn' };
}

// ---------- changing them ----------

function client(s: TerminalState, code: string): DirectoryRecord {
  const d = recordOf(s, code);

  if (d?.type !== 'Client') throw new KeystoneError(`${code} is not a client in the directory any more.`);

  return d;
}

const withClient = (s: TerminalState, d: DirectoryRecord, text: string, ctx: Ctx): TerminalState =>
  logged({ ...s, dir: s.dir.map((x) => (x.code === d.code ? d : x)) }, DIRECTORY_TAG, text, ctx);

export interface ContractDraft { editing?: string; what: string; from: string; until: string; note: string }

/** A new contract: their first is for a virtual office, as most are, and ends when they are billed until. */
export const newContract = (ctx: Ctx, until = ''): ContractDraft => ({ what: CONTRACT_NAMES[0], from: today(ctx), until, note: '' });

export const contractDraftOf = (c: ClientContract): ContractDraft => ({ editing: c.id, what: c.what, from: c.from, until: c.until ?? '', note: c.note ?? '' });

/** The contract after this one: the same thing from the day after it ends, for as many whole months, if it ran for whole months. */
export function renewalOf(c: ClientContract, ctx: Ctx): ContractDraft {
  if (!c.until) return { what: c.what, from: today(ctx), until: '', note: '' };
  const from = addDays(c.until, 1);
  const months = (Number(from.slice(0, 4)) - Number(c.from.slice(0, 4))) * 12 + Number(from.slice(5, 7)) - Number(c.from.slice(5, 7));
  const whole = months > 0 && addMonths(c.from, months) === from;

  return { what: c.what, from, until: whole ? addDays(addMonths(from, months), -1) : '', note: '' };
}

/** Whether a contract can be renewed: it has a last day, and nothing goes on after it. */
export const canRenew = (d: DirectoryRecord, c: ClientContract) => !!c.until && !renewed(d, c);

/** Adds a contract, or saves a change to one. `file` is its signed copy when one was just picked; without it, it keeps the one it has. */
export function saveContract(s: TerminalState, code: string, draft: ContractDraft, file: KeptFile | undefined, ctx: Ctx): Change<ClientContract> {
  const d = client(s, code);
  const all = contractsOf(d);
  const before = draft.editing ? all.find((c) => c.id === draft.editing) : undefined;
  const what = draft.what.trim();
  const note = draft.note.trim();

  if (draft.editing && !before) throw new KeystoneError('This contract was removed since you opened it.');

  if (!what) throw new KeystoneError('Enter what the contract is for.', 'what');

  if (!isISODate(draft.from)) throw new KeystoneError('Enter the day the contract starts.', 'from');

  if (draft.until && draft.until < draft.from) throw new KeystoneError('The contract ends before it starts.', 'until');
  const signed = file ?? before?.file;

  const contract: ClientContract = {
    id: before?.id ?? String(Math.max(0, ...all.map((c) => Number(c.id))) + 1), what, from: draft.from,
    ...(draft.until && { until: draft.until }), ...(note && { note }), ...(signed && { file: signed }),
  };

  const contracts = before ? all.map((c) => (c.id === before.id ? contract : c)) : [...all, contract];

  return {
    state: withClient(s, { ...d, contracts }, `${d.code} ${d.name}: ${what} contract ${before ? 'updated' : 'added'}, ${datesOf(contract)}.`, ctx),
    record: contract, message: `${what} contract ${before ? 'updated' : 'added'}.`,
  };
}

/** Takes a contract off the record. The screen then removes its signed copy. */
export function removeContract(s: TerminalState, code: string, id: string, ctx: Ctx): Change<ClientContract> {
  const d = client(s, code);
  const contract = contractsOf(d).find((c) => c.id === id);

  if (!contract) throw new KeystoneError('This contract is removed already.');

  return {
    state: withClient(s, { ...d, contracts: contractsOf(d).filter((c) => c.id !== id) }, `${d.code} ${d.name}: ${contract.what} contract removed.`, ctx),
    record: contract, message: `${contract.what} contract removed.`,
  };
}

/** Adds a paper with its file. */
export function addPaper(s: TerminalState, code: string, draft: { what: string; until: string }, file: KeptFile, ctx: Ctx): Change<ClientPaper> {
  const d = client(s, code);
  const what = draft.what.trim();

  if (!what) throw new KeystoneError('Enter what the document is.', 'what');
  const paper: ClientPaper = { what, ...(draft.until && { until: draft.until }), file };

  return { state: withClient(s, { ...d, papers: [...papersOf(d), paper] }, `${d.code} ${d.name}: ${what} added.`, ctx), record: paper, message: `${what} added.` };
}

/** Takes a paper off the record, by where its file is kept. The screen then removes the file. */
export function removePaper(s: TerminalState, code: string, path: string, ctx: Ctx): Change<ClientPaper> {
  const d = client(s, code);
  const paper = papersOf(d).find((p) => p.file.path === path);

  if (!paper) throw new KeystoneError('This document is removed already.');

  return {
    state: withClient(s, { ...d, papers: papersOf(d).filter((p) => p !== paper) }, `${d.code} ${d.name}: ${paper.what} removed.`, ctx),
    record: paper, message: `${paper.what} removed.`,
  };
}

/** "Jan 1, 2026 to Dec 31, 2026", or "from Jan 1, 2026" with no last day. */
export const datesOf = (c: Pick<ClientContract, 'from' | 'until'>) => (c.until ? `${shortDate(c.from)} to ${shortDate(c.until)}` : `from ${shortDate(c.from)}`);

// ---------- what the Directory tells Overview and Home ----------

interface Ending { d: DirectoryRecord; contract: ClientContract; until: ISODate }

/** The clients with a contract that runs out within the month with nothing after it, the soonest first, each once. */
function endingSoon(s: TerminalState, ctx: Ctx): Ending[] {
  const day = today(ctx);

  return recordsOf(s, 'Client').flatMap((d) => {
    const [contract] = contractsOf(d).filter((c) => endsSoon(d, c, day)).sort((a, b) => a.until!.localeCompare(b.until!));

    return contract?.until ? [{ d, contract, until: contract.until }] : [];
  }).sort((a, b) => a.until.localeCompare(b.until));
}

export function directoryFinding(s: TerminalState, ctx: Ctx): Finding | null {
  const ending = endingSoon(s, ctx);
  const [first] = ending;

  if (!first) return null;

  return { priority: 12, text: `${first.d.name}’s ${first.contract.what} contract ends ${shortDate(first.until)}.${ending.length > 1 ? ` One of ${count(ending.length, 'contract')} ending soon.` : ''}` };
}

export const directoryWaiting = (s: TerminalState, ctx: Ctx): WaitingItem[] => endingSoon(s, ctx).map(({ d, contract, until }, i) => ({
  no: d.code, who: `${d.name} · ${contract.what} contract ends ${shortDate(until)}`, amount: null, status: 'Ends soon', tone: 'warn', rank: 5 + i / 100,
}));
