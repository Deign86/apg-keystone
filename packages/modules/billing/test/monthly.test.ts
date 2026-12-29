import { describe, expect, it } from 'vitest';
import { refusalOf as refused } from '@keystone/kit/testing';
import { addMonths, lineDraft, type Ctx, type TerminalState } from '@keystone/core';
import { sampleState } from '@keystone/core/sample';
import { monthlyClients } from '../src/monthly';
import { monthPlus, withMonthsMoved } from '../src/months';
import {
  billingFinding, billingWaiting, newStatement, nextMonthDraft, readyStatements, saveStatement, setContractEnd, setStatementStatus, skipMonth, startMonthly,
  statementDraftOf, statementTotals, stopMonthly, withMonthly, type StatementDraft,
} from '../src/rules';

/** The sentence a rule refuses with. */
const refusalOf = (rule: () => void) => refused(rule)?.error;

const on = (day: string): Ctx => ({ now: () => new Date(`${day}T09:05`) });
const START = on('2026-12-29');
const NAME = 'Sunrise Bakeshop Co.';

/** A virtual office billed on Dec 27, 2026 for January, due Jan 1, monthly until the end of 2027. */
const first = (s: TerminalState, more: Partial<StatementDraft> = {}): StatementDraft => ({
  ...withMonthly(s, newStatement(s, START), true, START), client: NAME, address: '12 Kalayaan Ave.', tin: '123', paymentMode: 'Bank transfer', vat: true,
  lines: [lineDraft({ desc: 'Virtual office, January 2027', amount: '2500' })], until: '2027-12-31', ...more,
});

const started = (more: Partial<StatementDraft> = {}) => { const s = sampleState();

  return saveStatement(s, first(s, more), START).state; };

/** Fills in and sends the first statement that is ready. */
const send = (s: TerminalState, ctx: Ctx, more: Partial<StatementDraft> = {}) => saveStatement(s, { ...readyStatements(s, ctx)[0].draft, ...more }, ctx).state;

const sendAll = (from: TerminalState, ctx: Ctx) => { let s = from;

  while (readyStatements(s, ctx).length) s = send(s, ctx);

  return s.bs.filter((b) => b.client === NAME); };

