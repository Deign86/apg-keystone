import { describe, expect, it } from 'vitest';
import { refusalOf as refused } from '@keystone/kit/testing';
import { addMonths, lineDraft, type Ctx, type TerminalState } from '@keystone/core';
import { sampleState } from '@keystone/core/sample';
import { monthlyClients } from '../src/monthly';
import { monthLabel, monthOf, monthPlus, withMonthsMoved } from '../src/months';
import {
  billingFinding, billingWaiting, newStatement, nextMonthDraft, readyStatements, saveStatement, setContractEnd, setStatementStatus, skipMonth, startMonthly,
  statementDraftOf, statementTotals, stopMonthly, type StatementDraft,
} from '../src/rules';

/** The sentence a rule refuses with. */
const refusalOf = (rule: () => void) => refused(rule)?.error;

const on = (day: string): Ctx => ({ now: () => new Date(`${day}T09:05`) });
const START = on('2026-12-01');
const NAME = 'Sunrise Bakeshop Co.';

/** A virtual office billed from Dec 1, 2026, due on the 15th, monthly until `until`. */
const first = (s: TerminalState, more: Partial<StatementDraft> = {}): StatementDraft => ({
  ...newStatement(s, START), client: NAME, address: '12 Kalayaan Ave.', tin: '123', paymentMode: 'Bank transfer', due: '2026-12-15', vat: true,
  lines: [lineDraft({ desc: 'Virtual office, December 2026', amount: '2500' })], monthly: true, until: '2027-11-30', ...more,
});

const started = (more: Partial<StatementDraft> = {}) => { const s = sampleState();

  return saveStatement(s, first(s, more), START).state; };

/** Fills in and sends the first statement that is ready. */
const send = (s: TerminalState, ctx: Ctx, more: Partial<StatementDraft> = {}) => saveStatement(s, { ...readyStatements(s, ctx)[0].draft, ...more }, ctx).state;

