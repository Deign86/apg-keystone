import { describe, expect, it } from 'vitest';
import { lineDraft, nameOf, type Ctx, type TerminalState } from '@keystone/core';
import { sampleState } from '@keystone/core/sample';
import { clientBilling, newStatement, outstandingTotal, saveStatement, setStatementStatus, startMonthly, withClient } from '../src/rules';

// What billing tells the Directory's record of a client (docs/adr/0100).

const ctx: Ctx = { now: () => new Date(2026, 10, 2, 10, 0) };

const bill = (s: TerminalState, client: string, patch = {}) =>
  saveStatement(s, { ...newStatement(s, ctx), client, due: '2026-12-01', lines: [lineDraft({ desc: 'Virtual office', qty: '1', amount: '1000' })], ...patch }, ctx);

describe('what a client was billed', () => {
  it('is found by their name, whatever its capitals and spaces, or by the code an older statement has', () => {
    const { state, record } = bill(sampleState(), 'Sunrise Bakeshop Co.');

    expect(clientBilling.account(state, ' sunrise  bakeshop co. ')).toEqual({
      statements: [{ no: record.no, date: '2026-11-02', due: '2026-12-01', amount: 100_000, status: 'Sent', tone: 'neutral' }], owed: 100_000,
    });
    expect(clientBilling.account(state, 'Nobody')).toEqual({ statements: [], owed: 0 });
    const names = [...new Set(state.bs.map((b) => nameOf(state, b.client)))];

    // Every peso owed is someone's, once.
    expect(names.map((n) => clientBilling.account(state, n).owed).reduce((a, b) => a + b, 0)).toBe(outstandingTotal(state));
  });

  it('lists everyone billed once, as last billed, and nobody whose only statement is void', () => {
    const first = bill(sampleState(), 'Sunrise Bakeshop Co.', { address: 'Old', tin: '1' });
    const second = bill(first.state, 'SUNRISE BAKESHOP CO.', { address: 'Makati', tin: '2', attention: 'Rosa Lim' });
    const wrong = bill(second.state, 'Typo Corp.');
    const s = setStatementStatus(wrong.state, wrong.record.no, 'Void', ctx).state;
    const clients = clientBilling.clients(s);

    expect(clients[0]).toEqual({ name: 'SUNRISE BAKESHOP CO.', address: 'Makati', tin: '2', attention: 'Rosa Lim', vat: false, ewt: false });
    expect(clients.filter((c) => /sunrise/i.test(c.name))).toHaveLength(1);
    expect(clients.some((c) => c.name === 'Typo Corp.')).toBe(false);
  });

  it('says until when they are billed every month, and moves that to their contract’s end', () => {
    const { state, record } = bill(sampleState(), 'Sunrise Bakeshop Co.');
    const monthly = startMonthly(state, record.no, '2026-12-31', ctx).state;
    const { id } = clientBilling.account(monthly, 'Sunrise Bakeshop Co.').monthly!;

    expect(clientBilling.account(monthly, 'Sunrise Bakeshop Co.').monthly).toMatchObject({ until: '2026-12-31' });
    const moved = clientBilling.billUntil(monthly, id, '2027-12-31', ctx).state;

    expect(clientBilling.account(moved, 'Sunrise Bakeshop Co.').monthly).toMatchObject({ until: '2027-12-31' });
  });

  it('starts a statement at the address on their directory record, unless they were billed at another', () => {
    const s = sampleState();

    s.dir.push({ code: 'C-009', type: 'Client', name: 'Bayside Realty Corp.', tin: '', detail: '12/F Bayside Tower' });
    expect(withClient(s, newStatement(s, ctx), 'Bayside Realty Corp.').address).toBe('12/F Bayside Tower');
    expect(withClient(s, { ...newStatement(s, ctx), address: 'Typed' }, 'Bayside Realty Corp.').address).toBe('Typed');
    const billed = bill(s, 'Bayside Realty Corp.', { address: 'Pasay' }).state;

    expect(withClient(billed, newStatement(billed, ctx), 'Bayside Realty Corp.').address).toBe('Pasay');
  });
});
