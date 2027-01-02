import {
  addDays, changeEach, companyOf, count, KeystoneError, lineDraft, lineDraftOf, lineItemsOf, linesBlank, linesFromDraft, logged, nameOf, newestFirst,
  percent, peso, recordsOf, shortDate, signerOf, sumCentavos, toCentavos, today,
  type BankAccount, type Centavos, type Change, type Ctx, type Editing, type Figure, type Finding, type LineDraft,
  type ISODate, type MonthlyBilling, type Payment, type Statement, type StatementPayments,
  type ClientBilling, type Reference, type TerminalState, type Tone, type WaitingItem, earlier, rememberedLines,
} from '@keystone/core';
import { billingDate, cycleOf, dueDate, firstCycle, leadsMonths, monthlyClient, monthlyClients, repeatOf, untilWords, withoutPlan, withPlan, type MonthlyClient } from './monthly';
import { monthOf, monthsBetween, withMonthsMoved } from './months';

// Billing statements: receivables from clients, printed as the company's Billing
// Statement, with VAT and expanded withholding. Reads the directory for clients, their
// tax setup and who to address.

export interface StatementTotals { subtotal: Centavos; vat: Centavos; ewt: Centavos; due: Centavos }

/** This module's id, written once: its route, its ModuleDef.id and its draft key. */
export const ID = 'billing';

/** The tag its activity-log lines carry. */
export const TAG = 'BS';

export const STATEMENT_STATUSES = ['Sent', 'Paid', 'Overdue', 'Void'] as const;

export type StatementStatus = (typeof STATEMENT_STATUSES)[number];

const TONES: Record<StatementStatus, Tone> = { Sent: 'neutral', Paid: 'good', Overdue: 'bad', Void: 'neutral' };

/** How a statement's status reads at a glance. One saved with a status this build does not know reads as neutral. */
export function statementTone(status: string): Tone {
  const known = STATEMENT_STATUSES.find((s) => s === status);

  return known ? TONES[known] : 'neutral';
}

/** What a monthly client's next statement reads once its date has come: filled in, not sent. No saved statement has it. */
export const READY = 'Ready';

export const VAT_RATE = 12;

/**
 * A statement saved before Bill to was typed names its client by directory code; that record is kept. A typed name is
 * no code, so it keeps nothing.
 */
export const refersTo: Reference = { tag: TAG, codes: (s) => s.bs.map((b) => b.client) };

/** The expanded withholding tax rates a statement can withhold, in percent: 2 on services, 5 on rentals and fees. */
export const EWT_RATES = [2, 5] as const;

/** The rate a new statement withholds, until another is picked. */
export const EWT_RATE = 2;

/** What a statement saved before it kept its own rate withheld. */
const OLDER_EWT_RATE = 5;

/** The percent of EWT a statement withholds when `ewt` is on: its own, or 5 on one saved before it kept one. */
export const ewtRateOf = (b: Pick<Statement, 'ewtRate'>) => b.ewtRate ?? OLDER_EWT_RATE;

/** VAT is added and EWT withheld, both on the subtotal. */
export function statementTotals(b: Pick<Statement, 'lines' | 'vat' | 'ewt' | 'ewtRate'>): StatementTotals {
  const subtotal = sumCentavos(b.lines, (l) => toCentavos(l.amt));
  const vat = b.vat ? percent(subtotal, VAT_RATE) : 0;
  const ewt = b.ewt ? percent(subtotal, ewtRateOf(b)) : 0;

  return { subtotal, vat, ewt, due: subtotal + vat - ewt };
}

/** Invoice numbers are 888 and the statement's date as month, day and year, with no dash: 888112426. */
const SERIES = '888';

/** A statement date as the invoice number writes it: "2026-11-24" → "112426". */
const mmddyy = (date: ISODate) => `${date.slice(5, 7)}${date.slice(8, 10)}${date.slice(2, 4)}`;

/**
 * The invoice number for a statement dated `date`: 888 and the date as month, day and year (888112426). A second
 * statement that day is 8881124262, a third 8881124263, and on, the count straight after the date with no dash: always
 * longer than a date's number, so never one. Older numbers (888-112426, 010100-2026) keep theirs.
 */
export function nextStatementNo(s: TerminalState, date: ISODate): string {
  const first = `${SERIES}${mmddyy(date)}`;
  const used = new Set(s.bs.map((b) => b.no));

  if (!used.has(first)) return first;
  let n = 2;

  while (used.has(`${first}${n}`)) n++;

  return `${first}${n}`;
}