describe('a client billed every month', () => {
  it.each([
    ['2026-12-29', '2026-12-27', '2027-01-01', '888122726'],
    ['2027-01-01', '2026-12-27', '2027-01-01', '888122726'],
    ['2027-01-02', '2027-01-27', '2027-02-01', '888012727'],
    ['2026-12-20', '2026-12-27', '2027-01-01', '888122726'],
  ])('set up on %s, starts on the 27th, %s, due the 1st, %s', (day, date, due, no) => {
    const s = sampleState();

    expect(withMonthly(s, newStatement(s, on(day)), true, on(day))).toMatchObject({ monthly: true, date, invoiceDate: date, due, no });
  });

  it('keeps dates set by hand when it is ticked', () => {
    const s = sampleState();
    const d = { ...newStatement(s, START), date: '2026-12-15', due: '2026-12-20' };

    expect(withMonthly(s, d, true, START)).toEqual({ ...d, monthly: true });
  });

  it('has nothing ready until the 27th, then one filled in from the last, due the 1st', () => {
    const s = started();

    expect(readyStatements(s, on('2027-01-26'))).toEqual([]);
    const [r] = readyStatements(s, on('2027-01-27'));

    expect(r.draft).toMatchObject({
      no: '888012727', date: '2027-01-27', invoiceDate: '2027-01-27', due: '2027-02-01', client: NAME, address: '12 Kalayaan Ave.', tin: '123',
      paymentMode: 'Bank transfer', vat: true, monthly: true, until: '2027-12-31', editing: undefined,
    });
    expect(r.draft.lines.map((l) => [l.desc, l.amount])).toEqual([['Virtual office, February 2027', '2500']]);
    expect(r.due).toBe(280000);
  });

  it('bills each month of the contract once, always the 27th and the 1st, and none due after it ends', () => {
    const billed = sendAll(started(), on('2028-06-01'));

    expect(billed.map((b) => b.date)).toEqual(Array.from({ length: 12 }, (_, i) => addMonths('2026-12-27', i)));
    expect(billed.map((b) => b.due)).toEqual(Array.from({ length: 12 }, (_, i) => addMonths('2027-01-01', i)));
    expect(billed.at(-1)?.lines[0].desc).toBe('Virtual office, December 2027');
    expect(new Set(billed.map((b) => statementTotals(b).due))).toEqual(new Set([280000]));
  });

  it('goes on with no contract end', () => {
    expect(sendAll(started({ until: '' }), on('2028-12-27'))).toHaveLength(25);
  });

  it('goes back to the 27th after one sent late, and never bills a month twice', () => {
    const s = started();
    const late = readyStatements(s, on('2027-02-03'))[0].draft;
    const sent = saveStatement(s, { ...late, date: '2027-02-03', invoiceDate: '2027-02-03', due: '2027-02-18' }, on('2027-02-03')).state;

    expect(readyStatements(sent, on('2027-02-26'))).toEqual([]);
    expect(readyStatements(sent, on('2027-02-27'))[0].draft).toMatchObject({ month: '2027-02', date: '2027-02-27', due: '2027-03-01' });
    expect(readyStatements(sent, on('2027-02-27'))[0].draft.lines[0].desc).toBe('Virtual office, March 2027');
    expect(refusalOf(() => saveStatement(sent, late, START))).toMatch(/^Their Jan 27, 2027 statement is already saved, as /);
  });

  it('carries on from a change to the latest statement: a new price, and a new contract end on every month', () => {
    let s = send(started(), on('2027-01-27'));
    const january = s.bs.at(-1)!;

    s = saveStatement(s, { ...statementDraftOf(january, s), lines: [lineDraft({ desc: 'Virtual office, February 2027', amount: '3000' })], until: '2027-03-31' }, on('2027-01-28')).state;
    expect(s.bs.filter((b) => b.repeat).map((b) => b.repeat?.until)).toEqual(['2027-03-31', '2027-03-31']);
    expect(readyStatements(s, on('2027-02-27'))[0].draft.lines[0].amount).toBe('3000');

    // Voided, January's is offered again, from December's.
    const voided = setStatementStatus(s, january.no, 'Void', on('2027-01-28')).state;

    expect(readyStatements(voided, on('2027-01-28'))[0].draft).toMatchObject({ date: '2027-01-27', until: '2027-03-31' });
  });

  it('keeps an earlier month in its place when it is edited', () => {
    const s = send(started(), on('2027-01-27'));
    const december = s.bs.find((b) => b.repeat?.month === '2026-12')!;
    const edited = saveStatement(s, { ...statementDraftOf(december, s), note: 'Thank you.' }, on('2027-01-28')).state;

    expect(edited.bs.find((b) => b.no === december.no)?.repeat).toEqual(december.repeat);
    expect(monthlyClients(edited)[0].date).toBe('2027-02-27');
  });

  it('starts from a statement already paid, dated the 1st as before, and unticking it on the latest stops it', () => {
    const s = sampleState();
    const from = startMonthly(s, '010097-2026', '', on('2026-11-02'));
    const [r] = readyStatements(from.state, on('2026-11-02'));

    expect(from.message).toBe('Novatek BPO Solutions Inc. is billed every month, until it is stopped.');
    expect(r).toMatchObject({ name: 'Novatek BPO Solutions Inc.', draft: { date: '2026-10-27', due: '2026-11-01', attention: 'Carlo Mendiola', ewtRate: 5 } });
    expect(r.draft.lines[0].desc).toBe('Monthly rent – 18/F, 420 sqm (November 2026)');
    expect(refusalOf(() => startMonthly(from.state, '010097-2026', '', START))).toMatch(/already billed every month/);

    const sent = send(from.state, on('2026-11-02'));
    const stopped = saveStatement(sent, { ...statementDraftOf(sent.bs.at(-1)!, sent), monthly: false }, START).state;

    expect(stopped.bs.some((b) => b.repeat)).toBe(false);
  });

  it('skips a month, changes the contract end, and stops', () => {
    const s = started();
    const { id } = monthlyClients(s)[0].plan;
    const skipped = skipMonth(s, id, '2027-01', START).state;
    const [march] = readyStatements(skipped, on('2027-02-27'));

    expect(march.draft).toMatchObject({ date: '2027-02-27', due: '2027-03-01' });
    expect(march.draft.lines[0].desc).toBe('Virtual office, March 2027');
    expect(refusalOf(() => skipMonth(skipped, id, '2027-01', START))).toMatch(/not .* next statement any more/);
    expect(readyStatements(setContractEnd(s, id, '2027-01-31', START).state, on('2027-01-27'))).toEqual([]);
    expect(readyStatements(setContractEnd(s, id, '2027-02-01', START).state, on('2027-01-27'))).toHaveLength(1);
    expect(refusalOf(() => setContractEnd(s, id, '2026-11-30', START))).toMatch(/ends before their last statement/);
    const stopped = stopMonthly(s, id, START).state;

    expect(monthlyClients(stopped)).toEqual([]);
    // Someone with the next one already open saves it on its own: stopping holds.
    expect(monthlyClients(saveStatement(stopped, nextMonthDraft(s, monthlyClients(s)[0], START), START).state)).toEqual([]);
  });

  it('a copy (Save as new) is their next month when it is for a later 27th, and on its own for the same one', () => {
    const s = started();
    const d = statementDraftOf(s.bs.at(-1)!, s);
    const next = saveStatement(s, { ...d, date: '2027-01-25', invoiceDate: '2027-01-25', due: '2027-02-01' }, START, true);
    const same = saveStatement(s, { ...d, date: '2027-01-04' }, START, true);

    expect(next.record.repeat?.month).toBe('2027-01');
    expect(monthlyClients(next.state)).toHaveLength(1);
    expect(same.record.repeat).toBeUndefined();
  });

  it('refuses a contract that ends before the statement', () => {
    const s = sampleState();

    expect(refusalOf(() => saveStatement(s, first(s, { until: '2026-11-30' }), START))).toBe('The contract ends before the date of the statement.');
  });

  it('waits on Overview with a number of its own, after what is overdue, and is said when nothing is', () => {
    const base = started();
    const two = saveStatement(base, first(base, { no: '', client: 'Harbor Co.' }), START).state;
    const ready = billingWaiting(two, on('2027-01-27')).filter((w) => w.status === 'Ready');

    expect(ready.map((w) => [w.no, w.who])).toEqual([['888012727', `${NAME} · dated Jan 27, 2027, to send`], ['8880127272', 'Harbor Co. · dated Jan 27, 2027, to send']]);
    expect(billingWaiting(two, on('2027-01-27')).sort((a, b) => a.rank - b.rank)[0].status).toBe('Overdue');
    const paid = { ...two, bs: two.bs.map((b) => ({ ...b, status: 'Paid' })) };

    expect(billingFinding(paid, on('2027-01-27'))?.text).toBe(`${NAME}’s statement for Jan 27, 2027 is ready to check and send. One of 2 ready.`);
  });
});

