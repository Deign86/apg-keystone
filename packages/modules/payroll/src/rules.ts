import {
  DASH, addDays, count, halfMonthOf, isISODate, isJsonObject, jsonNumber, jsonObjects, jsonText, KeystoneError, logged,
  moduleData, parseAmount, periodLabel, peso, recordOf, shortDate, stamp, sumCentavos, toPesos, today,
  withModuleData, type AttendanceTally, type Centavos, type Change, type Ctx, type DayNote, type EmployeeAttendance, type Figure,
  type Finding, type JsonObject, type JsonValue, type MemberGrant, type Period, type RecordDocuments, type Reference, type TerminalState,
} from '@keystone/core';
import { basisOf, EDITABLE, fullAttendance, price, sharesFor, tableShares, type EditField, type Pay, type PayEdit, type PaySetup, type Shares } from './pay';

// Employee payroll: each employee's own pay setup, which the HR supervisor keeps, and the semi-monthly cut-off. This
// file keeps the saved data, checks what HR types and assembles a cut-off; every peso in it is computed by the engine
// in ./pay.ts. Attendance comes from the timekeeping service when it is installed. In the cloud each setup, edit and
// closed cut-off is a document only the CEO and the members given Payroll read (payDocuments, docs/adr/0090), so no line
// of the Activity log, which everyone reads, says an amount.

/** This module's id, written once: its route, its ModuleDef.id and its key under state.ext. */
export const ID = 'payroll';
export const TAG = 'PAY';

/** A closed cut-off keeps who was paid and on what, as it was, so later corrections never reprice it. */
export type PayRunRow = { setup: PaySetup; tally: AttendanceTally; shares: Shares; edit?: PayEdit; name: string; position: string; dept: string; tin: string };

/** `partial`: closed for only some of the payroll so far; the others are still open. */
export type PayRun = { from: string; to: string; closed: string; rows: PayRunRow[]; partial?: true };

/** HR's changes to one person's cut-off, kept while it is open and frozen with it. */
export type CutoffEdit = PayEdit & { emp: string; from: string; to: string };

export type PayrollData = { setups: PaySetup[]; edits: CutoffEdit[]; runs: PayRun[] };

/** What the CEO gives a member, in User Accounts, so Payroll opens for them: `payroll: true` on their member document. */
export const PAYROLL_USER: MemberGrant = {
  field: 'payroll',
  label: 'Payroll user',
  as: 'a Payroll user',
  opens: 'Payroll',
  asks: {
    give: (who) => `${who} will see and set every employee's pay, close cut-offs and print payslips. Only the CEO and the people given Payroll can read any of it.`,
    take: (who) => `${who} will no longer open Payroll or read anyone's pay. What they saved stays.`,
  },
};

// ---------- reading and writing the saved data ----------

/**
 * Payroll's records, each a document of its own: a pay setup, a change to someone's cut-off or a closed cut-off. Nobody
 * is named on one (`uid`), so a member without Payroll is given none of them.
 */
export const payDocuments: RecordDocuments = { collection: 'pay', list: 'records', key: 'id', fields: ['uid'], readBy: 'uid', readAllWith: PAYROLL_USER.field };

/** An employee's own amount, or null where it is worked out. */
const ownAmount = (v: JsonValue | undefined) => (Number.isFinite(v) ? jsonNumber(v) : null);

function setupOf(o: JsonObject): PaySetup {
  return {
    emp: jsonText(o.emp), empNo: jsonText(o.empNo), daily: jsonNumber(o.daily), monthly: ownAmount(o.monthly),
    incentive: jsonNumber(o.incentive), housing: jsonNumber(o.housing), special: jsonNumber(o.special),
    sss: ownAmount(o.sss), philhealth: ownAmount(o.philhealth), pagibig: ownAmount(o.pagibig),
    advance: jsonNumber(o.advance), bank: jsonText(o.bank), account: jsonText(o.account),
  };
}

