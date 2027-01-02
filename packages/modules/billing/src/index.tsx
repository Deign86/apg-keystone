import { EarlierPicks, Button, Checkbox, EmptyState, Field, FieldRow, FigureStrip, FormSection, Panel, Register, ScreenHeader, SelectInput, StatusPill, Tabs, TextArea, TextInput, useConfirm, type Column, type Refusal, type RowAction } from '@keystone/ui';
import { useCallback, useMemo, useRef, useState } from 'react';
import { companyOf, count, nameOf, peso, shortDate, type Statement, SERVICES } from '@keystone/core';
import { FileText } from 'lucide-react';
import { billingFigure, clientBilling, billingFinding, billingWaiting, EWT_RATES, late, markOverdue, newStatement, outstanding, outstandingTotal, statementDraftBlank, statementDraftFrom, statementDraftTitle, paidInto, payInto, earlierStatementEntries, readyStatements, rememberedCharges, saveStatement, setStatementStatus, setStatementsStatus, STATEMENT_STATUSES, statementDraftOf, statementLock, statementStages, statementTone, statementOf, statementsNewestFirst, statementTotals, withClient, withMonthly, withStatementDate, statementPayments, type StatementDraft, type StatementStatus, ID, TAG, refersTo } from './rules';
import { BankAccountPicker, ESignChecks, Fills, SaveDraftButton, SavedDrafts, SignatoryPicker, useDraft, useESigns, useSavedDrafts, useKeystone, useModuleApp, type ModuleApp, type ModuleDef, FormCard, LineEditor, PaperActions, Workspace } from '@keystone/kit';
import { ContractSheet, MonthlyClients, ReadyStatements, type ContractFor } from './MonthlyClients';
import { PaymentKept, PaymentSheet, type PaymentFor } from './PaymentSheet';
import { leadsMonths, monthlyClients } from './monthly';
import { STATEMENT_ESIGNS, StatementPaper } from './StatementPaper';

const DRAFT = `${ID}.draft`;

/** The screen's tabs: the statements issued, the clients billed every month, and the form with the statement it prints. */
type View = 'register' | 'monthly' | 'entry';

/** Which tab is shown, kept with the drafts so it is the same on coming back; Overview's and Home's actions open the form's. */
const VIEW = `${ID}.view`;

/** The accounts Bank Accounts keeps, for a new statement to pay into; none without that service. */
const keptAccounts = (app: ModuleApp, state = app.state) => app.service(SERVICES.bankAccounts)?.accounts(state) ?? [];

/**
 * "Pay into", when Bank Accounts is installed: the account a client pays into, picked, added under Others or removed as
 * a voucher's bank is. Picking one writes it into the payment instructions; the one shown is the account they name.
 */
function PayInto({ draft, setDraft }: { draft: StatementDraft; setDraft: (d: StatementDraft) => void }) {
  const { state } = useKeystone();
  const banks = useModuleApp().service(SERVICES.bankAccounts);

  if (!banks) return null;
  const named = paidInto(draft.notes, banks.accounts(state));

  return (
    <BankAccountPicker
      label="Pay into"
      value={named ? banks.label(named) : ''}
      onChange={(_, account) => { if (account) setDraft({ ...draft, notes: payInto(draft.notes, account) }); }}
      hint="Writes the account into the payment instructions. Others adds one not listed."
      noneHint="No bank accounts are kept yet: add the one clients pay into under Others, or type the instructions below."
      after="every statement after this one"
      kept="Statements already issued keep the payment instructions written on them."
    />
  );
}

