import { describe, expect, it } from 'vitest';
import { refusalOf } from '@keystone/kit/testing';
import { peso, toDocuments, withModuleData, type AttendanceTally, type Ctx, type EmployeeAttendance } from '@keystone/core';
import { type PaySetup } from '../src/pay';
import {
  closeCutoff, cutoffOf, dataOf, editDraftOf, editPreview, history, payDocuments, payrollFigure, payrollFinding, payrollStat, removeSetup, reopenCutoff, saveEdit, saveSetup,
  setupDraftOf, totalOf, workedOut,
} from '../src/rules';
import { sampleState } from '@keystone/core/sample';

// The pay setup, the saved data, and assembling, closing and reopening a cut-off. The amounts themselves come from the
// engine (src/pay.ts), which test/pay.test.ts pins down; here they check that the right inputs reach it.

const at = (y: number, m: number, d: number, h = 10): Ctx => ({ now: () => new Date(y, m - 1, d, h) });
const state = () => sampleState();
const oct1 = { from: '2026-10-01', to: '2026-10-15' };

const setup = (x: Partial<PaySetup> = {}): PaySetup => ({
  emp: 'E-001', empNo: 'APGCO-0013', daily: 760, monthly: null, incentive: 1000, housing: 0, special: 150, sss: null,
  philhealth: null, pagibig: null, advance: 0, bank: 'Cash', account: '', ...x,
});

const days = (x: Partial<AttendanceTally> = {}): AttendanceTally => ({
  scheduled: 11, worked: 11, halfDays: 0, absent: 0, regularHolidaysOff: 0, specialHolidaysWorked: 0,
  regularHolidaysWorked: 0, shortMinutes: 0, overtimeHours: 0, dayMinutes: 480, ...x,
});

/** A stand-in for the timekeeping service: the same tally for everyone. */
const attendance = (t: AttendanceTally): EmployeeAttendance => ({ tally: () => t });

describe('assembling a cut-off', () => {
  it('pays every weekday in full when timekeeping is not installed', () => {
    const s = saveSetup(state(), { ...setupDraftOf(state(), 'E-001'), daily: '760' }, at(2026, 11, 2)).state;
    const c = cutoffOf(s, oct1, undefined, at(2026, 11, 2));

    expect(c.assumed).toBe(true);
    expect(peso(totalOf(c, 'gross'))).toBe('₱8,360.00');
  });

  it('asks the attendance service for each employee on the payroll, for exactly this cut-off', () => {
    const asked: string[] = [];

    const spy: EmployeeAttendance = {
      tally: (_s, emp, from, to) => {
        asked.push(`${emp} ${from} ${to}`);

        return days();
      },
    };

    let s = saveSetup(state(), { ...setupDraftOf(state(), 'E-002'), daily: '700' }, at(2026, 11, 2)).state;

    s = saveSetup(s, { ...setupDraftOf(s, 'E-001'), daily: '760' }, at(2026, 11, 2)).state;
    const c = cutoffOf(s, oct1, spy, at(2026, 11, 2));

    expect(asked.sort()).toEqual(['E-001 2026-10-01 2026-10-15', 'E-002 2026-10-01 2026-10-15']);
    // Listed by name, each priced by the engine with its own setup.
    expect(c.lines.map((l) => [l.name, peso(l.pay.basic)])).toEqual([['Angelica S. Bautista', '₱7,700.00'], ['Juan Miguel P. Reyes', '₱8,360.00']]);
  });
});

