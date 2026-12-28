import { Button, EmptyState, Field, FieldGroup, FieldMarks, FieldRow, Panel, Register, ScreenHeader, SectionLabel, SelectInput, Sheet, SheetActions, StatusPill, TextInput, Tip, cn, useConfirm, type Column, type Refusal, type RowAction } from '@keystone/ui';
import { useId, useRef, useState } from 'react';
import {
  changeEach, DASH, companyOf, count, halfMonthsTo, peso, periodLabel, recordOf, recordsOf, SERVICES, shortDate, toCentavos, today,
  type DirectoryRecord, type Period,
} from '@keystone/core';
import { ESignChecks, printElement, savePdf, SignatoryPicker, useDraft, useESigns, useKeystone, useModuleApp, type ModuleDef } from '@keystone/kit';
import { Banknote } from 'lucide-react';
import { dayCosts, EDITABLE, setupSummary, type EditField } from './pay';
import { PAYROLL_ESIGNS, Payslip, PayrollSheet, type PayrollSigners } from './PayrollPapers';
import {
  AMOUNT_LABEL, closeCutoff, cutoffOf, EDIT_LABEL, editDraftOf, editPreview, history, ID, lastCutoff, payDocuments, payrollFigure, payrollFinding,
  payrollStat, PAYROLL_USER, refersTo, removeSetup, reopenCutoff, saveEdit, saveSetup, setupDraftOf, setupFor, SHARES, TAG, totalOf, workedOut,
  type AmountField, type EditDraft, type PayLine, type SetupDraft,
} from './rules';

function Amount({ field, d, set, placeholder = '0.00' }: { field: AmountField; d: SetupDraft; set: (d: SetupDraft) => void; placeholder?: string }) {
  return (
    <Field name={field} label={AMOUNT_LABEL[field]}>
      <TextInput align="right" placeholder={placeholder} value={d[field]} onChange={(v) => set({ ...d, [field]: v })} />
    </Field>
  );
}

/** A closed cut-off in the list of them. */
type Past = ReturnType<typeof history>[number];

/** The payroll sheet's place among the papers to show; the others are payslips, by employee. */
const SHEET = 'sheet';

