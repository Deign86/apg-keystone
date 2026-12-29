import { addMonths, KeystoneError, shortDate, type ISODate, type MonthlyBilling, type Statement, type TerminalState } from '@keystone/core';
import { monthLabel, monthOf, monthPlus, monthsBetween } from './months';

// Clients billed every month (docs/adr/0098). There is no list of them: a statement says it is one of a client's months
// (`repeat`), and the latest of those that is not void is what the next month is filled in from.

/** A client billed every month: their latest statement, and the month to bill after it. */
export interface MonthlyClient {
  last: Statement;
  plan: MonthlyBilling;
  /** The next month to bill, "2027-01", and the day its statement is dated. */
  month: string;
  date: ISODate;
  due: ISODate;
  /** The contract's last day comes before the next statement: there is none. */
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
    const date = addMonths(`${month}-01`, 0, plan.day);

    return { last, plan, month, date, due: addMonths(`${month}-01`, plan.dueMonths, plan.dueDay), ended: !!plan.until && date > plan.until };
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

/** The days a statement is dated and due, as every month after it is: the 31st stays the 31st through a shorter month. */
function daysOf(b: Statement, month: string, before?: MonthlyBilling): Pick<MonthlyBilling, 'day' | 'dueDay' | 'dueMonths'> {
  // One dated in another month than it bills was late: the months after it go back to the usual days.
  if (before && monthOf(b.date) !== month) return { day: before.day, dueDay: before.dueDay, dueMonths: before.dueMonths };
  const start = `${month}-01`;
  const dueMonths = monthsBetween(month, monthOf(b.due));
  const kept = (iso: ISODate, months: number, day?: number) => (day && addMonths(start, months, day) === iso ? day : Number(iso.slice(8, 10)));

  return { day: kept(b.date, 0, before?.day), dueDay: kept(b.due, dueMonths, before?.dueDay), dueMonths };
}

/** A statement's place among its client's months. Without `of`, the client is new, and this is their first. `s` does not hold `b` itself. */
export function repeatOf(s: TerminalState, b: Statement, month: string, until: string, of?: { id: string; before?: MonthlyBilling }): MonthlyBilling {
  if (until && until < b.date) throw new KeystoneError('The contract ends before the date of the statement.', 'until');
  const taken = of && s.bs.find((x) => x.repeat?.id === of.id && x.repeat.month === month && x.status !== 'Void');

  if (taken) throw new KeystoneError(`${monthLabel(month)} is already billed to them on ${taken.no}.`);
  const skipped = of?.before?.skipped;

  return { id: of?.id ?? newId(s, b.no), month, ...daysOf(b, month, of?.before), ...(until && { until }), ...(skipped && { skipped }) };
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
