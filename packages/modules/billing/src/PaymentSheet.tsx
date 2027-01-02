import { Button, Field, FieldMarks, FieldRow, SectionLabel, SelectInput, Sheet, SheetActions, TextInput, useConfirm, type Refusal } from '@keystone/ui';
import { keptFile, nameOf, parseAmount, peso, SCAN_FILES, SERVICES, shortDate, toCentavos, type KeptFile, type Statement } from '@keystone/core';
import { FileLine, PickFile, useKeptFiles, useKeystone, useModuleApp, type FileToKeep } from '@keystone/kit';
import { useId, useState, type FormEvent } from 'react';
import { keepPayment, METHODS, paymentDraftOf, proofPath, receiptsFor, removeProof, SHORT_REASONS, shortBy, withReceipt } from './payment';
import { statementTotals } from './rules';

// What was paid on a statement and the proof of it (docs/adr/0110): the dialog that asks, and what a statement shows of it.

/** What the payment dialog is asked for: marking a statement paid, or only keeping its proof. */
export interface PaymentFor { no: string; settle: boolean }

/** The receipts issued, for whoever's role opens Acknowledgement Receipts; nothing without it. */
function useReceipts() {
  const app = useModuleApp();
  const receipts = app.service(SERVICES.issuedReceipts);

  return receipts && app.has('receipts') ? { list: receipts.list(app.state), show: (no: string) => receipts.show(app, no) } : undefined;
}

export function PaymentSheet({ asked, onClose }: { asked: PaymentFor; onClose: () => void }) {
  const { state } = useKeystone();
  const b = state.bs.find((x) => x.no === asked.no);

  return b ? <PaymentForm key={b.no} statement={b} settle={asked.settle} onClose={onClose} /> : null;
}

function PaymentForm({ statement: b, settle, onClose }: { statement: Statement; settle: boolean; onClose: () => void }) {
  const { state, ctx, run } = useKeystone();
  const receipts = useReceipts();
  const kept = useKeptFiles();
  const [draft, setDraft] = useState(() => paymentDraftOf(b, ctx));
  const [picked, setPicked] = useState<FileToKeep | null>(null);
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();
  const less = shortBy(b, parseAmount(draft.amount) ?? statementTotals(b).due);
  const offered = receiptsFor(state, b, receipts?.list ?? []);

  const save = async (e: FormEvent) => {
    e.preventDefault();

    const r = picked
      ? await kept.keep('proof', picked, (p, nonce, c) => keptFile(proofPath(b.no, nonce), p, SCAN_FILES, c), (file) => (s, c) => keepPayment(s, b.no, draft, file, settle, c))
      : run((s, c) => keepPayment(s, b.no, draft, undefined, settle, c));

    if (r?.ok) onClose(); else setError(r);
  };

  return (
    <Sheet
      open
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={settle ? `Mark ${b.no} paid` : `Proof of payment for ${b.no}`}
      description={`${peso(statementTotals(b).due)} billed to ${nameOf(state, b.client)}, due ${shortDate(b.due)}.`}
    >
      <form noValidate className="flex flex-col gap-4" onSubmit={(e) => void save(e)}>
        <FieldMarks refusal={error} describedBy={said}>
          {offered.length > 0 && (
            <Field label="Acknowledgement receipt" optional hint="The receipt issued for this payment, if there is one. It fills in the date, amount and method.">
              <SelectInput
                value={draft.receipt}
                onChange={(no) => setDraft(withReceipt(draft, offered.find((r) => r.no === no)))}
                options={[{ value: '', label: 'None' }, ...offered.map((r) => ({ value: r.no, label: `${r.no} · ${r.payor} · ${peso(r.amount)}` }))]}
              />
            </Field>
          )}
          <FieldRow>
            <Field name="date" label="Date paid"><TextInput type="date" value={draft.date} onChange={(date) => setDraft({ ...draft, date })} /></Field>
            <Field name="amount" label="Amount received"><TextInput figures value={draft.amount} onChange={(amount) => setDraft({ ...draft, amount })} /></Field>
          </FieldRow>
          {less > 0 && (
            <Field name="short" label="Why less than billed" hint={`${peso(less)} less. For example, withholding tax.`}>
              <TextInput suggestions={SHORT_REASONS} value={draft.short} onChange={(short) => setDraft({ ...draft, short })} />
            </Field>
          )}
          <Field label="Method" optional><TextInput suggestions={METHODS} value={draft.method} onChange={(method) => setDraft({ ...draft, method })} /></Field>
        </FieldMarks>
        <PickFile kept={kept} types={SCAN_FILES} label="Choose proof of payment…" picked={picked} onPick={(file) => { setPicked(file); setError(null); }} />
        {error && <p id={said} role="alert" className="m-0 text-[13px] text-pretty text-bad">{error.error}</p>}
        <SheetActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button kind="primary" type="submit" disabled={kept.busy !== null}>{kept.busy === 'proof' ? 'Keeping…' : settle ? 'Mark paid' : 'Save'}</Button>
        </SheetActions>
      </form>
    </Sheet>
  );
}