describe('the months a charge names', () => {
  it.each([
    ['Virtual office, December 2026', 'Virtual office, January 2027'],
    ['VIRTUAL OFFICE FOR DECEMBER 2026', 'VIRTUAL OFFICE FOR JANUARY 2027'],
    ['Rent, Dec 1-31, 2026', 'Rent, Jan 1-31, 2027'],
    ['Rent Dec. 1 to Dec. 31, 2026', 'Rent Jan. 1 to Jan. 31, 2027'],
    ['December 15 – January 14, 2027', 'January 15 – February 14, 2027'],
    ['November 15 - December 14, 2026', 'December 15 - January 14, 2027'],
    ['Virtual office, December', 'Virtual office, January'],
    ['Due December 31st, 2026', 'Due January 31st, 2027'],
    ['Advance for January 2027\nBalance of November 2026', 'Advance for February 2027\nBalance of December 2026'],
    ['Virtual office\nContract dated March 5, 2024', 'Virtual office\nContract dated March 5, 2024'],
    ['Contract January 2026 to December 2026', 'Contract January 2026 to December 2026'],
    ['Parking slot P-214, 420 sqm', 'Parking slot P-214, 420 sqm'],
    ['You may march on', 'You may march on'],
  ])('%s → %s', (text, moved) => { expect(withMonthsMoved(text, '2026-12', 1)).toBe(moved); });

  it('ends a period on the last day of a shorter and a longer month', () => {
    expect(withMonthsMoved('January 1-31, 2027', '2027-01', 1)).toBe('February 1-28, 2027');
    expect(withMonthsMoved('February 1-28, 2027', '2027-02', 1)).toBe('March 1-31, 2027');
  });

  it('moving on and back again is where it started', () => {
    for (let n = 1; n <= 40; n++) {
      for (const [month, text] of [['2026-01', 'Rent, January 2026'], ['2026-05', 'Rent, May 2026'], ['2026-12', 'RENT, DECEMBER 2026']]) {
        expect(withMonthsMoved(withMonthsMoved(text, month, n), monthPlus(month, n), -n)).toBe(text);
      }
    }
  });
});
