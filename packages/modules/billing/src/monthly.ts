import { addMonths, KeystoneError, shortDate, today, type Ctx, type ISODate, type MonthlyBilling, type Statement, type TerminalState } from '@keystone/core';
import { monthOf, monthPlus } from './months';

// Clients billed every month (docs/adr/0098). There is no list of them: a statement says it is one of a client's months
// (`repeat`), and the latest of those that is not void is what the next month is filled in from.

/** The company bills its monthly clients on the 27th, and they pay by the 1st after it. */
const BILLING_DAY = 27;
const DUE_DAY = 1;

/** The day a month's statement is dated, "2026-12" → "2026-12-27", and the day it is due, "2027-01-01". */
export const billingDate = (month: string) => addMonths(`${month}-01`, 0, BILLING_DAY);
export const dueDate = (month: string) => addMonths(`${month}-01`, 1, DUE_DAY);

/**
 * The billing day a statement is for, by its month: the 27th nearest its date. One dated December 29 or January 3 is
 * December's, and one dated December 1, as clients were billed before, is November's, so December 27 is the next.
 */
export const cycleOf = (date: ISODate) => (Number(date.slice(8, 10)) < 12 ? monthPlus(monthOf(date), -1) : monthOf(date));

/** The billing day a client set up today starts on: the one just past while it is not due yet, or else the next. */
export function firstCycle(ctx: Ctx): string {
  const month = cycleOf(today(ctx));

  return dueDate(month) < today(ctx) ? monthPlus(month, 1) : month;
}

/** A client billed every month: their latest statement, and the month to bill after it. */
export interface MonthlyClient {
  last: Statement;
  plan: MonthlyBilling;
  /** The next billing day, by its month ("2027-01"), its date, and when it is due. */
  month: string;
  date: ISODate;
  due: ISODate;
  /** The next statement would be due after the contract's last day: there is none. */
  ended: boolean;
}

/** Every client billed monthly, in the order they started. */
export function monthlyClients(s: TerminalState): MonthlyClient[] {
  const latest = new Map<string, { last: Statement; plan: MonthlyBilling }>();

  for (const b of s.bs) {
    if (!b.repeat || b.status === 'Void') continue;
    const known = latest.get(b.repeat.id);

    if (!known || b.repeat.month >= known.plan.month) latest.set(b.repeat.id, { last: b, plan: b.repeat });
  }

  return [...latest.values()].map(({ last, plan }) => {
    const done = plan.skipped && plan.skipped > plan.month ? plan.skipped : plan.month;
    const month = monthPlus(done, 1);
    const due = dueDate(month);

    return { last, plan, month, date: billingDate(month), due, ended: !!plan.until && due > plan.until };
  });
}

export const monthlyClient = (s: TerminalState, id: string | undefined) => monthlyClients(s).find((c) => c.plan.id === id);

/** Whether the form may change this statement's monthly billing: it is not in one, or it is the latest month of it. */
export const leadsMonths = (s: TerminalState, b: Statement) => {
  const client = monthlyClient(s, b.repeat?.id);

  return !client || client.last.no === b.no;
};

/** A new client's id: the statement's number, told apart from any other client's. */
function newId(s: TerminalState, no: string): string {
  const used = new Set(s.bs.map((b) => b.repeat?.id));
  let id = no;

  for (let n = 2; used.has(id); n++) id = `${no}-${n}`;

  return id;
}

/** A statement's place among its client's months. Without `of`, the client is new, and this is their first. `s` does not hold `b` itself. */
export function repeatOf(s: TerminalState, b: Statement, month: string, until: string, of?: { id: string; before?: MonthlyBilling }): MonthlyBilling {
  if (until && until < b.date) throw new KeystoneError('The contract ends before the date of the statement.', 'until');
  const taken = of && s.bs.find((x) => x.repeat?.id === of.id && x.repeat.month === month && x.status !== 'Void');

  if (taken) throw new KeystoneError(`Their ${shortDate(billingDate(month))} statement is already saved, as ${taken.no}.`);
  const skipped = of?.before?.skipped;

  return { id: of?.id ?? newId(s, b.no), month, ...(until && { until }), ...(skipped && { skipped }) };
}

/** The register with something changed on every statement of one monthly client: it reads the same on each. */
export const withPlan = (s: TerminalState, id: string, change: Partial<Pick<MonthlyBilling, 'until' | 'skipped'>>): TerminalState => ({
  ...s, bs: s.bs.map((b) => (b.repeat?.id === id ? { ...b, repeat: { ...b.repeat, ...change } } : b)),
});

/** The register with one client billed monthly no more: their statements stay, each on its own. */
export const withoutPlan = (s: TerminalState, id: string): TerminalState => ({
  ...s,
  bs: s.bs.map((b) => {
    if (b.repeat?.id !== id) return b;
    const { repeat: _, ...rest } = b;

    return rest;
  }),
});

/** "until Dec 31, 2027", or "until it is stopped" with no contract end. */
export const untilWords = (until: string | undefined) => (until ? `until ${shortDate(until)}` : 'until it is stopped');