function Billing() {
  const { state, ctx, run, notify } = useKeystone();
  // Everyone who has signed a statement, to pick again.
  const signed = state.bs.flatMap((b) => [b.prepared ?? '', b.checked ?? '', b.approved ?? '']);
  const app = useModuleApp();
  const accounts = keptAccounts(app);
  const confirm = useConfirm();
  const [draft, setDraft] = useDraft(DRAFT, () => newStatement(state, ctx, accounts));
  const [eSigns, setESign] = useESigns(ID, STATEMENT_ESIGNS);
  const [view, setView] = useDraft<View>(VIEW, () => 'register');
  const drafts = useSavedDrafts(draft, setDraft, { module: ID, title: statementDraftTitle, blank: statementDraftBlank, restore: (d) => statementDraftFrom(state, ctx, accounts, d) });
  const [error, setError] = useState<Refusal | null>(null);
  const paper = useRef<HTMLDivElement>(null);
  // The statement just saved, offered back from the blank form after it.
  const [last, setLast] = useState<string | null>(null);
  const [contract, setContract] = useState<ContractFor | null>(null);
  const [paying, setPaying] = useState<PaymentFor | null>(null);
  const editing = draft.editing ? state.bs.find((b) => b.no === draft.editing) : undefined;
  // Repeated details (docs/adr/0053): the charges billed before.
  const charges = useMemo(() => rememberedCharges(state), [state]);
  const offered = useMemo(() => earlierStatementEntries(state), [state]);
  const live = statementOf(draft);
  const t = statementTotals(live);
  const open = outstanding(state);
  // A statement paid, overdue or void is not changed any more: it says so before anything is typed.
  const closed = editing ? statementLock(editing) : null;

  const save = useCallback((asNew = false) => {
    const r = run((s, c) => saveStatement(s, draft, c, asNew));
    setError(r.ok ? null : r);

    if (!r.ok) return;
    drafts.finish(draft);
    setLast(r.record.no);
    setDraft(newStatement(r.state, ctx, keptAccounts(app, r.state)));
  }, [run, draft, ctx, setDraft, app, drafts]);

  const load = (b: Statement) => { setDraft(statementDraftOf(b, state)); setError(null); setLast(null); setView('entry'); };

  /** The next month's statement put in the form, to be checked and sent. */
  const fillIn = (d: StatementDraft) => { setDraft(d); setError(null); setLast(null); setView('entry'); notify(`${d.client}: ${shortDate(d.date)} filled in. Check it, then save it.`); };

  const columns: Column<Statement>[] = [
    { key: 'no', header: 'Invoice No.', width: 128, cell: (b) => <span className="font-semibold text-gold-bright tabular-nums">{b.no}</span> },
    { key: 'client', header: 'Client', cell: (b) => nameOf(state, b.client) },
    { key: 'invoiced', header: 'Invoice date', width: 120, detail: true, cell: (b) => <span className="text-ink-2 tabular-nums">{shortDate(b.invoiceDate ?? b.date)}</span> },
    { key: 'due', header: 'Due', width: 104, cell: (b) => <span className="text-ink-2 tabular-nums">{shortDate(b.due)}</span> },
    { key: 'amount', header: 'Amount due', width: 132, align: 'right', cell: (b) => <span className="text-sm font-semibold">{peso(statementTotals(b).due)}</span> },
    { key: 'status', header: 'Status', width: 140, cell: (b) => <StatusPill status={b.status} tone={statementTone(b.status)} /> },
  ];

  return (
    <>
      <ScreenHeader
        eyebrow="Receivables"
        title="Billing Statements"
        line={open.length
          ? `${peso(outstandingTotal(state))} outstanding on ${count(open.length, 'statement')}, ${late(state, ctx).length} overdue.`
          : `${state.bs.length ? 'Every statement is paid.' : 'No statement issued yet.'} VAT and withholding follow each client’s setup in the directory.`}
        actions={<Button kind={view === 'register' && state.bs.length ? 'primary' : 'secondary'} onClick={() => { setDraft(newStatement(state, ctx, accounts)); setError(null); setLast(null); setView('entry'); }}>New statement</Button>}
      />
      <Tabs<View>
        label="Billing statements"
        value={view}
        onChange={setView}
        tabs={[
          {
            value: 'register',
            label: 'Statements issued',
            note: state.bs.length,
            panel: (
              <>
              <ReadyStatements onOpen={fillIn} />
              <SavedDrafts drafts={drafts} noun="statement" onOpen={() => { setError(null); setView('entry'); }} />
              {state.bs.length > 0 && <div className="mb-4"><FigureStrip figures={statementStages(state, ctx)} /></div>}
              <Panel>
                <Register
                  label="Statements issued"
                  columns={columns}
                  rows={statementsNewestFirst(state)}
                  rowKey={(b) => b.no}
                  onOpen={(b) => { load(b); notify(`${b.no} loaded into the form.`); }}
                  current={draft.editing}
                  paged
                  actions={(b) => [
                    ...STATEMENT_STATUSES.filter((s) => s !== 'Void').map((s) => ({
                      label: s === 'Paid' ? 'Mark paid…' : `Mark ${s.toLowerCase()}`, disabled: b.status === s || b.status === 'Void',
                      onSelect: () => { if (s === 'Paid') setPaying({ no: b.no, settle: true }); else run((st, c) => setStatementStatus(st, b.no, s, c)); },
                    })),
                    { label: 'Proof of payment…', disabled: b.status === 'Void', onSelect: () => setPaying({ no: b.no, settle: false }) },
                    { label: 'Bill every month…', disabled: b.status === 'Void' || !!b.repeat, onSelect: () => setContract({ name: nameOf(state, b.client), until: '', from: b.no }) },
                    { label: 'Void statement…', danger: true, disabled: b.status === 'Void', onSelect: () => confirm({ title: `Void ${b.no}?`, body: `${peso(statementTotals(b).due)} billed to ${nameOf(state, b.client)}. A void statement stays in the register and cannot be reopened.`, confirm: 'Void statement', danger: true, onConfirm: () => run((st, c) => setStatementStatus(st, b.no, 'Void', c)) }) },
                  ]}
                  bulk={(picked, clear): RowAction[] => {
                    const open = picked.filter((b) => b.status !== 'Void');
                    const to = (status: StatementStatus) => open.filter((b) => b.status !== status);
                    const move = (status: StatementStatus, nos: string[]) => { if (run((st, c) => setStatementsStatus(st, nos, status, c)).ok) clear(); };

                    return [
                      ...STATEMENT_STATUSES.filter((s) => s !== 'Void').map((s) => ({ label: `Mark ${s.toLowerCase()} (${to(s).length})`, disabled: !to(s).length, onSelect: () => move(s, to(s).map((b) => b.no)) })),
                      { label: `Void (${open.length})…`, danger: true, disabled: !open.length, onSelect: () => confirm({ title: `Void ${count(open.length, 'statement')}?`, body: `${open.map((b) => b.no).join(', ')}. A void statement stays in the register and cannot be reopened.`, confirm: 'Void statements', danger: true, onConfirm: () => move('Void', open.map((b) => b.no)) }) },
                    ];
                  }}
                  empty={<EmptyState text="No statements yet." action={<Button size="sm" kind="primary" onClick={() => setView('entry')}>Bill the first client</Button>} />}
                />
              </Panel>
              </>
            ),
          },
          {
            value: 'monthly',
            label: 'Monthly clients',
            note: monthlyClients(state).length,
            panel: <MonthlyClients onOpen={fillIn} onContract={setContract} />,
          },
          {
            value: 'entry',
            label: 'Statement entry',
            note: editing ? editing.no : 'New',
            panel: (
              <Workspace
                previewTitle="Document preview"
                form={
                  <FormCard
                    id="bs-form"
                    holds={editing && { label: editing.no, find: (s) => s.bs.find((b) => b.no === editing.no) }}
                    eyebrow="Statement entry"
                    title={editing ? `Editing ${editing.no}` : 'New statement'}
                    onSubmit={() => save()}
                    error={error}
                    last={last && !editing ? { no: last, open: () => { const b = state.bs.find((x) => x.no === last);

                      if (b) load(b);
                    } } : null}
                    actions={<>
                      <PaperActions paper={paper} file={`${draft.no.trim() || draft.editing}.pdf`} />
                      {editing && <Button kind={closed ? 'primary' : 'secondary'} onClick={() => save(true)}>Save as new</Button>}
                      <SaveDraftButton drafts={drafts} />
                      {!closed && <Button kind="primary" type="submit">{editing ? 'Save changes' : 'Save and mark as sent'}</Button>}
                    </>}
                  >
                    {closed && <p className="m-0 rounded-control bg-ink/6 px-3 py-2 text-[13px] text-pretty text-ink-2">{closed}</p>}
                    {editing && <PaymentKept statement={editing} onPay={setPaying} />}
                    <FieldRow>
                      <Fills part="no">
                        <Field name="no" label="Invoice No." hint={editing ? 'Change it to renumber this statement.' : 'The next number; change it if you need to.'}>
                          <TextInput figures value={draft.no} onChange={(no) => setDraft({ ...draft, no })} />
                        </Field>
                      </Fills>
                      <Fills part="date"><Field label="Date"><TextInput type="date" value={draft.date} onChange={(date) => setDraft(withStatementDate(state, draft, date))} /></Field></Fills>
                    </FieldRow>
                    <FieldRow>
                      <Fills part="invoiceDate"><Field label="Invoice date"><TextInput type="date" value={draft.invoiceDate} onChange={(invoiceDate) => setDraft({ ...draft, invoiceDate })} /></Field></Fills>
                      <Fills part="due"><Field name="due" label="Due date"><TextInput type="date" value={draft.due} onChange={(due) => setDraft({ ...draft, due })} /></Field></Fills>
                    </FieldRow>
                    <FormSection>Bill to</FormSection>
                    <Fills part="paymentMode"><Field label="Mode of payment" hint="How Bill to pays, as it prints in the invoice box under the due date."><TextInput placeholder="Check, bank transfer, cash" suggestions={offered.paymentModes} value={draft.paymentMode} onChange={(paymentMode) => setDraft({ ...draft, paymentMode })} /></Field></Fills>
                    <Fills part="billTo">
                      <Field name="client" label="Bill to" hint="As it prints. A client’s name from the directory, or one billed before, brings its TIN, VAT, withholding and Attention, and their address and mode of payment from their last statement.">
                        <TextInput capitalize placeholder="Client name" suggestions={offered.clients} value={draft.client} onChange={(client) => setDraft(withClient(state, draft, client))} />
                      </Field>
                    </Fills>
                    <Fills part="address"><Field label="Address" optional><TextInput placeholder="Street, city" value={draft.address} onChange={(address) => setDraft({ ...draft, address })} /></Field></Fills>
                    <Fills part="tin"><Field label="TIN" optional><TextInput placeholder="000-000-000-000" value={draft.tin} onChange={(tin) => setDraft({ ...draft, tin })} /></Field></Fills>
                    <Fills part="attention"><Field label="Attention" optional><TextInput capitalize placeholder="Contact person" suggestions={offered.attention} value={draft.attention} onChange={(attention) => setDraft({ ...draft, attention })} /></Field></Fills>
                    <Fills part="lines"><LineEditor title="Charges" pricing="unit" lines={draft.lines} remembered={charges} onChange={(lines) => setDraft({ ...draft, lines })} /></Fills>
                    <Fills part="totals">
                      <div className="flex flex-wrap gap-x-5 gap-y-2">
                        <Checkbox checked={draft.vat} onChange={(vat) => setDraft({ ...draft, vat })}>Add 12% VAT</Checkbox>
                        <Checkbox checked={draft.ewt} onChange={(ewt) => setDraft({ ...draft, ewt })}>Less {draft.ewtRate}% expanded withholding tax</Checkbox>
                      </div>
                      {draft.ewt && (
                      <Field name="ewtRate" label="EWT rate" hint="2% on services; 5% on rentals and professional fees.">
                          <SelectInput
                            value={String(draft.ewtRate)}
                            onChange={(rate) => setDraft({ ...draft, ewtRate: Number(rate) })}
                            options={EWT_RATES.map((r) => ({ value: String(r), label: `${r}%` }))}
                          />
                        </Field>
                      )}
                    </Fills>
                    <div className="text-right" aria-live="polite">
                      <p className="m-0 text-[13px] text-ink-2 tabular-nums">
                        Subtotal {peso(t.subtotal)}{draft.vat ? ` · VAT ${peso(t.vat)}` : ''}{draft.ewt ? ` · EWT (${peso(t.ewt)})` : ''}
                      </p>
                      <p className="m-0 text-xl font-semibold text-ink tabular-nums">{peso(t.due)}</p>
                    </div>
                    <FormSection>Monthly billing</FormSection>
                    {editing && !leadsMonths(state, editing) ? (
                      <p className="m-0 text-[13px] text-pretty text-ink-2">One of the months billed to this client. Change their monthly billing under Monthly clients.</p>
                    ) : (
                      <>
                        <Checkbox checked={draft.monthly} onChange={(monthly) => setDraft(withMonthly(state, draft, monthly, ctx))}>Bill every month</Checkbox>
                        {draft.monthly && (
                          <Field name="until" label="Contract ends" optional hint="Each month’s statement is filled in from this one, dated the 27th and due the 1st, for you to check and send. None is due after the contract ends. Blank: until you stop it.">
                            <TextInput type="date" value={draft.until} onChange={(until) => setDraft({ ...draft, until })} />
                          </Field>
                        )}
                      </>
                    )}
                    <FormSection>Payment</FormSection>
                    <Fills part="notes">
                      <PayInto draft={draft} setDraft={setDraft} />
                      <Field label="Payment instructions"><TextArea rows={7} value={draft.notes} onChange={(notes) => setDraft({ ...draft, notes })} /></Field>
                    </Fills>
                    <Fills part="penalty"><Field label="Penalty" hint="The late-payment penalty, printed under the payment instructions."><TextArea rows={2} value={draft.penalty} onChange={(penalty) => setDraft({ ...draft, penalty })} /></Field></Fills>
                    <Fills part="note">
                      <Field label="Notes" hint="Optional. The statement prints Notes only when something is typed here."><TextArea rows={4} value={draft.note} onChange={(note) => setDraft({ ...draft, note })} /></Field>
                      <EarlierPicks values={offered.notes} value={draft.note} onPick={(note) => setDraft({ ...draft, note })} />
                    </Fills>
                    <FormSection>Signatories</FormSection>
                    {/* Each signatory's name over their position, as the statement prints them. */}
                    <FieldRow min={120}>
                      <Fills part="prepared">
                        <div className="flex min-w-0 flex-col gap-2.5">
                          <SignatoryPicker label="Prepared by" names={signed} value={draft.prepared} onChange={(prepared) => setDraft({ ...draft, prepared })} />
                          <Field label="Preparer's position"><TextInput value={draft.preparedPos} onChange={(preparedPos) => setDraft({ ...draft, preparedPos })} /></Field>
                        </div>
                      </Fills>
                      <Fills part="checked">
                        <div className="flex min-w-0 flex-col gap-2.5">
                          <SignatoryPicker label="Checked by" names={signed} value={draft.checked} onChange={(checked) => setDraft({ ...draft, checked })} />
                          <Field label="Checker's position"><TextInput value={draft.checkedPos} onChange={(checkedPos) => setDraft({ ...draft, checkedPos })} /></Field>
                        </div>
                      </Fills>
                      <Fills part="approved">
                        <div className="flex min-w-0 flex-col gap-2.5">
                          <SignatoryPicker label="Approved by" names={signed} value={draft.approved} onChange={(approved) => setDraft({ ...draft, approved })} />
                          <Field label="Approver's position"><TextInput value={draft.approvedPos} onChange={(approvedPos) => setDraft({ ...draft, approvedPos })} /></Field>
                        </div>
                      </Fills>
                    </FieldRow>
                    <ESignChecks lines={[['prepared', 'Prepared by', draft.prepared], ['checked', 'Checked by', draft.checked], ['approved', 'Approved by', draft.approved]]} eSigns={eSigns} onChange={setESign} />
                  </FormCard>
                }
                preview={<StatementPaper ref={paper} statement={{ ...live, no: draft.no.trim() || draft.editing || '' }} billTo={draft.client} company={companyOf(state)} terms={companyOf(state).billingTerms} eSigns={eSigns} />}
              />
            ),
          },
        ]}
      />
      {paying && <PaymentSheet asked={paying} onClose={() => setPaying(null)} />}
      {contract && <ContractSheet asked={contract} onClose={() => setContract(null)} />}
    </>
  );
}