describe('a client billed every month', () => {
  it('has nothing ready until the next month’s date, then one filled in from the last', () => {
    const s = started();

    expect(readyStatements(s, on('2026-12-31'))).toEqual([]);
    const [r] = readyStatements(s, on('2027-01-01'));

    expect(r.draft).toMatchObject({
      no: '888010127', date: '2027-01-01', invoiceDate: '2027-01-01', due: '2027-01-15', client: NAME, address: '12 Kalayaan Ave.', tin: '123',
      paymentMode: 'Bank transfer', vat: true, monthly: true, until: '2027-11-30', editing: undefined,
    });
    expect(r.draft.lines.map((l) => [l.desc, l.amount])).toEqual([['Virtual office, January 2027', '2500']]);
    expect(r.due).toBe(280000);
  });

  it('bills each month of the contract once, then stops', () => {
    let s = started();
    const day = on('2028-06-01');

    while (readyStatements(s, day).length) s = send(s, day);
    const billed = s.bs.filter((b) => b.client === NAME);

    expect(billed.map((b) => b.date)).toEqual(Array.from({ length: 12 }, (_, i) => addMonths('2026-12-01', i)));
    expect(billed.at(-1)?.lines[0].desc).toBe('Virtual office, November 2027');
    expect(new Set(billed.map((b) => statementTotals(b).due))).toEqual(new Set([280000]));
    expect(monthlyClients(s)[0].ended).toBe(true);
  });

  it('goes on with no contract end, and keeps the 31st through shorter months', () => {
    let s = started({ until: '', date: '2026-12-31', invoiceDate: '2026-12-31', due: '2027-01-30' });
    const day = on('2027-04-30');

    while (readyStatements(s, day).length) s = send(s, day);
    const billed = s.bs.filter((b) => b.client === NAME);

    expect(billed.map((b) => b.date)).toEqual(['2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
    expect(billed.map((b) => b.due)).toEqual(['2027-01-30', '2027-02-28', '2027-03-30', '2027-04-30', '2027-05-30']);
  });

  it('goes back to the usual days after a month sent late, and never bills a month twice', () => {
    const s = started();
    const late = readyStatements(s, on('2027-02-03'))[0].draft;
    const sent = saveStatement(s, { ...late, date: '2027-02-03', invoiceDate: '2027-02-03', due: '2027-02-18' }, on('2027-02-03')).state;
    const [next] = readyStatements(sent, on('2027-02-03'));

    expect(next.draft).toMatchObject({ month: '2027-02', date: '2027-02-01', invoiceDate: '2027-02-01', due: '2027-02-15' });
    expect(refusalOf(() => saveStatement(sent, late, START))).toMatch(/^January 2027 is already billed to them on /);
  });

  it('carries on from a change to the latest statement: a new price, and a new contract end on every month', () => {
    let s = send(started(), on('2027-01-01'));
    const january = s.bs.at(-1)!;

    s = saveStatement(s, { ...statementDraftOf(january, s), lines: [lineDraft({ desc: 'Virtual office, January 2027', amount: '3000' })], until: '2027-03-31' }, on('2027-01-02')).state;
    expect(s.bs.filter((b) => b.repeat).map((b) => b.repeat?.until)).toEqual(['2027-03-31', '2027-03-31']);
    expect(readyStatements(s, on('2027-02-01'))[0].draft.lines[0].amount).toBe('3000');

    // Voided, January is offered again, from December's.
    const voided = setStatementStatus(s, january.no, 'Void', on('2027-01-02')).state;

    expect(readyStatements(voided, on('2027-01-02'))[0]).toMatchObject({ month: 'January 2027', draft: { until: '2027-03-31' } });
  });

  it('keeps an earlier month in its place when it is edited', () => {
    const s = send(started(), on('2027-01-01'));
    const december = s.bs.find((b) => b.repeat?.month === '2026-12')!;
    const edited = saveStatement(s, { ...statementDraftOf(december, s), note: 'Thank you.' }, on('2027-01-02')).state;

    expect(edited.bs.find((b) => b.no === december.no)?.repeat).toEqual(december.repeat);
    expect(monthlyClients(edited)[0].month).toBe('2027-02');
  });

  it('starts from a statement already paid, and unticking it on the latest stops it', () => {
    const s = sampleState();
    const from = startMonthly(s, '010097-2026', '', on('2026-11-02'));
    const [r] = readyStatements(from.state, on('2026-11-02'));

    expect(from.message).toBe('Novatek BPO Solutions Inc. is billed every month, until it is stopped.');
    expect(r).toMatchObject({ name: 'Novatek BPO Solutions Inc.', month: 'November 2026', draft: { date: '2026-11-01', due: '2026-11-15', attention: 'Carlo Mendiola', ewtRate: 5 } });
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

    expect(readyStatements(skipped, on('2027-02-01'))[0].draft).toMatchObject({ month: '2027-02', due: '2027-02-15' });
    expect(readyStatements(skipped, on('2027-02-01'))[0].draft.lines[0].desc).toBe('Virtual office, February 2027');
    expect(refusalOf(() => skipMonth(skipped, id, '2027-01', START))).toMatch(/not .* next month any more/);
    expect(readyStatements(setContractEnd(s, id, '2026-12-31', START).state, on('2027-01-01'))).toEqual([]);
    expect(refusalOf(() => setContractEnd(s, id, '2026-11-30', START))).toMatch(/ends before their last statement/);
    const stopped = stopMonthly(s, id, START).state;

    expect(monthlyClients(stopped)).toEqual([]);
    // Someone with January already open saves it on its own: stopping holds.
    expect(monthlyClients(saveStatement(stopped, nextMonthDraft(s, monthlyClients(s)[0], START), START).state)).toEqual([]);
  });

  it('a copy (Save as new) is their next month when dated after the last, and on its own in the same month', () => {
    const s = started();
    const d = statementDraftOf(s.bs.at(-1)!, s);
    const next = saveStatement(s, { ...d, date: '2027-01-04', invoiceDate: '2027-01-04', due: '2027-01-18' }, START, true);
    const same = saveStatement(s, d, START, true);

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
    const ready = billingWaiting(two, on('2027-01-01')).filter((w) => w.status === 'Ready');

    expect(ready.map((w) => [w.no, w.who])).toEqual([['888010127', `${NAME} · January 2027, to send`], ['8880101272', 'Harbor Co. · January 2027, to send']]);
    expect(billingWaiting(two, on('2027-01-01')).sort((a, b) => a.rank - b.rank)[0].status).toBe('Overdue');
    const paid = { ...two, bs: two.bs.map((b) => ({ ...b, status: 'Paid' })) };

    expect(billingFinding(paid, on('2027-01-01'))?.text).toBe(`${NAME}’s statement for January 2027 is ready to check and send. One of 2 ready.`);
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

  it('names the right month however far it moves', () => {
    for (let n = 0; n <= 40; n++) {
      for (const month of ['2026-01', '2026-05', '2026-12', '2027-02']) {
        const to = monthPlus(month, n);

        expect(withMonthsMoved(`Rent, ${monthLabel(month)}`, month, n)).toBe(`Rent, ${monthLabel(to)}`);
        expect(monthOf(addMonths(`${month}-31`, n))).toBe(to);
      }
    }
  });
});