/**
 * The statement with its date changed. A new statement still showing the number its old date gave takes the new
 * date's; a number typed by hand is kept.
 */
export function withStatementDate(s: TerminalState, d: StatementDraft, date: string): StatementDraft {
  const auto = !d.editing && (!d.no.trim() || d.no === nextStatementNo(s, d.date));

  return { ...d, date, no: auto && date ? nextStatementNo(s, date) : d.no };
}

export const statementsNewestFirst = (s: TerminalState) => newestFirst(s.bs);

/** The statements as saved, the last saved first: the register keeps them in the order they were saved. */
const lastSavedFirst = (s: TerminalState) => [...s.bs].reverse();

/** Repeated details (docs/adr/0053): the charges billed before, each once, at the quantity and unit price last billed. */
export const rememberedCharges = (s: TerminalState) => rememberedLines(lastSavedFirst(s).flatMap((b) => b.lines));

/** Why a saved statement can no longer be changed, or null while it can (sent, and not yet paid or overdue). */
export const statementLock = (b: Statement): string | null => (b.status === 'Sent' ? null : `${b.no} is ${b.status.toLowerCase()} and can no longer be changed. Save it as a new statement instead.`);

export const outstanding = (s: TerminalState) => s.bs.filter((b) => b.status === 'Sent' || b.status === 'Overdue');
export const overdue = (s: TerminalState) => s.bs.filter((b) => b.status === 'Overdue');
export const outstandingTotal = (s: TerminalState) => sumCentavos(outstanding(s), (b) => statementTotals(b).due);

export interface StatementDraft extends Editing {
  no: string; date: string; invoiceDate: string; due: string; paymentMode: string; client: string; address: string; tin: string; attention: string;
  lines: LineDraft[]; vat: boolean; ewt: boolean; ewtRate: number; notes: string; note: string; penalty: string;
  prepared: string; checked: string; approved: string;
  preparedPos: string; checkedPos: string; approvedPos: string;
  /** Billed every month (docs/adr/0098), and the contract's last day, "" for none. */
  monthly: boolean; until: string;
  /** The monthly client it belongs to, and the month it bills when it was filled in for one. */
  series?: string; month?: string;
}

/**
 * A blank statement, from Company Details: its payment instructions and days to pay (no due date until set), and no
 * notes or mode of payment until they are typed. It
 * is prepared by whoever is signed in; the other signatories start as the last statement's (Company Details' names
 * before the first), and every signatory's position as the last statement's. With `accounts` (those Bank Accounts keeps), it pays into the account the last statement named,
 * as a new voucher is drawn on the last voucher's bank, or else the one Company Details' instructions name, or else
 * the first kept.
 */
export function newStatement(s: TerminalState, ctx: Ctx, accounts: BankAccount[] = []): StatementDraft {
  const d = companyOf(s);
  const last = s.bs.at(-1);
  const t = today(ctx);
  const account = paidInto(last?.notes ?? '', accounts) ?? paidInto(d.paymentInstructions, accounts) ?? accounts[0];

  return {
    no: nextStatementNo(s, t), date: t, invoiceDate: t, due: d.dueInDays ? addDays(t, d.dueInDays) : '', paymentMode: '', client: '',
    address: '', tin: '', attention: '', lines: [lineDraft()], vat: false, ewt: false, ewtRate: EWT_RATE,
    notes: account ? payInto(d.paymentInstructions, account) : d.paymentInstructions, note: '', penalty: d.billingTerms,
    prepared: signerOf(ctx) ?? last?.prepared ?? d.preparedBy, checked: last?.checked ?? d.checkedBy, approved: last?.approved ?? d.approvedBy,
    preparedPos: last?.preparedPos ?? '', checkedPos: last?.checkedPos ?? '', approvedPos: last?.approvedPos ?? '',
    monthly: false, until: '',
  };
}

/**
 * A saved statement back in the form. One saved before it kept its own payment instructions takes Company Details'; its
 * notes are its own, or none; one saved before
 * Bill to was typed names its client by directory code, and comes back with that client's name.
 */
/**
 * Nothing typed worth keeping as a draft (docs/adr/0041): a new statement with no one billed, no address, TIN or Attention,
 * and no charge. One editing a saved statement is never blank.
 */
export const statementDraftBlank = (d: StatementDraft) =>
  !d.editing && !d.client.trim() && !d.address.trim() && !d.tin.trim() && !d.attention.trim() && linesBlank(d.lines);