export const billingModule: ModuleDef = {
  id: ID,
  title: 'Billing Statements',
  blurb: 'Issue statements of account, with VAT and withholding from each client’s setup.',
  order: 3,
  reads: ['bs', 'drafts', 'dir'],
  section: 'finance',
  icon: FileText,
  onHome: true,
  stat: (s) => ['Outstanding', peso(outstandingTotal(s))],
  figure: billingFigure,
  finding: billingFinding,
  waiting: billingWaiting,
  openWaiting: (no, app) => {
    const b = app.state.bs.find((x) => x.no === no);

    // A monthly client's next statement is not in the register yet: it is waiting under the number it will take.
    const draft = b ? statementDraftOf(b, app.state) : readyStatements(app.state, app.ctx).find((r) => r.draft.no === no)?.draft;

    if (draft) {
      app.setDraft(DRAFT, draft);
      app.setDraft<View>(VIEW, 'entry');
    }

    app.go(ID);
  },
  create: { label: 'New statement', run: (app) => { app.setDraft(DRAFT, newStatement(app.state, app.ctx, keptAccounts(app))); app.setDraft<View>(VIEW, 'entry'); app.go(ID); } },
  refersTo,
  selects: { Client: 'Billing Statements' },
  logTags: { [TAG]: 'Billing' },
  onOpen: markOverdue,
  provides: { [SERVICES.statementPayments]: statementPayments, [SERVICES.clientBilling]: clientBilling },
  Screen: Billing,
};