describe('the pay setup HR keeps', () => {
  const ctx = at(2026, 11, 2);

  it('saves each employee\'s own rates, allowances and deductions', () => {
    const d = { ...setupDraftOf(state(), 'E-002'), empNo: 'APGCO-0021', daily: '1,250.50', incentive: '2000', special: '150', sss: '675', bank: 'BPI', account: '1234-5678' };
    const r = saveSetup(state(), d, ctx);

    expect(r.message).toBe('Pay setup saved for Angelica S. Bautista.');
    expect(r.state.log[0]).toMatchObject({ mod: 'PAY', text: 'Pay set up for Angelica S. Bautista.' });
    expect(dataOf(r.state).setups).toEqual([{
      emp: 'E-002', empNo: 'APGCO-0021', daily: 1250.5, monthly: null, incentive: 2000, housing: 0, special: 150, sss: 675,
      philhealth: null, pagibig: null, advance: 0, bank: 'BPI', account: '1234-5678',
    }]);
    expect(setupDraftOf(r.state, 'E-002')).toMatchObject({ daily: '1250.5', sss: '675', philhealth: '' });

    const changed = saveSetup(r.state, { ...setupDraftOf(r.state, 'E-002'), daily: '1300' }, ctx);
    expect(changed.state.log[0].text).toBe('Pay setup for Angelica S. Bautista changed.');
    expect(dataOf(changed.state).setups).toHaveLength(1);
  });

  it('needs a daily rate, sensible amounts and a unique employee number', () => {
    const blank = setupDraftOf(state(), 'E-001');
    expect(refusalOf(() => saveSetup(state(), blank, ctx))).toEqual({ error: 'Enter Juan Miguel P. Reyes\'s daily rate.', fields: ['daily'] });
    expect(refusalOf(() => saveSetup(state(), { ...blank, daily: '760', sss: 'some' }, ctx))).toEqual({ error: 'Enter the SSS employee share as an amount in pesos.', fields: ['sss'] });
    expect(refusalOf(() => saveSetup(state(), { ...blank, daily: '1k' }, ctx))).toEqual({ error: 'Enter the daily rate as an amount in pesos.', fields: ['daily'] });
    expect(refusalOf(() => saveSetup(state(), { ...blank, daily: '760', advance: '-5' }, ctx))).toEqual({ error: 'Enter the salary advance as an amount in pesos.', fields: ['advance'] });
    expect(refusalOf(() => saveSetup(state(), { ...blank, daily: '760', monthly: 'a lot' }, ctx))).toEqual({ error: 'Enter the monthly pay basis as an amount in pesos.', fields: ['monthly'] });
    expect(refusalOf(() => saveSetup(state(), { ...blank, emp: 'V-001', daily: '760' }, ctx))).toEqual({ error: 'Pick an employee from the directory.', fields: ['emp'] });

    const s = saveSetup(state(), { ...blank, daily: '760', empNo: 'APGCO-0013' }, ctx).state;
    expect(refusalOf(() => saveSetup(s, { ...setupDraftOf(s, 'E-002'), daily: '700', empNo: 'apgco-0013' }, ctx))).toEqual({ error: 'apgco-0013 is already the employee number of Juan Miguel P. Reyes.', fields: ['empNo'] });
  });

  it('takes an employee off the payroll', () => {
    const s = saveSetup(state(), { ...setupDraftOf(state(), 'E-001'), daily: '760' }, ctx).state;
    expect(dataOf(removeSetup(s, 'E-001', ctx).state).setups).toEqual([]);
    expect(refusalOf(() => removeSetup(state(), 'E-001', ctx))).toEqual({ error: 'Juan Miguel P. Reyes is not on the payroll.', fields: [] });
  });

  it('reads only what it can trust from the saved data', () => {
    const s = withModuleData(state(), 'payroll', { setups: [{ emp: 'E-001', daily: '760' }, 'junk'], runs: [{ from: 'soon' }] });
    expect(dataOf(s)).toEqual({ setups: [setup({ empNo: '', daily: 0, incentive: 0, special: 0, bank: '' })], edits: [], runs: [] });
  });
});

