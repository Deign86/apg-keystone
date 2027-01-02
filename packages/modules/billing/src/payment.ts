import {
  isISODate, KeystoneError, logged, nameOf, parseAmount, peso, shortDate, toCentavos, today, toPesos,
  type Centavos, type Change, type Ctx, type IssuedReceipt, type KeptFile, type Statement, type StatementPayment, type TerminalState,
} from '@keystone/core';
import { ID, statementTotals, TAG } from './rules';

// What a client paid on a statement, and the proof of it (docs/adr/0110). None of it prints, so it is kept on a statement
// that can no longer be changed too.

/** Why less than billed is usually received, to pick from or type over. */
export const SHORT_REASONS = ['Withholding tax', 'Bank charges', 'Partial payment'];

export const METHODS = ['Bank transfer', 'Check', 'Cash', 'GCash'];

export interface PaymentDraft { date: string; amount: string; method: string; short: string; receipt: string }

const typed = (c: Centavos) => toPesos(c).toFixed(2);

/** The payment as kept, or one of the whole amount due, paid today the way the statement says. */
export function paymentDraftOf(b: Statement, ctx: Ctx): PaymentDraft {
  const p = b.payment;

  if (p) return { date: p.date, amount: typed(toCentavos(p.amount)), method: p.method ?? '', short: p.short ?? '', receipt: p.receipt ?? '' };

  return { date: today(ctx), amount: typed(statementTotals(b).due), method: b.paymentMode ?? '', short: '', receipt: '' };
}

/** The draft with a receipt picked: what was received, when and how are as the receipt says. */
export const withReceipt = (d: PaymentDraft, r: IssuedReceipt | undefined): PaymentDraft =>
  (r ? { ...d, receipt: r.no, date: r.date || d.date, amount: typed(r.amount), method: r.mode || d.method } : { ...d, receipt: '' });

/** The receipts a statement may name, those issued to its client first. */
export function receiptsFor(s: TerminalState, b: Statement, receipts: readonly IssuedReceipt[]): IssuedReceipt[] {
  const key = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();
  const client = key(nameOf(s, b.client));
  const theirs = (r: IssuedReceipt) => key(r.payor) === client || key(r.company) === client;

  return [...receipts.filter(theirs), ...receipts.filter((r) => !theirs(r))];
}

/** How much less than billed this amount is; 0 when it is all of it or more. */
export const shortBy = (b: Statement, amount: Centavos): Centavos => Math.max(0, statementTotals(b).due - amount);

/** Where a proof goes: under its statement's number, which may have been typed with any sign in it. */
export const proofPath = (no: string, nonce: string) => `${ID}/${no.replace(/[^A-Za-z0-9-]+/g, '-')}/proof-${nonce}`;

const found = (s: TerminalState, no: string): Statement => {
  const b = s.bs.find((x) => x.no === no);

  if (!b) throw new KeystoneError(`${no} is not in the register.`);

  return b;
};

const replaced = (s: TerminalState, b: Statement): TerminalState => ({ ...s, bs: s.bs.map((x) => (x.no === b.no ? b : x)) });

/**
 * Keeps what was paid on a statement, with a proof of it when there is one, added to those kept before. `settle` marks it
 * paid too; without it the status stays as it is, and one not paid yet needs a proof or a receipt to keep.
 */
export function keepPayment(s: TerminalState, no: string, d: PaymentDraft, file: KeptFile | undefined, settle: boolean, ctx: Ctx): Change<Statement> {
  const b = found(s, no);

  if (b.status === 'Void') throw new KeystoneError(`${no} is void and stays void.`);

  if (settle && b.status === 'Paid') throw new KeystoneError(`${no} is already paid.`);

  if (!isISODate(d.date)) throw new KeystoneError('Enter the date it was paid.', 'date');

  if (d.date > today(ctx)) throw new KeystoneError('The date paid is still to come.', 'date');
  const amount = parseAmount(d.amount);

  if (!amount || amount < 0) throw new KeystoneError('Enter the amount received.', 'amount');
  const less = shortBy(b, amount);
  const short = less ? d.short.trim() : '';

  if (less && !short) throw new KeystoneError(`${peso(amount)} is ${peso(less)} less than billed. Say why.`, 'short');
  const proofs = [...(b.payment?.proofs ?? []), ...(file ? [file] : [])];
  const paid = settle || b.status === 'Paid';

  if (!paid && !proofs.length && !d.receipt) throw new KeystoneError('Choose the proof of payment to keep.');
  const method = d.method.trim();

  const payment: StatementPayment = {
    date: d.date, amount: toPesos(amount), ...(method && { method }), ...(short && { short }), ...(d.receipt && { receipt: d.receipt }), ...(proofs.length && { proofs }),
  };

  const updated: Statement = { ...b, payment, ...(settle && { status: 'Paid' }) };
  const received = `${peso(amount)} on ${shortDate(d.date)}${less ? `, ${peso(less)} less than billed` : ''}`;
  const from = `${no} from ${nameOf(s, b.client)}`;
  const proof = file ? 'proof of payment' : '';
  const text = settle ? `${from} marked paid (${received})${proof && `, with ${proof}`}.` : `${from}: ${proof ? `${proof} added` : 'payment updated'} (${received}).`;
  const message = settle ? `${no} marked paid.` : file ? `Proof of payment kept on ${no}.` : `Payment on ${no} updated.`;

  return { state: logged(replaced(s, updated), TAG, text, ctx), record: updated, message };
}

/** Takes one proof off a statement; its payment stays as it is. */
export function removeProof(s: TerminalState, no: string, path: string, ctx: Ctx): Change<Statement> {
  const b = found(s, no);

  if (!b.payment?.proofs?.some((f) => f.path === path)) throw new KeystoneError('That proof of payment was removed already.');
  const { proofs, ...payment } = b.payment;
  const left = proofs.filter((f) => f.path !== path);
  const updated: Statement = { ...b, payment: { ...payment, ...(left.length && { proofs: left }) } };

  return { state: logged(replaced(s, updated), TAG, `${no} from ${nameOf(s, b.client)}: proof of payment removed.`, ctx), record: updated, message: `Proof of payment removed from ${no}.` };
}