/** What the Drafts list calls a saved statement draft: who it bills, and what it comes to so far. */
export const statementDraftTitle = (d: StatementDraft) => `${d.client.trim() || 'No client yet'} · ${peso(statementTotals(statementOf(d)).due)}`;

/**
 * A saved draft back in the form (docs/adr/0041): what was saved over a new statement, so a field it lacks starts as a
 * new one's does, its charges as typed, and the next invoice number, since a draft has none, unless it edits a saved
 * statement.
 */
export function statementDraftFrom(s: TerminalState, ctx: Ctx, accounts: BankAccount[], saved: Partial<StatementDraft>): StatementDraft {
  const fresh = newStatement(s, ctx, accounts);

  // A new statement takes the next number; one editing a saved statement keeps the number typed on it.
  return { ...fresh, ...saved, lines: linesFromDraft(saved.lines), no: saved.editing ? saved.no || saved.editing : nextStatementNo(s, saved.date || fresh.date) };
}

export const statementDraftOf = (b: Statement, s: TerminalState): StatementDraft => ({
  editing: b.no, no: b.no, date: b.date, invoiceDate: b.invoiceDate ?? b.date, due: b.due, paymentMode: b.paymentMode ?? '', client: nameOf(s, b.client),
  address: b.address ?? '', tin: b.tin ?? '', attention: b.attention ?? '', lines: b.lines.map(lineDraftOf), vat: b.vat, ewt: b.ewt, ewtRate: ewtRateOf(b),
  notes: b.notes ?? companyOf(s).paymentInstructions, note: b.note ?? '', penalty: b.penalty ?? companyOf(s).billingTerms,
  prepared: b.prepared ?? '', checked: b.checked ?? '', approved: b.approved ?? '',
  preparedPos: b.preparedPos ?? '', checkedPos: b.checkedPos ?? '', approvedPos: b.approvedPos ?? '',
  // An earlier month's place among them is not the form's to change: only the latest says how the next is filled in.
  ...(b.repeat && leadsMonths(s, b) ? { monthly: true, until: b.repeat.until ?? '', series: b.repeat.id } : { monthly: false, until: '' }),
});

/** The signatories' positions, which a statement keeps only when they are typed in. */
const POSITIONS = ['preparedPos', 'checkedPos', 'approvedPos'] as const;

export function statementOf(d: StatementDraft, status: StatementStatus = 'Sent'): Statement {
  const b: Statement = {
    no: d.no.trim(), date: d.date, invoiceDate: d.invoiceDate, due: d.due, client: d.client.trim(), attention: d.attention.trim(),
    lines: lineItemsOf(d.lines, 'unit'), vat: d.vat, ewt: d.ewt, ewtRate: d.ewtRate, notes: d.notes, penalty: d.penalty.trim(),
    prepared: d.prepared.trim(), checked: d.checked.trim(), approved: d.approved.trim(), status,
  };

  for (const key of POSITIONS) {
    const value = d[key].trim();

    if (value) b[key] = value;
  }

  const address = d.address.trim();
  const tin = d.tin.trim();
  const paymentMode = d.paymentMode.trim();
  const note = d.note.trim();

  if (address) b.address = address;

  if (tin) b.tin = tin;

  if (paymentMode) b.paymentMode = paymentMode;

  // Notes are optional: a statement with none typed keeps none, and its paper has no Notes.
  if (note) b.note = note;

  return b;
}

// ---------- the account a client pays into (when Bank Accounts is installed) ----------

/** The account lines of the payment instructions, in the order they are written. */
const ACCOUNT_LINES: [label: string, value: (a: BankAccount) => string][] = [
  ['Bank', (a) => (a.branch ? `${a.bank}, ${a.branch}` : a.bank)],
  ['Account Name', (a) => a.name],
  ['Account Number', (a) => a.number],
];

/** "Account Number: 4011 0258 68" → "Account Number"; any other line → undefined. */
const accountLineOf = (line: string) => ACCOUNT_LINES.find(([label]) => new RegExp(`^\\s*${label}\\s*:`, 'i').test(line))?.[0];

/** An account number by its letters and digits, so "4011-0258-68" and "4011 0258 68" are the same account. */
const numberKey = (n: string) => n.replace(/[^0-9a-z]/gi, '').toLowerCase();

/**
 * The payment instructions with their account lines (Bank, Account Name, Account Number) naming this account, where
 * the first of them was; the rest of the text is kept. Text with no account lines gets them at the top.
 */