describe('government shares and the monthly pay basis in the pay setup', () => {
  const ctx = at(2026, 11, 2);

  it('keep an empty field worked out and a typed one, 0 included, as the employee\'s own', () => {
    const s = saveSetup(state(), { ...setupDraftOf(state(), 'E-001'), daily: '760', monthly: '25,000', sss: '450', philhealth: '0' }, ctx).state;

    expect(dataOf(s).setups[0]).toMatchObject({ monthly: 25_000, sss: 450, philhealth: 0, pagibig: null });
    expect(setupDraftOf(s, 'E-001')).toMatchObject({ monthly: '25000', sss: '450', philhealth: '0', pagibig: '' });

    const cleared = saveSetup(s, { ...setupDraftOf(s, 'E-001'), monthly: '', sss: '' }, ctx).state;

    expect(dataOf(cleared).setups[0]).toMatchObject({ monthly: null, sss: null, philhealth: 0, pagibig: null });
  });

  it('price a cut-off with the shares the setup leads to', () => {
    const s = saveSetup(state(), { ...setupDraftOf(state(), 'E-001'), daily: '760', monthly: '25000', pagibig: '150' }, ctx).state;
    const [line] = cutoffOf(s, oct1, attendance(days()), ctx).lines;

    expect(line.shares).toEqual({ sss: 625, philhealth: 312.5, pagibig: 150 });
    expect(peso(line.pay.deductions)).toBe('₱1,087.50');
  });

  it('show in grey what an empty field will be, from what is typed so far, and never refuse while typing', () => {
    const d = { ...setupDraftOf(state(), 'E-001'), daily: '760' };

    expect(workedOut(d, oct1)).toEqual({ monthly: 16_530, shares: { sss: 412.5, philhealth: 206.63, pagibig: 100 } });
    expect(workedOut({ ...d, monthly: '25000' }, oct1)).toEqual({ monthly: 16_530, shares: { sss: 625, philhealth: 312.5, pagibig: 100 } });
    // A monthly basis that would be refused on saving is left out of the preview rather than shown.
    expect(workedOut({ ...d, monthly: '-3' }, oct1).shares).toEqual({ sss: 412.5, philhealth: 206.63, pagibig: 100 });
    // Nothing typed yet: the minimums, half a month each (SSS 250 and PhilHealth 250 a month), and no Pag-IBIG.
    expect(workedOut(setupDraftOf(state(), 'E-001'), oct1)).toEqual({ monthly: 0, shares: { sss: 125, philhealth: 125, pagibig: 0 } });
  });

  it('show in grey exactly what saving the form will deduct', () => {
    const drafts = [
      { daily: '760' }, { daily: '1,250.50' }, { daily: '610', monthly: '12000' }, { daily: '5000', monthly: '' },
      { daily: '760', monthly: '120000' }, { daily: '₱760' },
    ];

    for (const typed of drafts) {
      const d = { ...setupDraftOf(state(), 'E-001'), ...typed };
      const saved = saveSetup(state(), d, ctx).state;
      const [line] = cutoffOf(saved, oct1, attendance(days()), ctx).lines;

      expect(line.shares).toEqual(workedOut(d, oct1).shares);
    }

    // An o for a zero is not ₱76 a day: refused on saving, and left out of the preview.
    const slip = { ...setupDraftOf(state(), 'E-001'), daily: '76o' };

    expect(refusalOf(() => saveSetup(state(), slip, ctx))?.fields).toEqual(['daily']);
    expect(workedOut(slip, oct1).monthly).toBe(0);
  });
});

describe('regressions: saved pay never changes behind HR\'s back', () => {
  it('keeps a setup saved before the tables deducting exactly what it did (0, not the tables)', () => {
    // The first release saved an empty share as 0, and had no monthly basis.
    const v1 = { emp: 'E-001', empNo: '', daily: 760, incentive: 0, housing: 0, special: 0, sss: 0, philhealth: 0, pagibig: 0, advance: 0, bank: '', account: '' };
    const s = withModuleData(state(), 'payroll', { setups: [v1], runs: [] });
    const [line] = cutoffOf(s, oct1, attendance(days()), at(2026, 11, 2)).lines;

    expect(dataOf(s).setups[0]).toMatchObject({ monthly: null, sss: 0, philhealth: 0, pagibig: 0 });
    expect(line.pay.deductions).toBe(0);
  });

  it('keeps a cut-off closed by the first release at the pay it was closed with', () => {
    const row = {
      setup: { emp: 'E-001', empNo: '', daily: 760, incentive: 1000, housing: 0, special: 150, sss: 450, philhealth: 0, pagibig: 0, advance: 0, bank: '', account: '' },
      tally: days({ worked: 9, absent: 2, specialHolidaysWorked: 1 }), name: 'Juan Miguel P. Reyes', position: '', dept: '', tin: '',
    };

    const s = withModuleData(state(), 'payroll', { setups: [], runs: [{ from: '2026-10-01', to: '2026-10-15', closed: '2026-10-16 10:00', rows: [row] }] });
    const c = cutoffOf(s, oct1, attendance(days()), at(2026, 11, 2));

    expect(c.closed).toBe('2026-10-16 10:00');
    expect(c.lines[0].shares).toEqual({ sss: 450, philhealth: 0, pagibig: 0 });
    expect(peso(totalOf(c, 'net'))).toBe('₱8,968.00');
  });

  it('keeps a closed cut-off\'s shares when the employee\'s own amounts or monthly pay change later', () => {
    const after = at(2026, 10, 16);
    let s = saveSetup(state(), { ...setupDraftOf(state(), 'E-001'), daily: '760' }, after).state;

    s = closeCutoff(s, oct1, attendance(days()), after).state;
    s = saveSetup(s, { ...setupDraftOf(s, 'E-001'), monthly: '30000', sss: '1000' }, after).state;

    expect(cutoffOf(s, oct1, attendance(days()), after).lines[0].shares).toEqual({ sss: 412.5, philhealth: 206.63, pagibig: 100 });
  });
});