function sharesOf(o: JsonValue | undefined, setup: PaySetup, p: Period): Shares {
  if (!isJsonObject(o)) return sharesFor(setup, p);

  return { sss: jsonNumber(o.sss), philhealth: jsonNumber(o.philhealth), pagibig: jsonNumber(o.pagibig) };
}

function tallyOf(o: JsonValue | undefined): AttendanceTally {
  const t = isJsonObject(o) ? o : {};

  const tally: AttendanceTally = {
    scheduled: jsonNumber(t.scheduled), worked: jsonNumber(t.worked), halfDays: jsonNumber(t.halfDays), absent: jsonNumber(t.absent),
    regularHolidaysOff: jsonNumber(t.regularHolidaysOff), specialHolidaysWorked: jsonNumber(t.specialHolidaysWorked),
    regularHolidaysWorked: jsonNumber(t.regularHolidaysWorked), shortMinutes: jsonNumber(t.shortMinutes),
    overtimeHours: jsonNumber(t.overtimeHours), dayMinutes: jsonNumber(t.dayMinutes),
  };

  // A tally kept before these were counted has none, and stays priced as it was (./pay.ts).
  if (t.lateMinutes === undefined) return tally;

  return { ...tally, lateMinutes: jsonNumber(t.lateMinutes), halfDayMinutes: jsonNumber(t.halfDayMinutes), notes: notesOf(t.notes) };
}

const NOTE_KINDS = ['Grace', 'Late', 'Undertime', 'Half day', 'Absent', 'No time-out'] as const;

function notesOf(v: JsonValue | undefined): DayNote[] {
  return jsonObjects(v).flatMap((n) => {
    const kind = NOTE_KINDS.find((k) => k === n.kind);

    return kind ? [{ date: jsonText(n.date), kind, minutes: jsonNumber(n.minutes), text: jsonText(n.text) }] : [];
  });
}

/** HR's changes as saved: only the fields that can be changed, and only numbers. */
function editOf(o: JsonObject): PayEdit {
  const typed = isJsonObject(o.amounts) ? o.amounts : {};
  const amounts: PayEdit['amounts'] = {};

  for (const f of EDITABLE) if (Number.isFinite(typed[f])) amounts[f] = jsonNumber(typed[f]);

  return { amounts, adjustment: jsonNumber(o.adjustment), reason: jsonText(o.reason) };
}

function runOf(r: JsonObject): PayRun {
  const run: PayRun = {
    from: jsonText(r.from), to: jsonText(r.to), closed: jsonText(r.closed),
    rows: jsonObjects(r.rows).flatMap((x) => {
      if (!isJsonObject(x.setup)) return [];
      const setup = setupOf(x.setup);

      const row: PayRunRow = {
        setup, tally: tallyOf(x.tally), shares: sharesOf(x.shares, setup, { from: jsonText(r.from), to: jsonText(r.to) }),
        name: jsonText(x.name), position: jsonText(x.position), dept: jsonText(x.dept), tin: jsonText(x.tin),
      };

      return [isJsonObject(x.edit) ? { ...row, edit: editOf(x.edit) } : row];
    }),
  };

  return r.partial === true ? { ...run, partial: true } : run;
}

const samePeriod = (a: Period, b: Period) => a.from === b.from && a.to === b.to;

/**
 * What payroll has saved, checked field by field; anything unreadable is left out. What was saved before each record had
 * a document of its own is under `setups` and `runs`; the next save moves it.
 */