export function payInto(notes: string, a: BankAccount): string {
  const lines = notes.split('\n');
  const block = ACCOUNT_LINES.map(([label, value]) => `${label}: ${value(a)}`);
  const at = lines.findIndex((l) => accountLineOf(l));

  if (at < 0) return notes.trim() ? [...block, '', ...lines].join('\n') : block.join('\n');
  const rest = lines.filter((l) => !accountLineOf(l));
  rest.splice(at, 0, ...block);

  return rest.join('\n');
}

/** The account the payment instructions name on their Account Number line, if it is one of these. */
export function paidInto(notes: string, accounts: BankAccount[]): BankAccount | undefined {
  const line = notes.split('\n').find((l) => accountLineOf(l) === 'Account Number');
  const key = line ? numberKey(line.slice(line.indexOf(':') + 1)) : '';

  return key ? accounts.find((a) => numberKey(a.number) === key) : undefined;
}

/** The directory client a typed Bill to names, by its name however it is capitalised or spaced at the ends. */
export const clientNamed = (s: TerminalState, typed: string) => {
  const key = typed.trim().toLowerCase();

  return key ? recordsOf(s, 'Client').find((c) => c.name.trim().toLowerCase() === key) : undefined;
};

/**
 * Bill to as typed. Typing a directory client's name sets VAT, EWT and who to address from its record, and its TIN when
 * the record has one; any other name leaves them as they are, to be set by hand. An address still blank is the one last
 * billed, or else the record's.
 */
export function withClient(s: TerminalState, d: StatementDraft, client: string): StatementDraft {
  const c = clientNamed(s, client);
  const named = c ? { ...d, client, tin: c.tin.trim() || d.tin, attention: c.attention ?? '', vat: c.vat ?? false, ewt: c.ewt ?? false } : { ...d, client };
  const last = lastStatementTo(s, client);

  if (!last) return c && !named.address.trim() ? { ...named, address: c.detail } : named;
  // A client billed before (docs/adr/0053): their last statement fills what is still blank, and, for one not in the
  // directory, its VAT and withholding.
  const blank = (typed: string, kept: string | undefined) => (typed.trim() ? typed : kept ?? '');

  return {
    ...named, address: blank(named.address, last.address || c?.detail), tin: blank(named.tin, last.tin), attention: blank(named.attention, last.attention),
    paymentMode: blank(named.paymentMode, last.paymentMode), ...(!c && { vat: last.vat, ewt: last.ewt, ewtRate: last.ewtRate }),
  };
}

/** A name as names are told apart: whatever its capitals and spaces. */
const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** The last statement billed to this name, whatever its capitals and spaces, if any. */
export function lastStatementTo(s: TerminalState, typed: string): Statement | undefined {
  const key = nameKey(typed);

  return key ? lastSavedFirst(s).find((b) => nameKey(nameOf(s, b.client)) === key) : undefined;
}

/** Repeated details (docs/adr/0053): what the form's fields offer as they are typed, from the statements saved before. */
export function earlierStatementEntries(s: TerminalState) {
  const saved = lastSavedFirst(s);

  return {
    clients: earlier([...saved.map((b) => nameOf(s, b.client)), ...recordsOf(s, 'Client').map((c) => c.name)]),
    attention: earlier(saved.map((b) => b.attention)),
    paymentModes: earlier(saved.map((b) => b.paymentMode)),
    notes: earlier(saved.map((b) => b.note)),
  };
}

// ---------- clients billed every month (docs/adr/0098) ----------

/**
 * Bill every month ticked or not. Ticked on a new statement still dated today, it goes on the company's billing day,
 * the 27th, due the 1st after it, with that day's number; dates set by hand are kept.
 */
export function withMonthly(s: TerminalState, d: StatementDraft, monthly: boolean, ctx: Ctx): StatementDraft {
  if (!monthly || d.editing || d.series || d.date !== today(ctx)) return { ...d, monthly };
  const month = firstCycle(ctx);

  return { ...withStatementDate(s, d, billingDate(month)), invoiceDate: billingDate(month), due: dueDate(month), monthly };
}