describe('closing a cut-off', () => {
  const after = at(2026, 10, 16);
  const withPay = () => saveSetup(state(), { ...setupDraftOf(state(), 'E-001'), daily: '760', incentive: '1000', special: '150' }, after).state;

  it('freezes the pay so later corrections and rate changes do not reprice it', () => {
    const r = closeCutoff(withPay(), oct1, attendance(days({ worked: 9, absent: 2, specialHolidaysWorked: 1 })), after);
    // Gross 9,418.00 less the table shares for 760 a day: SSS 412.50, PhilHealth 206.63, Pag-IBIG 100.00.
    expect(r.message).toBe('Payroll for Oct 1–15, 2026 closed: 1 employee, ₱8,698.87 net.');

    const raised = saveSetup(r.state, { ...setupDraftOf(r.state, 'E-001'), daily: '900', sss: '500' }, after).state;
    const c = cutoffOf(raised, oct1, attendance(days()), after);
    expect(c.closed).toBe('2026-10-16 10:00');
    expect(peso(totalOf(c, 'gross'))).toBe('₱9,418.00');
    expect(peso(totalOf(c, 'sss'))).toBe('₱412.50');
    expect(payrollFigure(raised)).toEqual({ label: 'Last payroll', value: '₱8,698.87', caption: 'Oct 1–15, 2026 · 1 employee' });

    const reopened = reopenCutoff(raised, oct1, after).state;
    expect(peso(totalOf(cutoffOf(reopened, oct1, attendance(days()), after), 'basic'))).toBe('₱9,900.00');
  });

  it('refuses to close before the cut-off ends, twice, or with nobody on it', () => {
    expect(refusalOf(() => closeCutoff(withPay(), oct1, undefined, at(2026, 10, 15, 18)))).toEqual({ error: 'The Oct 1–15, 2026 cut-off ends Oct 15, 2026; close it from Oct 16, 2026.', fields: [] });
    expect(refusalOf(() => closeCutoff(state(), oct1, undefined, after))).toEqual({ error: 'Set up pay for at least one employee first.', fields: [] });
    const closed = closeCutoff(withPay(), oct1, undefined, after).state;
    expect(refusalOf(() => closeCutoff(closed, oct1, undefined, after))).toEqual({ error: 'The Oct 1–15, 2026 payroll was closed on Oct 16, 2026.', fields: [] });
  });

  it('asks for the last cut-off to be closed, and contributes its figures', () => {
    expect(payrollFinding(state(), at(2026, 11, 2))).toBeNull();
    expect(payrollFinding(withPay(), at(2026, 11, 2))).toEqual({ priority: 7, text: 'The Oct 16–31, 2026 payroll is ready to close.' });
    expect(payrollStat(withPay())).toEqual(['On payroll', '1']);
    expect(payrollFigure(state())).toEqual({ label: 'Last payroll', value: '—', caption: 'No cut-off closed yet' });
  });
});

