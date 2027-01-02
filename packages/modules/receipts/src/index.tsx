import { Button, EarlierPicks, EmptyState, Field, FieldRow, FormSection, Panel, Register, ScreenHeader, SelectInput, Tabs, TextArea, TextInput, useConfirm, type Column, type Refusal } from '@keystone/ui';
import { useCallback, useMemo, useRef, useState } from 'react';
import { companyOf, peso, SERVICES, shortDate, type IssuedReceipts } from '@keystone/core';
import { Fills, FormCard, LineEditor, PaperActions, SaveDraftButton, SavedDrafts, SignatoryPicker, useDraft, useESigns, ESignChecks, useKeystone, useSavedDrafts, Workspace, type ModuleDef } from '@keystone/kit';
import { Receipt as ReceiptIcon } from 'lucide-react';
import {
  earlierReceiptEntries, ID, newReceipt, PAY_MODES, receiptDraftBlank, receiptDraftFrom, receiptDraftOf, receiptDraftTitle, receiptOf, receiptsLine,
  receiptsNewestFirst, receiptsOf, receiptTotal, rememberedReceiptLines, removeReceipt, saveReceipt, TAG, withDate, withPayor, type Receipt, type ReceiptDraft,
} from './rules';
import { RECEIPT_ESIGNS, ReceiptPaper } from './ReceiptPaper';

const DRAFT = `${ID}.draft`;

/** The screen's two tabs: the receipts saved, and the form with the paper it prints. */
type View = 'register' | 'entry';

/** Which tab is shown, kept with the drafts so it is the same on coming back; Overview's action opens the form's. */
const VIEW = `${ID}.view`;

const MODES = PAY_MODES.map((m) => ({ value: m, label: m }));

