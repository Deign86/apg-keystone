import { describe, expect, it } from 'vitest';
import { refusalOf } from '@keystone/kit/testing';
import type { Ctx, IssuedReceipt, KeptFile } from '@keystone/core';
import { sampleState } from '@keystone/core/sample';
import { keepPayment, paymentDraftOf, proofPath, receiptsFor, removeProof, withReceipt, type PaymentDraft } from '../src/payment';
import { outstanding, saveStatement, setStatementStatus, statementDraftOf } from '../src/rules';

/** 30 Oct 2026, 09:05 in Manila. 010098-2026 is overdue for 91,000; 010099-2026 is sent; 010097-2026 is paid. */
const ctx: Ctx = { now: () => new Date(2026, 9, 30, 9, 5) };
const LATE = '010098-2026';
const SENT = '010099-2026';
const file = (name: string): KeptFile => ({ path: `billing/x/${name}`, name, type: 'application/pdf', size: 10, at: '2026-10-30T01:05:00.000Z', by: '' });
const of = (no: string, s = sampleState()) => s.bs.find((b) => b.no === no)!;
const draft = (no = LATE) => paymentDraftOf(of(no), ctx);
const receipt: IssuedReceipt = { no: 'AR-2026-0007', date: '2026-10-12', payor: 'DELA CRUZ,  Maria Teresa', company: '', amount: 9100000, mode: 'Check' };

describe('proof of payment', () => {
  it('starts as the whole amount due, paid today, and marks the statement paid with its proof', () => {
    expect(draft()).toEqual({ date: '2026-10-30', amount: '91000.00', method: '', short: '', receipt: '' });
    const r = keepPayment(sampleState(), LATE, { ...draft(), method: 'GCash' }, file('slip.pdf'), true, ctx);

    expect(r.record).toMatchObject({ status: 'Paid', payment: { date: '2026-10-30', amount: 91000, method: 'GCash', proofs: [{ name: 'slip.pdf' }] } });
    expect(r.record.payment).not.toHaveProperty('short');
    expect(outstanding(r.state).map((b) => b.no)).toEqual([SENT]);
    expect(r.state.log[0].text).toBe('010098-2026 from Dela Cruz, Maria Teresa marked paid (₱91,000.00 on Oct 30, 2026), with proof of payment.');
  });

  it('takes less than billed only with why, and keeps no why for the whole amount', () => {
    const less = { ...draft(), amount: '86,450' };

    expect(refusalOf(() => keepPayment(sampleState(), LATE, less, undefined, true, ctx))).toEqual({ error: '₱86,450.00 is ₱4,550.00 less than billed. Say why.', fields: ['short'] });
    expect(keepPayment(sampleState(), LATE, { ...less, short: 'Withholding tax' }, undefined, true, ctx).record.payment).toMatchObject({ amount: 86450, short: 'Withholding tax' });
    expect(keepPayment(sampleState(), LATE, { ...draft(), short: 'Withholding tax' }, undefined, true, ctx).record.payment).not.toHaveProperty('short');
  });

  it('refuses no date, one still to come, and no amount, naming the field', () => {
    const tried = (patch: Partial<PaymentDraft>) => refusalOf(() => keepPayment(sampleState(), LATE, { ...draft(), ...patch }, undefined, true, ctx))?.fields;

    expect([tried({ date: '' }), tried({ date: '2026-10-31' }), tried({ amount: '' }), tried({ amount: '0' }), tried({ amount: '-5' })]).toEqual([['date'], ['date'], ['amount'], ['amount'], ['amount']]);
  });

  it('adds a proof to an overdue or a paid statement and changes nothing else on it', () => {
    for (const no of [LATE, '010097-2026']) {
      const before = of(no);
      const { payment, ...rest } = keepPayment(sampleState(), no, draft(no), file('slip.pdf'), false, ctx).record;

      expect(rest).toEqual(before);
      expect(payment?.proofs).toHaveLength(1);
    }

    expect(() => keepPayment(sampleState(), LATE, draft(), undefined, false, ctx)).toThrow('Choose the proof of payment to keep.');
  });

  it('keeps proofs in order, removes one, and keeps them all when a sent statement is edited or a status changes', () => {
    const one = keepPayment(sampleState(), SENT, draft(SENT), file('a.pdf'), false, ctx);
    const two = keepPayment(one.state, SENT, paymentDraftOf(one.record, ctx), file('b.pdf'), false, ctx);
    const edited = saveStatement(two.state, statementDraftOf(two.record, two.state), ctx);

    expect(edited.record.payment).toEqual(two.record.payment);
    expect(setStatementStatus(edited.state, SENT, 'Overdue', ctx).record.payment).toEqual(two.record.payment);
    const left = removeProof(two.state, SENT, 'billing/x/a.pdf', ctx);

    expect(left.record.payment?.proofs?.map((f) => f.name)).toEqual(['b.pdf']);
    expect(removeProof(left.state, SENT, 'billing/x/b.pdf', ctx).record.payment).not.toHaveProperty('proofs');
    expect(() => removeProof(left.state, SENT, 'billing/x/a.pdf', ctx)).toThrow('removed already');
  });

  it('is not copied onto a new statement made from a paid one', () => {
    const paid = keepPayment(sampleState(), LATE, draft(), file('slip.pdf'), true, ctx);

    expect(saveStatement(paid.state, { ...statementDraftOf(paid.record, paid.state), due: '2026-11-30' }, ctx, true).record).not.toHaveProperty('payment');
  });

  it('refuses a void statement, and marking paid one someone else already did', () => {
    const voided = setStatementStatus(sampleState(), LATE, 'Void', ctx).state;

    expect(() => keepPayment(voided, LATE, draft(), file('slip.pdf'), false, ctx)).toThrow('is void and stays void');
    expect(() => keepPayment(sampleState(), '010097-2026', draft('010097-2026'), undefined, true, ctx)).toThrow('is already paid');
  });

  it('takes an acknowledgement receipt as the proof, the client’s own offered first', () => {
    const other = { ...receipt, no: 'AR-2026-0008', payor: 'Someone Else' };

    expect(receiptsFor(sampleState(), of(LATE), [other, receipt]).map((r) => r.no)).toEqual(['AR-2026-0007', 'AR-2026-0008']);
    const d = withReceipt(draft(), receipt);

    expect(d).toMatchObject({ date: '2026-10-12', amount: '91000.00', method: 'Check', receipt: 'AR-2026-0007' });
    expect(keepPayment(sampleState(), LATE, d, undefined, false, ctx).record).toMatchObject({ status: 'Overdue', payment: { receipt: 'AR-2026-0007' } });
    expect(withReceipt(d, undefined).receipt).toBe('');
  });

  it('keeps a file under its statement’s number, whatever signs were typed in it', () => {
    expect(proofPath('888112426', 'k3')).toBe('billing/888112426/proof-k3');
    expect(proofPath('BS 2026/../7', 'k3')).toBe('billing/BS-2026-7/proof-k3');
  });
});