export function dataOf(s: TerminalState): PayrollData {
  const raw = moduleData(s, ID);

  if (!isJsonObject(raw)) return { setups: [], edits: [], runs: [] };
  const records = jsonObjects(raw.records);
  const kept = (kind: string) => records.filter((r) => r.kind === kind);
  const setups = kept('setup').map(setupOf).filter((x) => x.emp);
  const runs = kept('run').map(runOf);

  return {
    setups: [...jsonObjects(raw.setups).map(setupOf).filter((x) => x.emp && !setups.some((y) => y.emp === x.emp)), ...setups],
    edits: kept('edit').map((e) => ({ ...editOf(e), emp: jsonText(e.emp), from: jsonText(e.from), to: jsonText(e.to) })).filter((e) => e.emp),
    runs: [...jsonObjects(raw.runs).map(runOf).filter((x) => !runs.some((y) => samePeriod(x, y))), ...runs].filter((r) => isISODate(r.from) && isISODate(r.to)),
  };
}

/** The records in the places they had, with new ones last, so a save rewrites only the documents it changed. */
function saved(s: TerminalState, data: PayrollData): TerminalState {
  const raw = moduleData(s, ID);
  const places = new Map(jsonObjects(isJsonObject(raw) ? raw.records : undefined).map((r, i) => [jsonText(r.id), i]));

  const records = [
    ...data.setups.map((x) => ({ id: `setup ${x.emp}`, kind: 'setup', ...x })),
    ...data.edits.map((x) => ({ id: `edit ${x.from} ${x.emp}`, kind: 'edit', ...x })),
    ...data.runs.map((x) => ({ id: `run ${x.from} ${x.to}`, kind: 'run', ...x })),
  ].sort((a, b) => (places.get(a.id) ?? places.size) - (places.get(b.id) ?? places.size));

  return withModuleData(s, ID, { setups: [], runs: [], records });
}

/** A pay setup, and every closed cut-off's rows, name their employee by directory code; that record is kept. */
export const refersTo: Reference = {
  tag: TAG,
  codes: (s) => {
    const data = dataOf(s);

    return [...data.setups.map((x) => x.emp), ...data.runs.flatMap((r) => r.rows.map((x) => x.setup.emp))];
  },
};

export const setupFor = (s: TerminalState, emp: string) => dataOf(s).setups.find((x) => x.emp === emp);

// ---------- a cut-off ----------

export interface PayLine extends PayRunRow {
  pay: Pay;
  /** When this person's pay was closed; undefined while it is open. */
  closed?: string;
}

export interface Cutoff {
  period: Period;
  lines: PayLine[];
  /** When it was closed for everyone on it ("2026-11-16 10:02"); undefined while anyone is open. */
  closed?: string;
  /** Someone on it is open and there is no timekeeping: their days are assumed, not counted. */
  assumed: boolean;
}

const runFor = (s: TerminalState, p: Period) => dataOf(s).runs.find((r) => samePeriod(r, p));

const editFor = (data: PayrollData, p: Period, emp: string) => data.edits.find((e) => e.emp === emp && samePeriod(e, p));

/** The cut-off as it stands: who is closed is frozen, and everyone else is priced from their pay setup and attendance now. */
export function cutoffOf(s: TerminalState, p: Period, attendance: EmployeeAttendance | undefined, ctx: Ctx): Cutoff {
  const data = dataOf(s);
  const run = runFor(s, p);
  const frozen = (run?.rows ?? []).map((r): PayLine => ({ ...r, closed: run?.closed, pay: price(r.setup, r.tally, r.shares, r.edit) }));

  const waiting = data.setups.filter((x) => !frozen.some((l) => l.setup.emp === x.emp));

  if (run && (!run.partial || !waiting.length)) return { period: p, closed: run.closed, assumed: false, lines: frozen };

  const open = waiting.map((setup): PayLine => {
    const e = recordOf(s, setup.emp);
    const tally = attendance ? attendance.tally(s, setup.emp, p.from, p.to, ctx) : fullAttendance(p);
    const shares = sharesFor(setup, p);
    const changed = editFor(data, p, setup.emp);
    const line = { setup, tally, shares, name: e?.name ?? setup.emp, position: e?.detail ?? '', dept: e?.dept ?? '', tin: e?.tin ?? '' };

    if (!changed) return { ...line, pay: price(setup, tally, shares) };
    const edit: PayEdit = { amounts: changed.amounts, adjustment: changed.adjustment, reason: changed.reason };

    return { ...line, edit, pay: price(setup, tally, shares, edit) };
  });

  return { period: p, lines: [...frozen, ...open].sort((a, b) => a.name.localeCompare(b.name)), assumed: !attendance && open.length > 0 };
}