function Receipts() {
  const { state, ctx, run, notify } = useKeystone();
  const confirm = useConfirm();
  const [draft, setDraft] = useDraft<ReceiptDraft>(DRAFT, () => newReceipt(state, ctx));
  const [eSigns, setESign] = useESigns(ID, RECEIPT_ESIGNS);
  const drafts = useSavedDrafts(draft, setDraft, { module: ID, title: receiptDraftTitle, blank: receiptDraftBlank, restore: (d) => receiptDraftFrom(state, ctx, d) });
  const [error, setError] = useState<Refusal | null>(null);
  const paper = useRef<HTMLElement>(null);
  const [view, setView] = useDraft<View>(VIEW, () => 'register');
  // The receipt just saved, offered back from the blank form after it.
  const [last, setLast] = useState<string | null>(null);
  const live = receiptOf(draft);
  const set = (patch: Partial<ReceiptDraft>) => setDraft({ ...draft, ...patch });
  // Repeated details (docs/adr/0053): what the receipts saved before offer the form.
  const offered = useMemo(() => earlierReceiptEntries(state), [state]);
  const remembered = useMemo(() => rememberedReceiptLines(state), [state]);

  const save = useCallback((asNew = false) => {
    const r = run((s, c) => saveReceipt(s, draft, c, asNew));
    setError(r.ok ? null : r);

    if (!r.ok) return;
    drafts.finish(draft);
    setLast(r.record.no);
    setDraft(newReceipt(r.state, ctx));
  }, [run, draft, ctx, setDraft, drafts]);

  const load = (r: Receipt) => { setDraft(receiptDraftOf(r)); setError(null); setLast(null); setView('entry'); };
  const fresh = () => { setDraft(newReceipt(state, ctx)); setError(null); setLast(null); setView('entry'); };

  const columns: Column<Receipt>[] = [
    { key: 'no', header: 'Receipt No.', width: 128, cell: (r) => <span className="font-semibold text-gold-bright tabular-nums">{r.no}</span> },
    { key: 'date', header: 'Date', width: 112, cell: (r) => <span className="text-ink-2 tabular-nums">{shortDate(r.date)}</span> },
    { key: 'payor', header: 'Received from', cell: (r) => <>{r.payor}{r.company && <span className="block text-xs text-ink-2">{r.company}</span>}</> },
    { key: 'mode', header: 'Mode', width: 120, cell: (r) => r.mode },
    { key: 'amount', header: 'Amount', width: 132, align: 'right', cell: (r) => <span className="text-sm font-semibold">{peso(receiptTotal(r))}</span> },
  ];

  return (
    <>
      <ScreenHeader
        eyebrow="Collections"
        title="Acknowledgement Receipts"
        line={receiptsLine(state)}
        actions={<Button kind={view === 'register' && receiptsOf(state).length ? 'primary' : 'secondary'} onClick={fresh}>New receipt</Button>}
      />
      <Tabs<View>
        label="Acknowledgement receipts"
        value={view}
        onChange={setView}
        tabs={[
          {
            value: 'register',
            label: 'Receipts issued',
            note: receiptsOf(state).length,
            panel: (
              <>
                <SavedDrafts drafts={drafts} noun="receipt" onOpen={() => { setError(null); setView('entry'); }} />
                <Panel>
                  <Register
                    label="Receipts issued"
                    columns={columns}
                    rows={receiptsNewestFirst(state)}
                    rowKey={(r) => r.no}
                    onOpen={(r) => { load(r); notify(`${r.no} loaded into the form.`); }}
                    current={draft.editing}
                    paged
                    actions={(r) => [{
                      label: 'Remove…', danger: true,
                      onSelect: () => confirm({
                        title: `Remove ${r.no}?`, body: `The receipt for ${peso(receiptTotal(r))} from ${r.payor} is removed. A printed copy is not affected.`,
                        confirm: 'Remove receipt', danger: true,
                        onConfirm: () => {
                          const out = run((s, c) => removeReceipt(s, r.no, c));

                          if (out.ok && draft.editing === r.no) setDraft(newReceipt(out.state, ctx));
                        },
                      }),
                    }]}
                    empty={<EmptyState text="No receipts yet." action={<Button size="sm" kind="primary" onClick={() => setView('entry')}>Issue the first one</Button>} />}
                  />
                </Panel>
              </>
            ),
          },
          {
            value: 'entry',
            label: 'Receipt entry',
            note: draft.editing ?? 'New',
            panel: (
              <Workspace
                previewTitle="Acknowledgement receipt"
                form={
                  <FormCard
                    id="ar-form"
                    holds={draft.editing ? { label: draft.editing, find: (s) => receiptsOf(s).find((r) => r.no === draft.editing) } : undefined}
                    eyebrow="Receipt entry"
                    title={draft.editing ? `Editing ${draft.editing}` : 'New receipt'}
                    onSubmit={() => save()}
                    error={error}
                    last={last && !draft.editing ? { no: last, open: () => { const r = receiptsOf(state).find((x) => x.no === last);

                      if (r) load(r);
                    } } : null}
                    actions={<>
                      <PaperActions paper={paper} file={`${draft.editing ?? (live.no || 'Acknowledgement receipt')}.pdf`} />
                      {draft.editing && <Button onClick={() => save(true)}>Save as new</Button>}
                      <SaveDraftButton drafts={drafts} />
                      <Button kind="primary" type="submit">{draft.editing ? 'Save changes' : 'Save receipt'}</Button>
                    </>}
                  >
                    <FieldRow>
                      <Fills part="no">
                        <Field name="no" label="Receipt No." hint={draft.editing ? undefined : 'The next number; change it if you need to.'}>
                          <TextInput figures readOnly={!!draft.editing} value={draft.editing ?? draft.no} onChange={(no) => set({ no })} />
                        </Field>
                      </Fills>
                      <Fills part="date"><Field name="date" label="Date"><TextInput type="date" value={draft.date} onChange={(date) => setDraft(withDate(state, draft, date))} /></Field></Fills>
                    </FieldRow>
                    {/* Numbered by themselves from the date: 888 and MMDDYY, and the reference counts that day's receipts. */}
                    <FieldRow>
                      <Fills part="transaction"><Field label="Transaction No." hint="Automatic: 888 and the receipt's date."><TextInput figures readOnly value={draft.transaction} onChange={() => undefined} /></Field></Fills>
                      <Fills part="reference"><Field label="Reference" hint="Automatic: the transaction number and that day's count."><TextInput figures readOnly value={draft.reference} onChange={() => undefined} /></Field></Fills>
                    </FieldRow>

                    <FormSection>Client information</FormSection>
                    <Fills part="payor">
                      <Field name="payor" label="Client / Payor name" hint="Someone who paid before brings their company, contact number and email.">
                        <TextInput capitalize suggestions={offered.payors} value={draft.payor} onChange={(payor) => setDraft(withPayor(state, draft, payor))} />
                      </Field>
                    </Fills>
                    <Fills part="company"><Field label="Company name" optional><TextInput suggestions={offered.companies} value={draft.company} onChange={(company) => set({ company })} /></Field></Fills>
                    <FieldRow>
                      <Fills part="contact"><Field label="Contact number"><TextInput type="tel" value={draft.contact} onChange={(contact) => set({ contact })} /></Field></Fills>
                      <Fills part="email"><Field name="email" label="Email"><TextInput type="email" value={draft.email} onChange={(email) => set({ email })} /></Field></Fills>
                    </FieldRow>

                    <Fills part="lines">
                      <LineEditor title="Particulars" lines={draft.lines} remembered={remembered} amountPlaceholder="0.00 or Pending" onChange={(lines) => set({ lines })} />
                      <p className="m-0 text-xs text-ink-2">Type an amount, or Pending for one still to be paid: it prints PENDING and is not in the total.</p>
                    </Fills>
                    <p className="m-0 text-right text-xl font-semibold text-ink tabular-nums" aria-live="polite">
                      <span className="sr-only">Total amount received </span>{peso(receiptTotal(live))}
                    </p>

                    <FormSection>Mode of payment</FormSection>
                    <Fills part="mode">
                      <Field label="Paid by"><SelectInput value={draft.mode} onChange={(mode) => set({ mode: PAY_MODES.find((m) => m === mode) ?? 'Cash' })} options={MODES} /></Field>
                    </Fills>
                    {draft.mode !== 'Cash' && (
                      <FieldRow>
                        <Fills part="paymentRef"><Field label="Payment reference / Transaction ID" optional><TextInput value={draft.paymentRef} onChange={(paymentRef) => set({ paymentRef })} /></Field></Fills>
                        <Fills part="channel"><Field label="Bank / Payment channel"><TextInput suggestions={offered.channels} value={draft.channel} onChange={(channel) => set({ channel })} /></Field></Fills>
                      </FieldRow>
                    )}
                    {draft.mode === 'Check' && (
                      <FieldRow>
                        <Fills part="check"><Field name="check" label="Check No."><TextInput value={draft.check} onChange={(check) => set({ check })} /></Field></Fills>
                        <Fills part="checkDate"><Field name="checkDate" label="Check date"><TextInput type="date" value={draft.checkDate} onChange={(checkDate) => set({ checkDate })} /></Field></Fills>
                      </FieldRow>
                    )}

                    <Fills part="remarks">
                      <Field label="Transaction remarks" optional><TextArea value={draft.remarks} onChange={(remarks) => set({ remarks })} /></Field>
                      <EarlierPicks values={offered.remarks} value={draft.remarks} onPick={(remarks) => set({ remarks })} />
                    </Fills>

                    {/* The receiver, picked as every signed paper picks its signatories (docs/adr/0060), over their position. */}
                    <FormSection>Received by</FormSection>
                    <Fills part="receivedBy"><SignatoryPicker name="receivedBy" label="Received by" names={offered.receivers} value={draft.receivedBy} onChange={(receivedBy) => set({ receivedBy })} /></Fills>
                    <FieldRow>
                      <Fills part="receivedBy"><Field label="Receiver's position"><TextInput suggestions={offered.positions} value={draft.position} onChange={(position) => set({ position })} /></Field></Fills>
                      <Fills part="receivedOn"><Field label="Date received"><TextInput type="date" value={draft.receivedOn} onChange={(receivedOn) => set({ receivedOn })} /></Field></Fills>
                    </FieldRow>

                    {/* The client signs beside the receiver, under their company's name (the payor's, with no company). */}
                    <FormSection>Client / Payor signature</FormSection>
                    <FieldRow>
                      <Fills part="clientRep"><Field label="Signed for the client by"><TextInput capitalize suggestions={offered.clientReps} value={draft.clientRep} onChange={(clientRep) => set({ clientRep })} /></Field></Fills>
                      <Fills part="clientRep"><Field label="Their position"><TextInput suggestions={offered.clientPositions} value={draft.clientPosition} onChange={(clientPosition) => set({ clientPosition })} /></Field></Fills>
                    </FieldRow>
                    <ESignChecks lines={[['receivedBy', 'Received by', draft.receivedBy]]} eSigns={eSigns} onChange={setESign} />
                  </FormCard>
                }
                preview={<ReceiptPaper ref={paper} receipt={{ ...live, no: draft.editing ?? live.no }} company={companyOf(state)} eSigns={eSigns} />}
              />
            ),
          },
        ]}
      />
    </>
  );
}