/** The months a new statement joins or starts: none unless Bill every month is ticked. */
function newMonth(s: TerminalState, b: Statement, d: StatementDraft): MonthlyBilling | undefined {
  if (!d.monthly) return undefined;

  if (!d.series) return repeatOf(s, b, cycleOf(b.date), d.until);

  // Stopped by someone since the form was opened: it is a statement on its own.
  if (!s.bs.some((x) => x.repeat?.id === d.series)) return undefined;
  const before = monthlyClient(s, d.series);
  const of = { id: d.series, before: before?.plan };

  // Filled in for a month: it bills that month, whatever day it ends up dated.
  if (d.month) return repeatOf(s, b, d.month, d.until, of);

  // A copy of one of their statements (Save as new) is their next month when it is dated after the last one billed, and
  // otherwise a statement on its own: a second one in a month is not another month.
  return !before || cycleOf(b.date) > before.plan.month ? repeatOf(s, b, cycleOf(b.date), d.until, of) : undefined;
}

interface EditedMonths { state: TerminalState; repeat?: MonthlyBilling }

/** A saved statement's months after an edit, and the register with what the edit changed for their other statements. */
function editedMonths(s: TerminalState, original: Statement, b: Statement, d: StatementDraft): EditedMonths {
  const { repeat } = original;

  if (!repeat) return { state: s, repeat: d.monthly ? repeatOf(s, b, cycleOf(b.date), d.until) : undefined };

  if (!leadsMonths(s, original)) return { state: s, repeat };

  if (!d.monthly) return { state: withoutPlan(s, repeat.id) };
  const kept = repeatOf({ ...s, bs: s.bs.filter((x) => x.no !== original.no) }, b, repeat.month, d.until, { id: repeat.id, before: repeat });

  return { state: withPlan(s, repeat.id, { until: kept.until }), repeat: kept };
}

/**
 * The next month's statement for a client billed monthly, filled in from their last: its charges with the months they
 * name moved on, dated the 27th and due the 1st, and the next invoice number. Nothing is saved until the form is.
 */
export function nextMonthDraft(s: TerminalState, c: MonthlyClient, ctx: Ctx, no = nextStatementNo(s, c.date)): StatementDraft {
  const { last } = c;
  const from = statementDraftOf(last, s);
  const on = monthsBetween(c.plan.month, c.month);
  const billed = monthOf(last.date);
  const prepared = signerOf(ctx) ?? from.prepared;

  return {
    ...from, editing: undefined, no, date: c.date, invoiceDate: c.date, due: c.due,
    lines: from.lines.map((l) => ({ ...l, desc: withMonthsMoved(l.desc, billed, on) })), note: withMonthsMoved(from.note, billed, on),
    prepared, preparedPos: prepared === from.prepared ? from.preparedPos : '',
    monthly: true, until: c.plan.until ?? '', series: c.plan.id, month: c.month,
  };
}

export interface ReadyStatement { client: MonthlyClient; name: string; draft: StatementDraft; due: Centavos }

/** The statements filled in and waiting to be checked and sent: each monthly client's next, once its date has come. */
export function readyStatements(s: TerminalState, ctx: Ctx): ReadyStatement[] {
  const due = monthlyClients(s).filter((c) => !c.ended && c.date <= today(ctx)).sort((a, b) => a.date.localeCompare(b.date));
  let numbered = s;

  return due.map((client) => {
    const draft = nextMonthDraft(numbered, client, ctx);

    // The next one that is dated the same day takes the number after this one.
    numbered = { ...numbered, bs: [...numbered.bs, statementOf(draft)] };

    return { client, name: nameOf(s, client.last.client), draft, due: statementTotals(statementOf(draft)).due };
  });
}

/** Bills the client of a saved statement every month from it on, even one already paid: nothing it prints changes. */
export function startMonthly(s: TerminalState, no: string, until: string, ctx: Ctx): Change<Statement> {
  const b = s.bs.find((x) => x.no === no);

  if (!b) throw new KeystoneError(`${no} is not in the register.`);

  if (b.status === 'Void') throw new KeystoneError(`${no} is void. Bill every month from a statement that stands.`);

  if (b.repeat) throw new KeystoneError(`${nameOf(s, b.client)} is already billed every month from ${no}.`);
  const updated: Statement = { ...b, repeat: repeatOf(s, b, cycleOf(b.date), until) };
  const name = nameOf(s, b.client);

  return {
    state: logged({ ...s, bs: s.bs.map((x) => (x.no === no ? updated : x)) }, TAG, `${name} billed every month from ${no}, ${untilWords(until)}.`, ctx),
    record: updated, message: `${name} is billed every month, ${untilWords(until)}.`,
  };
}