export type PayKey = { [K in keyof Pay]: Pay[K] extends Centavos ? K : never }[keyof Pay];

export const totalOf = (c: Cutoff, key: PayKey) => sumCentavos(c.lines, (l) => l.pay[key]);

/** Closes a cut-off for everyone on it still open, or only for the employees named. */
export function closeCutoff(s: TerminalState, p: Period, attendance: EmployeeAttendance | undefined, ctx: Ctx, only?: readonly string[]): Change<PayRun> {
  const label = periodLabel(p);
  const existing = runFor(s, p);

  if (existing && !existing.partial) throw new KeystoneError(`The ${label} payroll was closed on ${shortDate(existing.closed.slice(0, 10))}.`);

  if (today(ctx) <= p.to) throw new KeystoneError(`The ${label} cut-off ends ${shortDate(p.to)}; close it from ${shortDate(addDays(p.to, 1))}.`);
  const c = cutoffOf(s, p, attendance, ctx);

  if (!c.lines.length) throw new KeystoneError('Set up pay for at least one employee first.');
  const open = c.lines.filter((l) => !l.closed);
  const closing = only ? open.filter((l) => only.includes(l.setup.emp)) : open;

  if (!closing.length) throw new KeystoneError(`Their ${label} pay is already closed.`);
  const data = dataOf(s);

  const run: PayRun = {
    from: p.from, to: p.to, closed: stamp(ctx.now()),
    rows: [...(existing?.rows ?? []), ...closing.map(({ pay: _pay, closed: _closed, ...row }) => row)],
    ...(closing.length < open.length && { partial: true as const }),
  };

  const line = `Payroll for ${label} closed: ${count(closing.length, 'employee')}`;
  const runs = existing ? data.runs.map((r) => (samePeriod(r, p) ? run : r)) : [...data.runs, run];

  return {
    state: logged(saved(s, { ...data, runs }), TAG, `${line}.`, ctx), record: run,
    message: `${line}, ${peso(sumCentavos(closing, (l) => l.pay.net))} net.`,
  };
}

/** Opens a closed cut-off again for everyone, or only for the employees named: their pay follows their days and setup. */
export function reopenCutoff(s: TerminalState, p: Period, ctx: Ctx, only?: readonly string[]): Change<PayRun> {
  const run = runFor(s, p);
  const label = periodLabel(p);

  if (!run) throw new KeystoneError(`The ${label} payroll is not closed.`);
  const data = dataOf(s);
  const rows = only ? run.rows.filter((r) => !only.includes(r.setup.emp)) : [];
  const who = rows.length ? ` for ${count(run.rows.length - rows.length, 'employee')}` : '';
  const line = `Payroll for ${label} reopened${who}; it follows timekeeping and the pay setups again.`;
  const runs = data.runs.flatMap((r) => (!samePeriod(r, p) ? [r] : rows.length ? [{ ...r, rows, partial: true as const }] : []));

  return { state: logged(saved(s, { ...data, runs }), TAG, line, ctx), record: run, message: line };
}

/** Every closed cut-off, newest first, with what it came to. */
export const history = (s: TerminalState) => dataOf(s).runs
  .map((r) => {
    const pays = r.rows.map((x) => price(x.setup, x.tally, x.shares, x.edit));

    return { period: { from: r.from, to: r.to }, closed: r.closed, partial: !!r.partial, employees: r.rows.length, gross: sumCentavos(pays, (p) => p.gross), deductions: sumCentavos(pays, (p) => p.deductions), net: sumCentavos(pays, (p) => p.net) };
  })
  .sort((a, b) => b.period.from.localeCompare(a.period.from));