function SetupForm({ draft, period, onDone }: { draft: SetupDraft; period: Period; onDone: () => void }) {
  const { state, run } = useKeystone();
  const [d, setD] = useState(draft);
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();
  const name = recordOf(state, d.emp)?.name ?? d.emp;
  const grey = workedOut(d, period);

  const save = () => {
    const r = run((s, c) => saveSetup(s, d, c));

    if (r.ok) onDone(); else setError(r);
  };

  return (
    <form aria-label={`Pay setup for ${name}`} className="flex flex-col gap-4" onSubmit={(ev) => { ev.preventDefault(); save(); }}>
      <FieldMarks refusal={error} describedBy={said}>
        <FieldRow>
          <Field name="empNo" label="Employee no."><TextInput autoFocus placeholder="APGCO-0013" value={d.empNo} onChange={(empNo) => setD({ ...d, empNo })} /></Field>
          <Amount field="daily" d={d} set={setD} />
          <Amount field="monthly" d={d} set={setD} placeholder={grey.monthly.toFixed(2)} />
        </FieldRow>
        <FieldGroup legend="Allowances (special allowance is per day worked)">
          <FieldRow min={130}>
            <Amount field="incentive" d={d} set={setD} />
            <Amount field="housing" d={d} set={setD} />
            <Amount field="special" d={d} set={setD} />
          </FieldRow>
        </FieldGroup>
        <FieldGroup legend="Deductions, each cut-off">
          <FieldRow min={100}>
            {SHARES.map((f) => <Amount key={f} field={f} d={d} set={setD} placeholder={grey.shares[f].toFixed(2)} />)}
            <Amount field="advance" d={d} set={setD} />
          </FieldRow>
          <p className="m-0 text-[13px] text-ink-2">Empty fields are worked out (shown in grey): monthly pay as the daily rate × 261 ÷ 12, shares from the 2026 tables on it. Type an amount, 0 included, to use this employee's own.</p>
        </FieldGroup>
        <FieldGroup legend="Paid by">
          <FieldRow>
            <Field label="Bank"><TextInput placeholder="Cash" value={d.bank} onChange={(bank) => setD({ ...d, bank })} /></Field>
            <Field label="Account no."><TextInput value={d.account} onChange={(account) => setD({ ...d, account })} /></Field>
          </FieldRow>
        </FieldGroup>
      </FieldMarks>
      <SheetActions>
        {error && <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-[13px] text-bad">{error.error}</p>}
        <Button onClick={onDone}>Cancel</Button>
        <Button kind="primary" type="submit">Save pay setup</Button>
      </SheetActions>
    </form>
  );
}

/** The two halves of the Edit pay form, as on the payslip. */
const EARNED: readonly EditField[] = ['basic', 'incentive', 'housing', 'specialAllowance', 'regularHoliday', 'specialHoliday', 'overtime'];
const TAKEN = EDITABLE.filter((f) => !EARNED.includes(f));

/** Changes one person's pay for one cut-off: any amount of their own, and an adjustment with its reason. */
function EditForm({ line, period, onDone }: { line: PayLine; period: Period; onDone: () => void }) {
  const { run } = useKeystone();
  const [d, setD] = useState<EditDraft>(() => editDraftOf(line));
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();
  const worked = editPreview(line, { ...editDraftOf({ ...line, edit: undefined }) });
  const now = editPreview(line, d);

  const save = () => {
    const r = run((s, c) => saveEdit(s, period, d, c));

    if (r.ok) onDone(); else setError(r);
  };

  const amounts = (fields: readonly EditField[]) => fields.map((f) => (
    <Field key={f} name={f} label={EDIT_LABEL[f]}>
      <TextInput align="right" placeholder={(worked[f] / 100).toFixed(2)} value={d[f]} onChange={(v) => setD({ ...d, [f]: v })} />
    </Field>
  ));

  return (
    <form aria-label={`Pay of ${line.name}`} className="flex flex-col gap-4" onSubmit={(ev) => { ev.preventDefault(); save(); }}>
      <FieldMarks refusal={error} describedBy={said}>
        <p className="m-0 text-[13px] text-ink-2">Empty fields are worked out from their days and pay setup (shown in grey). Type an amount, 0 included, to use it for this cut-off only.</p>
        <FieldGroup legend="Earnings"><FieldRow min={130}>{amounts(EARNED)}</FieldRow></FieldGroup>
        <FieldGroup legend="Deductions"><FieldRow min={130}>{amounts(TAKEN)}</FieldRow></FieldGroup>
        <FieldGroup legend="Adjustment">
          <FieldRow min={130}>
            <Field name="adjustment" label="Amount" hint="With a minus to take it off."><TextInput align="right" placeholder="0.00" value={d.adjustment} onChange={(adjustment) => setD({ ...d, adjustment })} /></Field>
            <Field name="reason" label="Reason"><TextInput value={d.reason} onChange={(reason) => setD({ ...d, reason })} /></Field>
          </FieldRow>
        </FieldGroup>
      </FieldMarks>
      <p className="m-0 text-[13px] text-ink-2 tabular-nums" aria-live="polite">{`Earnings ${peso(now.earnings)} · deductions ${peso(now.totalDeductions)} · net ${peso(now.net)}`}</p>
      <SheetActions>
        {error && <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-[13px] text-bad">{error.error}</p>}
        <Button onClick={onDone}>Cancel</Button>
        <Button kind="primary" type="submit">Save changes</Button>
      </SheetActions>
    </form>
  );
}

/** Why a person's days cost what they do in one cut-off, day by day. */
function Breakdown({ line }: { line: PayLine }) {
  const costs = dayCosts(line.setup, line.tally);
  const changed = EDITABLE.filter((f) => line.edit?.amounts[f] !== undefined);

  return (
    <div className="flex flex-col gap-3 text-[13px]">
      <p className="m-0 text-ink-2 tabular-nums">{`${line.pay.worked} of ${count(line.pay.scheduled, 'working day')} worked at ${peso(line.pay.daily)} a day.`}</p>
      {costs.length ? (
        <ul aria-label="Days" className="m-0 flex list-none flex-col p-0">
          {costs.map((c) => (
            <li key={`${c.date} ${c.kind}`} className="flex items-baseline justify-between gap-3 border-b border-line py-2">
              <span className="min-w-0"><span className="font-semibold tabular-nums">{shortDate(c.date)} · {c.kind}</span><span className="block text-pretty text-ink-2">{c.text}</span></span>
              <span className="shrink-0 tabular-nums">{peso(-c.amount)}</span>
            </li>
          ))}
        </ul>
      ) : <p className="m-0 text-ink-2">No late arrival, undertime or absence to explain.</p>}
      {changed.length > 0 && <p className="m-0 text-pretty text-ink-2">{`Set by HR for this cut-off: ${changed.map((f) => `${EDIT_LABEL[f]} ${peso(line.pay[f])}`).join(', ')}.`}</p>}
      {line.pay.adjustment !== 0 && <p className="m-0 text-pretty text-ink-2">{`Adjustment ${peso(line.pay.adjustment)}: ${line.edit?.reason ?? ''}`}</p>}
      <p className="m-0 font-semibold tabular-nums">{`Net pay ${peso(line.pay.net)}`}</p>
    </div>
  );
}

function Payroll() {
  const { state, ctx, run, files, notify } = useKeystone();
  const app = useModuleApp();
  const attendance = app.service(SERVICES.employeeAttendance);
  const confirm = useConfirm();
  const past = history(state);
  // A year of cut-offs, and any closed before that.
  const recent = halfMonthsTo(today(ctx), 24);
  const periods = [...recent, ...past.map((h) => h.period).filter((p) => !recent.some((x) => x.from === p.from))];
  const [from, setFrom] = useState(() => lastCutoff(ctx).from);
  const [editing, setEditing] = useState<SetupDraft | null>(null);
  const [changing, setChanging] = useState<string | null>(null);
  const [explained, setExplained] = useState<string | null>(null);
  const [slipFor, setSlipFor] = useState<string | null>(null);
  const paper = useRef<HTMLDivElement>(null);
  // Who signs the sheet and payslips, starting with Company Details' signatories, kept while Keystone is open.
  const details = companyOf(state);
  const [signers, setSigners] = useDraft<PayrollSigners>(`${ID}.signers`, () => ({ prepared: details.preparedBy, checked: details.checkedBy, approved: details.approvedBy }));
  const [eSigns, setESign] = useESigns(ID, PAYROLL_ESIGNS);

  const period = periods.find((p) => p.from === from) ?? periods[0];
  const cut = cutoffOf(state, period, attendance, ctx);
  const label = periodLabel(period);
  const employees = recordsOf(state, 'Employee');
  const lineOf = (emp: string | null) => cut.lines.find((l) => l.setup.emp === emp);
  const slip = lineOf(slipFor);
  const changed = lineOf(changing);
  const why = lineOf(explained);
  const closed = cut.lines.filter((l) => l.closed);
  const untimed = cut.lines.filter((l) => !l.closed && l.tally.notes?.some((n) => n.kind === 'No time-out'));

  const line = !cut.lines.length && !cut.closed
    ? 'No employee has a pay setup yet, so there is no payroll to run.'
    : `${label}: ${count(cut.lines.length, 'employee')}, ${peso(totalOf(cut, 'net'))} net${cut.closed ? ', closed' : ' so far'}.`;

  const setupColumns: Column<DirectoryRecord>[] = [
    { key: 'no', header: 'Employee no.', width: 124, cell: (e) => <span className="font-semibold text-gold-bright tabular-nums">{setupFor(state, e.code)?.empNo || DASH}</span> },
    { key: 'name', header: 'Employee', cell: (e) => <Tip text={`${e.name} · ${e.detail}`} says="cut"><span>{e.name} <span className="text-ink-3">· {e.detail}</span></span></Tip> },
    {
      key: 'daily', header: 'Daily rate', width: 116, stack: 'more', align: 'right', cell: (e) => {
        const x = setupFor(state, e.code);

        return x ? peso(toCentavos(x.daily)) : <span className="text-ink-3">Not set up</span>;
      },
    },
    {
      key: 'allow', header: 'Allowances', width: 212, cell: (e) => {
        const x = setupFor(state, e.code);

        if (!x) return DASH;
        const sum = setupSummary(x, period);

        return <span className="text-ink-2 tabular-nums">{peso(sum.fixedAllowances)} + {peso(sum.perDayAllowance)} a day</span>;
      },
    },
    {
      key: 'ded', header: 'Deductions', width: 116, stack: 'more', align: 'right', cell: (e) => {
        const x = setupFor(state, e.code);

        if (!x) return DASH;

        return <Tip text="SSS, PhilHealth, Pag-IBIG and salary advance, this cut-off"><span>{peso(setupSummary(x, period).deductions)}</span></Tip>;
      },
    },
    { key: 'bank', header: 'Paid by', width: 96, cell: (e) => <span className="text-ink-2">{setupFor(state, e.code) ? setupFor(state, e.code)?.bank || 'Cash' : DASH}</span> },
  ];

  const money = (key: string, header: string, value: (l: PayLine) => number, strong = false): Column<PayLine> => ({
    key, header, width: 116, align: 'right', cell: (l) => <span className={cn(strong && 'font-semibold')}>{peso(value(l))}</span>,
  });

  // What adds up to Gross is a breakdown: in a narrow window the cut-off keeps Gross, Deductions and Net pay whole and
  // leaves the breakdown to the payroll sheet below and the payslips.
  const cutColumns: Column<PayLine>[] = [
    { key: 'name', header: 'Employee', cell: (l) => <Tip text={l.name} says="cut"><span>{l.name}{l.edit && <span className="text-ink-3"> · changed</span>}{l.closed && !cut.closed && <span className="text-ink-3"> · closed</span>}</span></Tip> },
    { key: 'days', header: 'Days', width: 64, align: 'right', cell: (l) => `${l.pay.paidDays}/${l.pay.scheduled}` },
    { ...money('comp', 'Compensation', (l) => l.pay.compensation), detail: true },
    { ...money('allow', 'Allowances', (l) => l.pay.allowances), detail: true },
    { ...money('short', 'Late, half day', (l) => -l.pay.shortfall), detail: true },
    { ...money('ot', 'Overtime', (l) => l.pay.overtime), detail: true },
    money('gross', 'Gross', (l) => l.pay.gross),
    money('ded', 'Deductions', (l) => -l.pay.deductions),
    money('net', 'Net pay', (l) => l.pay.net, true),
  ];

  const total = (key: 'gross' | 'deductions' | 'net', header: string): Column<Past> => ({ key, header, width: 128, align: 'right', cell: (h) => peso(h[key]) });

  const pastColumns: Column<Past>[] = [
    { key: 'period', header: 'Cut-off', cell: (h) => <span className="tabular-nums">{periodLabel(h.period)}{h.partial && <span className="text-ink-3"> · partly closed</span>}</span> },
    { key: 'closed', header: 'Closed', width: 124, stack: 'more', cell: (h) => <span className="text-ink-2 tabular-nums">{shortDate(h.closed.slice(0, 10))}</span> },
    { key: 'employees', header: 'Employees', width: 96, stack: 'more', align: 'right', cell: (h) => h.employees },
    { ...total('gross', 'Gross'), detail: true }, { ...total('deductions', 'Deductions'), detail: true }, total('net', 'Net pay'),
  ];

  // Opening an employee in the cut-off shows their payslip: it is brought into view, under the figures it came from.
  const papers = useRef<HTMLElement>(null);
  const openSlip = (emp: string) => { setSlipFor(emp); requestAnimationFrame(() => papers.current?.scrollIntoView?.({ block: 'start' })); };

  const file = slip ? `Payslip ${slip.name} ${label}.pdf` : `Payroll ${label}.pdf`;

  // Set once for each employee, so it comes after the cut-off that is worked on every half month, but first while
  // there is nobody on it.
  const setups = (
      <Panel className={cn(cut.lines.length ? 'mt-4' : 'mb-4')}>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <SectionLabel>Pay setup</SectionLabel>
          <span className="text-[13px] text-ink-2">Set by HR for each employee, and read only by the CEO and whoever has Payroll. Open one to change it.</span>
        </div>
        <Register
          label="Pay setup"
          columns={setupColumns}
          rows={employees}
          rowKey={(e) => e.code}
          onOpen={(e) => setEditing(setupDraftOf(state, e.code))}
          actions={(e) => [
            { label: 'Edit pay…', onSelect: () => setEditing(setupDraftOf(state, e.code)) },
            {
              label: 'Take off payroll…', danger: true, disabled: !setupFor(state, e.code),
              onSelect: () => confirm({ title: `Take ${e.name} off the payroll?`, body: 'Their pay setup is removed. Closed cut-offs keep what they were paid.', confirm: 'Take off payroll', danger: true, onConfirm: () => run((s, c) => removeSetup(s, e.code, c)) }),
            },
          ]}
          bulk={(picked, clear): RowAction[] => {
            const on = picked.filter((e) => setupFor(state, e.code));

            return [{
              label: `Take off payroll (${on.length})…`, danger: true, disabled: !on.length,
              onSelect: () => confirm({
                title: `Take ${count(on.length, 'employee')} off the payroll?`, body: `${on.map((e) => e.name).join(', ')}: their pay setup is removed. Closed cut-offs keep what they were paid.`, confirm: 'Take off payroll', danger: true,
                onConfirm: () => { if (run((s, c) => changeEach(s, on.map((e) => e.code), (x, code) => removeSetup(x, code, c), (r) => `${count(r.length, 'employee')} taken off the payroll.`)).ok) clear(); },
              }),
            }];
          }}
          empty={<EmptyState text="No employees in the Directory yet." action={app.has('directory') ? <Button size="sm" kind="primary" onClick={() => app.go('directory')}>Open the Directory</Button> : undefined} />}
        />
      </Panel>
  );

  return (
    <>
      <ScreenHeader eyebrow="People" title="Payroll" line={line} />
      {!cut.lines.length && setups}

      <Panel className="mb-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <SectionLabel>Cut-off</SectionLabel>
            <StatusPill status={cut.closed ? 'Closed' : 'Open'} tone={cut.closed ? 'good' : 'warn'} />
            {!cut.closed && closed.length > 0 && <span className="text-[13px] text-ink-2">{`${closed.length} of ${cut.lines.length} closed`}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-48"><SelectInput label="Cut-off" value={period.from} onChange={(f) => { setFrom(f); setSlipFor(null); }} options={periods.map((p) => ({ value: p.from, label: periodLabel(p) }))} /></div>
            {cut.closed
              ? <Button onClick={() => confirm({ title: `Reopen ${label}?`, body: 'Its pay follows Timekeeping and the pay setups again until it is closed.', confirm: 'Reopen cut-off', onConfirm: () => run((s, c) => reopenCutoff(s, period, c)) })}>Reopen cut-off</Button>
              : <Button kind="primary" onClick={() => run((s, c) => closeCutoff(s, period, attendance, c))}>Close cut-off</Button>}
          </div>
        </div>
        <p className="m-0 mb-3 text-[13px] text-ink-2">
          {cut.closed
            ? `Closed ${cut.closed}. Its figures are frozen: later corrections and rate changes do not reprice it.`
            : cut.assumed
              ? 'Timekeeping is not installed, so every weekday of the cut-off is paid in full.'
              : 'Open: days come from Timekeeping and follow its corrections until the cut-off is closed.'}
        </p>
        {untimed.length > 0 && <p className="m-0 mb-3 text-[13px] text-pretty text-bad">{`Not paid for a day with no time out: ${untimed.map((l) => l.name).join(', ')}. Add it in Timekeeping before closing.`}</p>}
        <Register
          label="Cut-off"
          caption={label}
          columns={cutColumns}
          rows={cut.lines}
          rowKey={(l) => l.setup.emp}
          onOpen={(l) => openSlip(l.setup.emp)}
          current={slip?.setup.emp}
          rowLabel={(l) => l.name}
          actions={(l) => [
            { label: 'Show payslip', onSelect: () => openSlip(l.setup.emp) },
            { label: 'Breakdown…', onSelect: () => setExplained(l.setup.emp) },
            { label: 'Edit pay for this cut-off…', disabled: !!l.closed, onSelect: () => setChanging(l.setup.emp) },
          ]}
          selectFirst
          bulk={(picked, clear): RowAction[] => {
            const open = picked.filter((l) => !l.closed).map((l) => l.setup.emp);
            const shut = picked.filter((l) => l.closed).map((l) => l.setup.emp);

            return [
              { label: `Close (${open.length})`, disabled: !open.length, onSelect: () => { if (run((s, c) => closeCutoff(s, period, attendance, c, open)).ok) clear(); } },
              { label: `Reopen (${shut.length})`, disabled: !shut.length, onSelect: () => { if (run((s, c) => reopenCutoff(s, period, c, shut)).ok) clear(); } },
            ];
          }}
          empty={<EmptyState text={cut.closed ? 'No one was paid in this cut-off.' : 'No one has a pay setup yet.'} action={!cut.closed && employees[0] ? <Button size="sm" onClick={() => setEditing(setupDraftOf(state, employees[0].code))}>Set up pay</Button> : undefined} />}
        />
        {cut.lines.length > 0 && (
          <p className="m-0 mt-3 border-t border-line pt-3 text-[13px] text-ink-2 tabular-nums">
            {`Gross ${peso(totalOf(cut, 'gross'))} · deductions ${peso(totalOf(cut, 'deductions'))} · net ${peso(totalOf(cut, 'net'))}. Open an employee for their payslip.`}
          </p>
        )}
      </Panel>

      {/* The payroll sheet and payslips once someone is on the cut-off: with no one, there is nothing to print yet. */}
      {cut.lines.length > 0 ? (
        <section ref={papers} aria-label="Payroll documents" className="scroll-mt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="w-[min(100%,320px)]">
              <SelectInput
                label="Show"
                value={slip?.setup.emp ?? SHEET}
                onChange={(id) => setSlipFor(id === SHEET ? null : id)}
                options={[{ value: SHEET, label: 'Payroll sheet' }, ...cut.lines.map((l) => ({ value: l.setup.emp, label: `Payslip: ${l.name}` }))]}
              />
            </div>
            <div className="flex gap-2">
              <Button onClick={() => paper.current && printElement(paper.current)}>Print</Button>
              <Button onClick={() => paper.current && savePdf(paper.current, file, files).then((n) => n && notify(`Saved ${n}.`), (e) => notify(String(e), 'error'))}>Export PDF</Button>
            </div>
          </div>
          {/* Who signs, as every signed paper picks them (docs/adr/0063): the payslip has Prepared by and the employee. */}
          <Panel>
            <div className="flex flex-col gap-4">
              <FieldRow>
                <SignatoryPicker label="Prepared by" value={signers.prepared} onChange={(prepared) => setSigners({ ...signers, prepared })} />
                {!slip && <SignatoryPicker label="Checked by" value={signers.checked} onChange={(checked) => setSigners({ ...signers, checked })} />}
                {!slip && <SignatoryPicker label="Approved by" value={signers.approved} onChange={(approved) => setSigners({ ...signers, approved })} />}
              </FieldRow>
              <ESignChecks
                lines={slip
                  ? [['prepared', 'Prepared by', signers.prepared], ['employee', 'Employee signature', slip.name]]
                  : [['prepared', 'Prepared by', signers.prepared], ['checked', 'Checked by', signers.checked], ['approved', 'Approved by', signers.approved]]}
                eSigns={eSigns}
                onChange={setESign}
              />
            </div>
          </Panel>
          <div className="mt-3 overflow-hidden rounded-card">
            {slip
              ? <Payslip ref={paper} line={slip} cutoff={cut} company={details} signers={signers} eSigns={eSigns} />
              : <PayrollSheet ref={paper} cutoff={cut} company={details} signers={signers} eSigns={eSigns} />}
          </div>
        </section>
      ) : (
        <Panel>
          <div className="mb-3"><SectionLabel>Payroll documents</SectionLabel></div>
          <EmptyState text="The payroll sheet and payslips show here, to print or save as a PDF, once someone has pay set up." />
        </Panel>
      )}
      {cut.lines.length > 0 && setups}

      {past.length > 0 && (
        <Panel className="mt-4">
          <SectionLabel className="mb-3">All cut-offs</SectionLabel>
          <Register
            label="All cut-offs"
            columns={pastColumns}
            rows={past}
            rowKey={(h) => h.period.from}
            rowLabel={(h) => periodLabel(h.period)}
            onOpen={(h) => { setFrom(h.period.from); setSlipFor(null); window.scrollTo?.({ top: 0 }); }}
            current={period.from}
            paged
            empty={<EmptyState text="No cut-off closed yet." />}
          />
        </Panel>
      )}

      <Sheet open={!!changed} onOpenChange={(o) => !o && setChanging(null)} title={changed ? `Pay of ${changed.name}` : 'Pay'} description={`${label} only. Their pay setup stays as it is.`}>
        {changed && <EditForm key={changed.setup.emp} line={changed} period={period} onDone={() => setChanging(null)} />}
      </Sheet>

      <Sheet open={!!why} onOpenChange={(o) => !o && setExplained(null)} title={why ? `Breakdown: ${why.name}` : 'Breakdown'} description={label}>
        {why && <Breakdown line={why} />}
      </Sheet>

      <Sheet
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing ? `Pay setup: ${recordOf(state, editing.emp)?.name ?? editing.emp}` : 'Pay setup'}
        description={`${editing ? [recordOf(state, editing.emp)?.detail, recordOf(state, editing.emp)?.dept].filter(Boolean).join(' · ') + '. ' : ''}The Activity log says it changed, never the amounts.`}
      >
        {editing && <SetupForm key={editing.emp} draft={editing} period={period} onDone={() => setEditing(null)} />}
      </Sheet>
    </>
  );
}

export const payrollModule: ModuleDef = {
  id: ID,
  title: 'Payroll',
  blurb: 'Each employee\'s own pay, the cut-off sheet and payslips, priced from Timekeeping.',
  order: 8,
  reads: ['dtr', 'dir'],
  section: 'people',
  icon: Banknote,
  onHome: true,
  stat: payrollStat,
  figure: payrollFigure,
  finding: payrollFinding,
  documents: payDocuments,
  grant: PAYROLL_USER,
  refersTo,
  logTags: { [TAG]: 'Payroll' },
  Screen: Payroll,
};