/** A client billed monthly, or the refusal when someone stopped it since. */
function planned(s: TerminalState, id: string): MonthlyClient & { name: string } {
  const c = monthlyClient(s, id);

  if (!c) throw new KeystoneError('This client is not billed every month any more.');

  return { ...c, name: nameOf(s, c.last.client) };
}

/** A contract renewed or cut short: its last day changed, or "" for none. */
export function setContractEnd(s: TerminalState, id: string, until: string, ctx: Ctx): Change<string> {
  const c = planned(s, id);

  if (until && until < c.last.date) throw new KeystoneError(`The contract ends before their last statement, dated ${shortDate(c.last.date)}.`, 'until');
  const text = `${c.name} is billed every month, ${untilWords(until)}.`;

  return { state: logged(withPlan(s, id, { until: until || undefined }), TAG, text, ctx), record: id, message: text };
}

/** Passes over a client's next month with no statement (billed by hand, or not billed). */
export function skipMonth(s: TerminalState, id: string, month: string, ctx: Ctx): Change<string> {
  const c = planned(s, id);

  if (c.month !== month) throw new KeystoneError(`${shortDate(billingDate(month))} is not ${c.name}’s next statement any more.`);

  return { state: logged(withPlan(s, id, { skipped: month }), TAG, `${shortDate(c.date)} skipped for ${c.name}: no statement.`, ctx), record: id, message: `${shortDate(c.date)} skipped for ${c.name}.` };
}

/** Bills a client monthly no more. Their statements stay as they are. */
export function stopMonthly(s: TerminalState, id: string, ctx: Ctx): Change<string> {
  const { name } = planned(s, id);

  return { state: logged(withoutPlan(s, id), TAG, `${name} billed every month no more.`, ctx), record: id, message: `${name} is not billed every month any more.` };
}

export function saveStatement(s: TerminalState, d: StatementDraft, ctx: Ctx, asNew = false): Change<Statement> {
  const b = statementOf(d);
  const t = statementTotals(b);

  // Each charge kept with no quantity, by its line on the form: lineItemsOf drops a blank line, so it is read one line at a time.
  const noQuantity = d.lines.flatMap((l, i) => (lineItemsOf([l], 'unit').some((x) => !x.qty) ? [`lines.${i}.qty`] : []));

  if (noQuantity.length) throw new KeystoneError('Enter a quantity above zero on every charge.', ...noQuantity);

  if (!b.lines.length || t.subtotal <= 0) throw new KeystoneError('Add at least one charge with an amount.', 'lines.0.amount');

  if (!b.client) throw new KeystoneError('Enter who the statement is billed to.', 'client');

  if (b.ewt && !EWT_RATES.some((r) => r === b.ewtRate)) throw new KeystoneError(`Withhold ${EWT_RATES.join('% or ')}% EWT.`, 'ewtRate');

  // A new statement has no due date until Company Details says how many days clients have to pay.
  if (!b.due) throw new KeystoneError('Enter the due date.', 'due');

  if (b.due < (b.invoiceDate ?? b.date)) throw new KeystoneError('The due date is before the invoice date.', 'due');

  const original = d.editing ? s.bs.find((x) => x.no === d.editing) : undefined;

  if (original && !asNew) {
    const locked = statementLock(original);

    if (locked) throw new KeystoneError(locked);

    // Its Invoice No. can be changed too, to one no other statement has; left blank, it keeps its own.
    const no = b.no || original.no;

    if (no !== original.no && s.bs.some((x) => x.no === no)) throw new KeystoneError(`Invoice No. ${no} is already used by another statement.`, 'no');
    const { state: plans, repeat } = editedMonths(s, original, { ...b, no }, d);
    const updated: Statement = { ...b, no, status: original.status, ...(repeat && { repeat }), ...(original.payment && { payment: original.payment }) };
    const renumbered = no === original.no ? '' : `, now ${no}`;

    return {
      state: logged({ ...plans, bs: plans.bs.map((x) => (x.no === original.no ? updated : x)) }, TAG,
        `${original.no} for ${nameOf(s, b.client)} edited${renumbered} (${peso(t.due)} due ${shortDate(b.due)}).`, ctx),
      record: updated, message: renumbered ? `${original.no} is now ${no}.` : `${no} updated.`,
    };
  }

  // A new statement keeps the number typed on it, unless that number is taken. A copy of a
  // saved one takes the next number.
  const no = original || !b.no ? nextStatementNo(s, b.date) : b.no;

  // Before its number: a month someone else has just sent has usually taken that too, and the month is what to say.
  const repeat = newMonth(s, { ...b, no }, d);

  if (s.bs.some((x) => x.no === no)) throw new KeystoneError(`Invoice No. ${no} is already used. The next free one is ${nextStatementNo(s, b.date)}.`);
  const saved: Statement = { ...b, no, ...(repeat && { repeat }) };
  const plans = repeat ? withPlan(s, repeat.id, { until: repeat.until }) : s;

  return {
    state: logged({ ...plans, bs: [...plans.bs, saved] }, TAG, `${saved.no} sent to ${nameOf(s, b.client)} (${peso(t.due)} due ${shortDate(b.due)}).`, ctx),
    record: saved, message: `${saved.no} saved and marked as sent.`,
  };
}