/** Published as SERVICES.issuedReceipts, for a billing statement to name the receipt for its payment (docs/adr/0110). */
export const issuedReceipts: IssuedReceipts = {
  list: (s) => receiptsNewestFirst(s).map((r) => ({ no: r.no, date: r.date, payor: r.payor, company: r.company, amount: receiptTotal(r), mode: r.mode })),
  show: (app, no) => {
    const r = receiptsOf(app.state).find((x) => x.no === no);

    if (r) app.setDraft(DRAFT, receiptDraftOf(r));
    app.setDraft<View>(VIEW, r ? 'entry' : 'register');
    app.go(ID);
  },
};

export const receiptsModule: ModuleDef = {
  id: ID,
  title: 'Acknowledgement Receipts',
  blurb: 'Acknowledge a payment received, by cash, bank transfer or check, on the company’s receipt form.',
  // After Statements of Account, with the other documents.
  order: 3.7,
  reads: ['drafts'],
  section: 'finance',
  icon: ReceiptIcon,
  short: 'Receipts',
  onHome: true,
  stat: (s) => ['Issued', String(receiptsOf(s).length)],
  create: { label: 'New acknowledgement receipt', run: (app) => { app.setDraft(DRAFT, newReceipt(app.state, app.ctx)); app.setDraft<View>(VIEW, 'entry'); app.go(ID); } },
  logTags: { [TAG]: 'Acknowledgement Receipts' },
  provides: { [SERVICES.issuedReceipts]: issuedReceipts },
  Screen: Receipts,
};