// ---------- changing one person's cut-off ----------

export const EDIT_LABEL: Record<EditField, string> = {
  basic: 'Basic', incentive: 'Incentives allowance', housing: 'HRA', specialAllowance: 'Special allowance', regularHoliday: 'Regular holiday pay',
  specialHoliday: 'Special holiday pay', overtime: 'Overtime pay', lateness: 'Late', undertime: 'Undertime', halfDay: 'Half day',
  sss: 'SSS', philhealth: 'PhilHealth', pagibig: 'Pag-IBIG', advance: 'Salary advance',
};

export type EditDraft = { emp: string; adjustment: string; reason: string } & Record<EditField, string>;

export function editDraftOf(line: PayLine): EditDraft {
  // SAFETY: built from every name in EDITABLE, which is what EditField is.
  const fields = Object.fromEntries(EDITABLE.map((f) => [f, shareText(line.edit?.amounts[f])])) as Record<EditField, string>;

  return { ...fields, emp: line.setup.emp, adjustment: amountText(line.edit?.adjustment ?? 0), reason: line.edit?.reason ?? '' };
}

/** An amount as HR types one: "760", "₱1,250.50", "-200". */
const AMOUNT = /^-?\s*(?:₱|php|p)?\s*(?:[\d,]*\d(?:\.\d*)?|\.\d+)$/i;

/**
 * Reads an amount of pay, or null. Core's parseAmount skips what it cannot read, which would add the 200 of "minus 200"
 * or "(200)" to someone's pay and set a rate of "1k" to one peso, so anything but an amount is refused here first.
 */
const payAmount = (typed: string) => (AMOUNT.test(typed.trim()) ? parseAmount(typed) : null);

/** What HR typed, checked: an empty amount is worked out, and an adjustment says why. */
function typedEdit(d: EditDraft): PayEdit {
  const amounts: PayEdit['amounts'] = {};

  for (const f of EDITABLE) {
    const typed = d[f].trim();

    if (!typed) continue;
    const c = payAmount(typed);

    if (c === null || c < 0) throw new KeystoneError(`Enter ${EDIT_LABEL[f]} as an amount in pesos.`, f);
    amounts[f] = toPesos(c);
  }

  const c = d.adjustment.trim() ? payAmount(d.adjustment) : 0;

  if (c === null) throw new KeystoneError('Enter the adjustment as an amount in pesos, with a minus to take it off.', 'adjustment');
  const reason = d.reason.trim();

  if (c && !reason) throw new KeystoneError('Say what the adjustment is for.', 'reason');

  return { amounts, adjustment: toPesos(c), reason: c ? reason : '' };
}

/** What the form comes to as typed so far, or as last saved while something in it cannot be read. */
export function editPreview(line: PayLine, d: EditDraft): Pay {
  try {
    return price(line.setup, line.tally, line.shares, typedEdit({ ...d, reason: d.reason || DASH }));
  } catch {
    return line.pay;
  }
}

/** Keeps HR's changes to one person's open cut-off. With every field empty, their pay is all worked out again. */
export function saveEdit(s: TerminalState, p: Period, d: EditDraft, ctx: Ctx): Change<CutoffEdit> {
  const data = dataOf(s);
  const name = recordOf(s, d.emp)?.name ?? d.emp;
  const label = periodLabel(p);
  const run = runFor(s, p);

  if (run && (!run.partial || run.rows.some((r) => r.setup.emp === d.emp))) throw new KeystoneError(`${name}'s ${label} pay is closed. Reopen it to change it.`);

  if (!setupFor(s, d.emp)) throw new KeystoneError(`${name} is not on the payroll.`);
  const edit: CutoffEdit = { ...typedEdit(d), emp: d.emp, from: p.from, to: p.to };
  const none = !edit.adjustment && !Object.keys(edit.amounts).length;
  const has = !!editFor(data, p, d.emp);
  const others = data.edits.filter((e) => !(e.emp === d.emp && samePeriod(e, p)));
  const edits = none ? others : has ? data.edits.map((e) => (e.emp === d.emp && samePeriod(e, p) ? edit : e)) : [...data.edits, edit];
  const line = none ? `${name}'s ${label} pay is worked out again, with no changes.` : `${name}'s ${label} pay changed.`;

  return { state: logged(saved(s, { ...data, edits }), TAG, line, ctx), record: edit, message: line };
}