describe('changing one person\'s pay for one cut-off', () => {
  const after = at(2026, 10, 16);
  const service = attendance(days({ worked: 9, absent: 2, shortMinutes: 60, lateMinutes: 60, halfDayMinutes: 0 }));
  const withPay = () => saveSetup(state(), { ...setupDraftOf(state(), 'E-001'), daily: '800', incentive: '1000', sss: '0', philhealth: '0', pagibig: '0' }, after).state;
  const lineIn = (s: ReturnType<typeof state>) => cutoffOf(s, oct1, service, after).lines[0];

  it('uses the amounts HR typed, 0 included, and works out the rest', () => {
    const s = withPay();
    // 9 days at 800, 1,000 incentive, one hour late at 100.
    expect(peso(lineIn(s).pay.net)).toBe('₱8,100.00');
    const d = { ...editDraftOf(lineIn(s)), incentive: '2,500', lateness: '0', adjustment: '-50.25', reason: 'Uniform' };

    expect(peso(editPreview(lineIn(s), d).net)).toBe('₱9,649.75');
    const r = saveEdit(s, oct1, d, after);

    expect(lineIn(r.state).pay).toMatchObject({ incentive: 250_000, lateness: 0, adjustment: -5025, net: 964_975 });
    expect(r.state.log[0].text).toBe('Juan Miguel P. Reyes\'s Oct 1–15, 2026 pay changed.');
    // Only this cut-off: the next is worked out as ever.
    expect(cutoffOf(r.state, { from: '2026-10-16', to: '2026-10-31' }, service, after).lines[0].edit).toBeUndefined();
    expect(editDraftOf(lineIn(r.state))).toMatchObject({ incentive: '2500', lateness: '0', basic: '', adjustment: '-50.25', reason: 'Uniform' });
  });

  it('puts everything back when the form is emptied', () => {
    const s = withPay();
    const changed = saveEdit(s, oct1, { ...editDraftOf(lineIn(s)), basic: '1' }, after).state;
    const back = saveEdit(changed, oct1, editDraftOf(lineIn(s)), after);

    expect(back.message).toBe('Juan Miguel P. Reyes\'s Oct 1–15, 2026 pay is worked out again, with no changes.');
    expect(dataOf(back.state).edits).toEqual([]);
    expect(lineIn(back.state).pay).toEqual(lineIn(s).pay);
  });

  it('refuses an amount it cannot read, an adjustment with no reason, and a closed cut-off', () => {
    const s = withPay();
    const d = editDraftOf(lineIn(s));

    expect(refusalOf(() => saveEdit(s, oct1, { ...d, overtime: 'lots' }, after))).toEqual({ error: 'Enter Overtime pay as an amount in pesos.', fields: ['overtime'] });
    expect(refusalOf(() => saveEdit(s, oct1, { ...d, sss: '-1' }, after))?.fields).toEqual(['sss']);

    // Words or accountants' brackets round a number are refused, never read as the number inside.
    for (const adjustment of ['minus 200', '(200)', '\u2212200', '200 less', '1k']) {
      expect(refusalOf(() => saveEdit(s, oct1, { ...d, adjustment, reason: 'Lost ID card' }, after))?.fields).toEqual(['adjustment']);
    }

    for (const [adjustment, pesos] of [['-200', -200], ['-₱1,250.50', -1250.5], ['PHP 75', 75], ['.5', 0.5]] as const) {
      expect(saveEdit(s, oct1, { ...d, adjustment, reason: 'Lost ID card' }, after).record.adjustment).toBe(pesos);
    }

    expect(refusalOf(() => saveEdit(s, oct1, { ...d, adjustment: '100' }, after))).toEqual({ error: 'Say what the adjustment is for.', fields: ['reason'] });
    const closed = closeCutoff(s, oct1, service, after).state;

    expect(refusalOf(() => saveEdit(closed, oct1, { ...d, basic: '1' }, after))?.error).toBe('Juan Miguel P. Reyes\'s Oct 1–15, 2026 pay is closed. Reopen it to change it.');
  });

  it('is frozen with the cut-off', () => {
    const s = withPay();
    const changed = saveEdit(s, oct1, { ...editDraftOf(lineIn(s)), basic: '5000' }, after).state;
    const closed = closeCutoff(changed, oct1, service, after).state;

    expect(cutoffOf(closed, oct1, undefined, after).lines[0].pay.basic).toBe(500_000);
  });
});