export function setStatementStatus(s: TerminalState, no: string, status: StatementStatus, ctx: Ctx): Change<Statement> {
  const b = s.bs.find((x) => x.no === no);

  if (!b) throw new KeystoneError(`${no} is not in the register.`);

  if (b.status === status) return { state: s, record: b, message: `${no} is already ${status.toLowerCase()}.` };

  if (b.status === 'Void') throw new KeystoneError(`${no} is void and stays void.`);
  const updated = { ...b, status };

  const text = status === 'Paid' ? `${no} from ${nameOf(s, b.client)} marked paid (${peso(statementTotals(b).due)}).`
    : `${no} marked ${status.toLowerCase()}.`;

  return {
    state: logged({ ...s, bs: s.bs.map((x) => (x.no === no ? updated : x)) }, TAG, text, ctx),
    record: updated, message: `${no} marked ${status.toLowerCase()}.`,
  };
}

/** Moves several statements to one status at once: every one, or none if any is refused. */
export const setStatementsStatus = (s: TerminalState, nos: readonly string[], status: StatementStatus, ctx: Ctx): Change<Statement[]> =>
  changeEach(s, nos, (st, no) => setStatementStatus(st, no, status, ctx), (bs) => `${count(bs.length, 'statement')} marked ${status.toLowerCase()}.`);

/** Settles a statement with a reported payment. A payment short of the amount due is refused. */
export function recordPayment(s: TerminalState, no: string, p: Payment, ctx: Ctx): Change<Statement> {
  const b = s.bs.find((x) => x.no === no);

  if (!b) throw new KeystoneError(`${no} is not in the register.`);

  if (b.status === 'Paid' || b.status === 'Void') throw new KeystoneError(`${no} is already ${b.status.toLowerCase()}.`);
  const due = statementTotals(b).due;
  const paid = toCentavos(p.amount);

  if (paid < due) throw new KeystoneError(`${peso(paid)} is less than the ${peso(due)} due on ${no}. Record it when the balance is paid.`);
  const updated = { ...b, status: 'Paid' as const };
  const how = [p.method, p.reference && `ref ${p.reference}`].filter(Boolean).join(' ');

  return {
    state: logged({ ...s, bs: s.bs.map((x) => (x.no === no ? updated : x)) }, TAG,
      `${no} from ${nameOf(s, b.client)} paid: ${peso(paid)}${how ? ` by ${how}` : ''}, reported on ${p.source}.`, ctx),
    record: updated, message: `${no} marked paid.`,
  };
}

/** Run on open: statements past their due date become Overdue. */
export function markOverdue(s: TerminalState, ctx: Ctx): TerminalState {
  const t = today(ctx);

  return s.bs.filter((b) => b.status === 'Sent' && b.due < t).reduce((acc, b) => setStatementStatus(acc, b.no, 'Overdue', ctx).state, s);
}

// ---------- what the billing domain tells Overview and Home ----------

/** The open statements past due, by their status or the date: one sent past its due date is marked Overdue only when Keystone next opens. */
export const late = (s: TerminalState, ctx: Ctx) => outstanding(s).filter((b) => b.status === 'Overdue' || b.due < today(ctx));

/** How many days before its due date a statement counts as due soon. */
const SOON_DAYS = 7;

/** What Billing's register opens on: what is late, what comes due within a week, and what was billed this month. */
export function statementStages(s: TerminalState, ctx: Ctx): Figure[] {
  const now = today(ctx);
  const soon = addDays(now, SOON_DAYS);
  const stage = (label: string, of: Statement[]) => ({ label, value: peso(sumCentavos(of, (b) => statementTotals(b).due)), caption: count(of.length, 'statement') });

  return [
    stage('Overdue', late(s, ctx)),
    stage(`Due within ${SOON_DAYS} days`, outstanding(s).filter((b) => b.status !== 'Overdue' && b.due >= now && b.due <= soon)),
    stage('Billed this month', s.bs.filter((b) => b.status !== 'Void' && (b.invoiceDate || b.date).slice(0, 7) === now.slice(0, 7))),
  ];
}