/** What a saved statement shows of its payment, over its form: what was received, each proof to open, and adding one. */
export function PaymentKept({ statement: b, onPay }: { statement: Statement; onPay: (asked: PaymentFor) => void }) {
  const confirm = useConfirm();
  const kept = useKeptFiles();
  const receipts = useReceipts();
  const id = useId();
  const { payment } = b;

  if (b.status === 'Void' && !payment) return null;
  const less = payment ? shortBy(b, toCentavos(payment.amount)) : 0;

  const remove = (file: KeptFile) => confirm({
    title: 'Remove this proof of payment?', body: `${file.name} is deleted with it. ${b.no} stays ${b.status.toLowerCase()}.`, confirm: 'Remove proof', danger: true,
    onConfirm: () => void kept.remove('proof', [file], (s, c) => removeProof(s, b.no, file.path, c)),
  });

  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 rounded-control border border-line p-3">
      <SectionLabel id={id}>Proof of payment</SectionLabel>
      {payment ? (
        <p className="m-0 text-[13px] text-pretty">
          <span className="font-semibold tabular-nums">{peso(toCentavos(payment.amount))}</span> received on {shortDate(payment.date)}{payment.method ? ` (${payment.method})` : ''}.
          {less > 0 && ` ${peso(less)} less than billed: ${payment.short ?? ''}.`}
        </p>
      ) : <p className="m-0 text-[13px] text-ink-2">None kept yet.</p>}
      {payment?.receipt && (receipts
        ? <div><Button size="sm" onClick={() => receipts.show(payment.receipt!)}>Open receipt {payment.receipt}</Button></div>
        : <p className="m-0 text-[13px] text-ink-2">Receipt {payment.receipt}</p>)}
      {payment?.proofs && (
        <ul aria-label="Proofs of payment" className="m-0 flex list-none flex-col gap-2 p-0">
          {payment.proofs.map((file) => (
            <li key={file.path} className="flex flex-wrap items-center justify-between gap-2">
              <FileLine file={file} onOpen={() => void kept.open(file)} />
              <Button size="sm" kind="quiet" aria-label={`Remove ${file.name}`} disabled={kept.busy !== null} onClick={() => remove(file)}>Remove…</Button>
            </li>
          ))}
        </ul>
      )}
      {b.status !== 'Void' && (
        <div className="flex flex-wrap gap-2">
          {b.status !== 'Paid' && <Button size="sm" onClick={() => onPay({ no: b.no, settle: true })}>Mark paid…</Button>}
          <Button size="sm" onClick={() => onPay({ no: b.no, settle: false })}>{payment ? 'Change or add proof…' : 'Add proof…'}</Button>
        </div>
      )}
    </section>
  );
}