// ---------- the pay setup HR keeps ----------

const AMOUNTS = ['daily', 'monthly', 'incentive', 'housing', 'special', 'sss', 'philhealth', 'pagibig', 'advance'] as const;

/** The government shares: from the tables unless HR types the employee's own amount. */
export const SHARES = ['sss', 'philhealth', 'pagibig'] as const;

/** Fields that are worked out when left empty, and the employee's own when typed. */
type OwnField = (typeof SHARES)[number] | 'monthly';

export type AmountField = (typeof AMOUNTS)[number];

export const AMOUNT_LABEL: Record<AmountField, string> = {
  daily: 'Daily rate', monthly: 'Monthly pay basis', incentive: 'Incentives allowance', housing: 'HRA', special: 'Special allowance',
  sss: 'SSS', philhealth: 'PhilHealth', pagibig: 'Pag-IBIG', advance: 'Salary advance',
};

/** The same, inside a sentence. */
const AMOUNT_WORDS: Record<AmountField, string> = {
  daily: 'daily rate', monthly: 'monthly pay basis', incentive: 'incentives allowance', housing: 'housing allowance', special: 'special allowance',
  sss: 'SSS employee share', philhealth: 'PhilHealth employee share', pagibig: 'Pag-IBIG employee share', advance: 'salary advance',
};

export type SetupDraft = { emp: string; empNo: string; bank: string; account: string } & Record<AmountField, string>;

const amountText = (pesos: number) => (pesos ? String(pesos) : '');
const shareText = (pesos: number | null | undefined) => (pesos === null || pesos === undefined ? '' : String(pesos));

export function setupDraftOf(s: TerminalState, emp: string): SetupDraft {
  const x = setupFor(s, emp);

  return {
    emp, empNo: x?.empNo ?? '', bank: x?.bank ?? '', account: x?.account ?? '',
    daily: amountText(x?.daily ?? 0), monthly: shareText(x?.monthly), incentive: amountText(x?.incentive ?? 0), housing: amountText(x?.housing ?? 0),
    special: amountText(x?.special ?? 0), sss: shareText(x?.sss), philhealth: shareText(x?.philhealth),
    pagibig: shareText(x?.pagibig), advance: amountText(x?.advance ?? 0),
  };
}

function pesosIn(d: SetupDraft, field: AmountField): number {
  const typed = d[field].trim();

  if (!typed) return 0;
  const c = payAmount(typed);

  if (c === null || c < 0) throw new KeystoneError(`Enter the ${AMOUNT_WORDS[field]} as an amount in pesos.`, field);

  return c / 100;
}

/** A share or the monthly basis as typed: empty means worked out, so it is null; anything else is the employee's own. */
const ownIn = (d: SetupDraft, field: OwnField) => (d[field].trim() ? pesosIn(d, field) : null);

/** The monthly pay basis and the shares an empty field stands for, in pesos. */
export type WorkedOut = { monthly: number; shares: Shares };