export function billingFigure(s: TerminalState, ctx: Ctx): Figure {
  const open = outstanding(s);
  const past = late(s, ctx);

  const part = (label: string, tone: Tone, of: Statement[]) => ({
    label, tone, amount: sumCentavos(of, (b) => statementTotals(b).due), caption: count(of.length, 'statement'),
  });

  return {
    label: 'Receivables outstanding', value: peso(outstandingTotal(s)), caption: `${count(open.length, 'statement')} open · ${past.length} overdue`, lead: true,
    parts: [
      part('Overdue', 'bad', past),
      part('Not yet due', 'neutral', open.filter((b) => !past.includes(b))),
    ],
  };
}

export function billingFinding(s: TerminalState, ctx: Ctx): Finding | null {
  const late = overdue(s);

  if (!late.length) {
    const [first, ...others] = readyStatements(s, ctx);

    if (!first) return null;

    return { priority: 15, text: `${first.name}’s statement for ${shortDate(first.draft.date)} is ready to check and send.${others.length ? ` One of ${others.length + 1} ready.` : ''}` };
  }

  const worst = late.reduce((a, b) => (statementTotals(b).due > statementTotals(a).due ? b : a));
  const more = late.length > 1 ? ` One of ${late.length} overdue statements.` : '';

  return { priority: 30, text: `${peso(statementTotals(worst).due)} from ${nameOf(s, worst.client)} has been overdue since ${shortDate(worst.due)}.${more}` };
}

export function billingWaiting(s: TerminalState, ctx: Ctx): WaitingItem[] {
  // Filled in and not sent yet: after what is late, before what is only waiting to be paid.
  const ready = readyStatements(s, ctx).map((r, i): WaitingItem => ({ no: r.draft.no, who: `${r.name} · dated ${shortDate(r.draft.date)}, to send`, amount: r.due, status: READY, tone: 'warn', rank: i / 100 }));

  const unpaid = [...outstanding(s)].sort((a, b) => a.due.localeCompare(b.due)).map((b, i) => ({
    no: b.no, who: `${nameOf(s, b.client)} · due ${shortDate(b.due)}`, amount: statementTotals(b).due, status: b.status, tone: statementTone(b.status),
    // Money already late comes before anything else that waits.
    rank: b.status === 'Overdue' ? -100 + i : 10 + i,
  }));

  return [...ready, ...unpaid];
}

// ---------- the service billing offers other parts ----------

/** Published as SERVICES.statementPayments, for any part that settles statements from outside billing. */
export const statementPayments: StatementPayments = {
  open: (s) => [...outstanding(s)].sort((a, b) => a.due.localeCompare(b.due))
    .map((b) => ({ no: b.no, client: nameOf(s, b.client), due: b.due, amount: statementTotals(b).due })),
  record: recordPayment,
};

/** Published as SERVICES.clientBilling, for the Directory's record of a client. */
export const clientBilling: ClientBilling = {
  clients: (s) => {
    const last = new Map<string, Statement>();

    for (const b of lastSavedFirst(s)) {
      const key = nameKey(nameOf(s, b.client));

      if (key && b.status !== 'Void' && !last.has(key)) last.set(key, b);
    }

    return [...last.values()].map((b) => ({
      name: nameOf(s, b.client).trim(), address: b.address ?? '', tin: b.tin ?? '', attention: b.attention ?? '', vat: b.vat, ewt: b.ewt,
    }));
  },
  account: (s, name) => {
    const key = nameKey(name);
    const theirs = (b: Statement) => nameKey(nameOf(s, b.client)) === key;
    const plan = monthlyClients(s).find((c) => theirs(c.last));

    return {
      statements: statementsNewestFirst(s).filter(theirs)
        .map((b) => ({ no: b.no, date: b.date, due: b.due, amount: statementTotals(b).due, status: b.status, tone: statementTone(b.status) })),
      owed: sumCentavos(outstanding(s).filter(theirs), (b) => statementTotals(b).due),
      ...(plan && { monthly: { id: plan.plan.id, until: plan.plan.until, ...(!plan.ended && { next: plan.date }) } }),
    };
  },
  billUntil: setContractEnd,
};