describe('closing pay for some employees at a time', () => {
  const after = at(2026, 10, 16);
  let s = saveSetup(state(), { ...setupDraftOf(state(), 'E-001'), daily: '760' }, after).state;

  s = saveSetup(s, { ...setupDraftOf(s, 'E-002'), daily: '700' }, after).state;

  it('freezes only them, and is closed once nobody is left open', () => {
    const one = closeCutoff(s, oct1, undefined, after, ['E-001']);
    const c = cutoffOf(one.state, oct1, undefined, after);

    expect(c.closed).toBeUndefined();
    expect(c.lines.map((l) => [l.setup.emp, !!l.closed])).toEqual([['E-002', false], ['E-001', true]]);
    expect(payrollFinding(one.state, after)?.text).toBe('The Oct 1–15, 2026 payroll is ready to close.');
    expect(history(one.state)).toMatchObject([{ partial: true, employees: 1 }]);
    expect(refusalOf(() => closeCutoff(one.state, oct1, undefined, after, ['E-001']))?.error).toBe('Their Oct 1–15, 2026 pay is already closed.');

    const both = closeCutoff(one.state, oct1, undefined, after).state;

    expect(cutoffOf(both, oct1, undefined, after).closed).toBe('2026-10-16 10:00');
    expect(payrollFinding(both, after)).toBeNull();
    // Someone set up later is not added to a cut-off closed for everyone.
    const later = saveSetup(both, { ...setupDraftOf(both, 'E-003'), daily: '900' }, after).state;

    expect(cutoffOf(later, oct1, undefined, after).lines).toHaveLength(2);
  });

  it('reopens only them, and the rest stay as they were closed', () => {
    const closed = closeCutoff(s, oct1, undefined, after).state;
    const r = reopenCutoff(closed, oct1, after, ['E-002']);
    const raised = saveSetup(r.state, { ...setupDraftOf(r.state, 'E-001'), daily: '1' }, after).state;

    expect(r.message).toBe('Payroll for Oct 1–15, 2026 reopened for 1 employee; it follows timekeeping and the pay setups again.');
    expect(cutoffOf(raised, oct1, undefined, after).lines.map((l) => [l.setup.emp, !!l.closed, peso(l.pay.daily)])).toEqual([['E-002', false, '₱700.00'], ['E-001', true, '₱760.00']]);
    expect(dataOf(reopenCutoff(r.state, oct1, after, ['E-001']).state).runs).toEqual([]);
  });
});

describe('where pay is kept (docs/adr/0090)', () => {
  const after = at(2026, 10, 16);

  it('is a document for each setup, change and closed cut-off, none of them naming a member, and never in the log', () => {
    let s = saveSetup(state(), { ...setupDraftOf(state(), 'E-001'), daily: '761.23' }, after).state;

    s = saveEdit(s, oct1, { ...editDraftOf(cutoffOf(s, oct1, undefined, after).lines[0]), overtime: '432.10' }, after).state;
    s = closeCutoff(s, oct1, undefined, after).state;
    const layout = { payroll: payDocuments };
    const docs = toDocuments(s, layout).filter((d) => d.collection === 'pay');

    expect(docs.map((d) => decodeURIComponent(d.id))).toEqual(['setup E-001', 'edit 2026-10-01 E-001', 'run 2026-10-01 2026-10-15']);
    expect(docs.every((d) => d.fields?.uid === undefined)).toBe(true);
    // What every member reads holds no amount.
    const others = JSON.stringify(toDocuments(s, layout).filter((d) => d.collection !== 'pay'));

    expect(others).not.toMatch(/761|432\.1/);
    expect(s.log.slice(0, 3).map((l) => l.text)).toEqual(['Payroll for Oct 1–15, 2026 closed: 1 employee.', 'Juan Miguel P. Reyes\'s Oct 1–15, 2026 pay changed.', 'Pay set up for Juan Miguel P. Reyes.']);
  });

  it('moves what was saved before into documents, once, keeping it', () => {
    const old = withModuleData(state(), 'payroll', { setups: [setup()], runs: [{ from: '2026-09-16', to: '2026-09-30', closed: '2026-10-01 10:00', rows: [] }] });
    const s = saveSetup(old, { ...setupDraftOf(old, 'E-002'), daily: '700' }, after).state;

    expect(s.ext?.payroll).toMatchObject({ setups: [], runs: [], records: [{ id: 'setup E-001' }, { id: 'setup E-002' }, { id: 'run 2026-09-16 2026-09-30' }] });
    expect(dataOf(s)).toMatchObject({ setups: [{ emp: 'E-001', daily: 760 }, { emp: 'E-002' }], runs: [{ from: '2026-09-16' }] });
  });
});