/** What the form shows in grey for the fields left empty, from what is typed so far: never a refusal, only a preview. */
export function workedOut(d: SetupDraft, p: Period): WorkedOut {
  const typed = (field: AmountField) => {
    const c = d[field].trim() ? payAmount(d[field]) : null;

    return c === null || c < 0 ? null : toPesos(c);
  };

  const daily = typed('daily') ?? 0;

  return { monthly: basisOf({ daily, monthly: null }), shares: tableShares(basisOf({ daily, monthly: typed('monthly') }), p) };
}

export function saveSetup(s: TerminalState, d: SetupDraft, ctx: Ctx): Change<PaySetup> {
  const e = recordOf(s, d.emp);

  if (!e || e.type !== 'Employee') throw new KeystoneError('Pick an employee from the directory.', 'emp');
  const daily = pesosIn(d, 'daily');

  if (!daily) throw new KeystoneError(`Enter ${e.name}'s daily rate.`, 'daily');
  const data = dataOf(s);
  const empNo = d.empNo.trim();
  const clash = empNo && data.setups.find((x) => x.emp !== d.emp && x.empNo.toLowerCase() === empNo.toLowerCase());

  if (clash) throw new KeystoneError(`${empNo} is already the employee number of ${recordOf(s, clash.emp)?.name ?? clash.emp}.`, 'empNo');

  const setup: PaySetup = {
    emp: d.emp, empNo, daily, monthly: ownIn(d, 'monthly'), incentive: pesosIn(d, 'incentive'), housing: pesosIn(d, 'housing'), special: pesosIn(d, 'special'),
    sss: ownIn(d, 'sss'), philhealth: ownIn(d, 'philhealth'), pagibig: ownIn(d, 'pagibig'), advance: pesosIn(d, 'advance'),
    bank: d.bank.trim(), account: d.account.trim(),
  };

  const before = data.setups.some((x) => x.emp === d.emp);
  const setups = before ? data.setups.map((x) => (x.emp === d.emp ? setup : x)) : [...data.setups, setup];

  const line = before ? `Pay setup for ${e.name} changed.` : `Pay set up for ${e.name}.`;

  return { state: logged(saved(s, { ...data, setups }), TAG, line, ctx), record: setup, message: `Pay setup saved for ${e.name}.` };
}

export function removeSetup(s: TerminalState, emp: string, ctx: Ctx): Change<PaySetup> {
  const data = dataOf(s);
  const x = data.setups.find((y) => y.emp === emp);
  const name = recordOf(s, emp)?.name ?? emp;

  if (!x) throw new KeystoneError(`${name} is not on the payroll.`);
  const line = `${name} taken off the payroll. Closed cut-offs keep their pay.`;

  return { state: logged(saved(s, { ...data, setups: data.setups.filter((y) => y.emp !== emp) }), TAG, line, ctx), record: x, message: line };
}

// ---------- what payroll tells Overview and Home ----------

/** The cut-off before the one today falls in: the one to close now. */
export const lastCutoff = (ctx: Ctx): Period => halfMonthOf(addDays(halfMonthOf(today(ctx)).from, -1));

export function payrollStat(s: TerminalState): [string, string] {
  return ['On payroll', String(dataOf(s).setups.length)];
}

export function payrollFigure(s: TerminalState): Figure {
  const runs = dataOf(s).runs;
  const latest = [...runs].sort((a, b) => b.to.localeCompare(a.to))[0];

  if (!latest) return { label: 'Last payroll', value: DASH, caption: 'No cut-off closed yet' };
  const net = sumCentavos(latest.rows, (r) => price(r.setup, r.tally, r.shares, r.edit).net);

  return { label: 'Last payroll', value: peso(net), caption: `${periodLabel(latest)} · ${count(latest.rows.length, 'employee')}` };
}

export function payrollFinding(s: TerminalState, ctx: Ctx): Finding | null {
  const p = lastCutoff(ctx);

  const run = runFor(s, p);

  if (!dataOf(s).setups.length || (run && !run.partial)) return null;

  return { priority: 7, text: `The ${periodLabel(p)} payroll is ready to close.` };
}
