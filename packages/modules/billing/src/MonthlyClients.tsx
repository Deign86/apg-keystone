import { Button, EmptyState, Field, Panel, Register, SectionLabel, Sheet, SheetActions, StatusPill, TextInput, useConfirm, type Column, type Refusal } from '@keystone/ui';
import { useKeystone } from '@keystone/kit';
import { count, nameOf, peso, shortDate } from '@keystone/core';
import { useState } from 'react';
import { monthlyClients, type MonthlyClient } from './monthly';
import { nextMonthDraft, READY, readyStatements, setContractEnd, skipMonth, startMonthly, statementOf, statementTotals, stopMonthly, type StatementDraft } from './rules';

// Clients billed every month (docs/adr/0098): the statements filled in and waiting to be sent, the clients they are
// for, and the dialog that asks when a contract ends.

/** The statements filled in for this month, over the register: each opens in the form, to be checked and sent. */
export function ReadyStatements({ onOpen }: { onOpen: (draft: StatementDraft) => void }) {
  const { state, ctx } = useKeystone();
  const ready = readyStatements(state, ctx);

  if (!ready.length) return null;

  return (
    <Panel className="mb-4" aria-labelledby="ready-statements">
      <div className="mb-3 flex items-baseline justify-between">
        <SectionLabel id="ready-statements">Ready to send</SectionLabel>
        <span className="text-xs text-ink-2">{count(ready.length, 'monthly statement')}</span>
      </div>
      <ul aria-label="Ready to send" className="m-0 list-none p-0">
        {ready.map((r) => (
          <li key={r.client.plan.id} aria-label={`${r.name}, ${shortDate(r.draft.date)}`} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line py-2.5 first:border-t-0">
            <StatusPill status={READY} tone="warn" />
            <div className="min-w-0 flex-1">
              <p className="m-0 font-semibold break-words">{r.name}</p>
              <p className="m-0 text-xs text-ink-2 tabular-nums">Dated {shortDate(r.draft.date)} · {peso(r.due)} · due {shortDate(r.draft.due)}</p>
            </div>
            <Button size="sm" onClick={() => onOpen(r.draft)}>Open</Button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** What the contract-end dialog is asked for: a statement to bill every month from, or a client billed so already. */
export type ContractFor = { name: string; until: string } & ({ from: string } | { client: string });

/** Asks when the contract ends, then starts billing every month or changes the end. Blank: until it is stopped. */
export function ContractSheet({ asked, onClose }: { asked: ContractFor; onClose: () => void }) {
  const { run } = useKeystone();
  const [until, setUntil] = useState(asked.until);
  const [error, setError] = useState<Refusal | null>(null);
  const starting = 'from' in asked;

  const save = () => {
    const r = 'from' in asked ? run((s, c) => startMonthly(s, asked.from, until, c)) : run((s, c) => setContractEnd(s, asked.client, until, c));

    if (r.ok) onClose();
    else setError(r);
  };

  return (
    <Sheet
      open
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={starting ? `Bill ${asked.name} every month` : `${asked.name}’s contract`}
      description={starting ? 'Each month’s statement is filled in from the last one, dated the 27th and due the 1st. You check it and send it.' : 'No statement due after the contract ends is filled in.'}
    >
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Contract ends" optional error={error?.error} hint="Leave it blank to go on until you stop it.">
          <TextInput type="date" value={until} onChange={(v) => { setUntil(v); setError(null); }} />
        </Field>
        <SheetActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button kind="primary" type="submit">{starting ? 'Bill every month' : 'Save'}</Button>
        </SheetActions>
      </form>
    </Sheet>
  );
}

/** The clients billed every month: their last statement, their next, and when their contract ends. */
export function MonthlyClients({ onOpen, onContract }: { onOpen: (draft: StatementDraft) => void; onContract: (asked: ContractFor) => void }) {
  const { state, ctx, run } = useKeystone();
  const confirm = useConfirm();
  const clients = monthlyClients(state);
  const ready = new Set(readyStatements(state, ctx).map((r) => r.client.plan.id));
  const name = (c: MonthlyClient) => nameOf(state, c.last.client);
  const contract = (c: MonthlyClient) => onContract({ name: name(c), until: c.plan.until ?? '', client: c.plan.id });
  const open = (c: MonthlyClient) => (c.ended ? contract(c) : onOpen(nextMonthDraft(state, c, ctx)));

  const status = (c: MonthlyClient) => {
    if (c.ended) return <StatusPill status="Ended" tone="neutral" />;

    return ready.has(c.plan.id) ? <StatusPill status={READY} tone="warn" /> : <StatusPill status="Up to date" tone="good" />;
  };

  const columns: Column<MonthlyClient>[] = [
    { key: 'client', header: 'Client', cell: name },
    { key: 'last', header: 'Last billed', width: 136, detail: true, cell: (c) => <span className="text-ink-2 tabular-nums">{shortDate(c.last.date)}</span> },
    { key: 'next', header: 'Next statement', width: 136, cell: (c) => <span className="text-ink-2 tabular-nums">{c.ended ? 'None' : shortDate(c.date)}</span> },
    { key: 'until', header: 'Contract ends', width: 136, cell: (c) => <span className="text-ink-2 tabular-nums">{c.plan.until ? shortDate(c.plan.until) : 'Not set'}</span> },
    { key: 'amount', header: 'Each month', width: 132, align: 'right', cell: (c) => <span className="text-sm font-semibold">{peso(statementTotals(statementOf(nextMonthDraft(state, c, ctx))).due)}</span> },
    { key: 'status', header: 'Status', width: 140, cell: status },
  ];

  return (
    <Panel>
      <Register
        label="Clients billed every month"
        columns={columns}
        rows={clients}
        rowKey={(c) => c.plan.id}
        onOpen={open}
        paged
        actions={(c) => [
          { label: `Fill in ${shortDate(c.date)}`, disabled: c.ended, onSelect: () => onOpen(nextMonthDraft(state, c, ctx)) },
          { label: 'Change contract end…', onSelect: () => contract(c) },
          { label: `Skip ${shortDate(c.date)}`, disabled: c.ended, onSelect: () => confirm({ title: `Skip ${shortDate(c.date)} for ${name(c)}?`, body: `No statement is filled in for ${shortDate(c.date)}. The next one is a month later.`, confirm: 'Skip the month', onConfirm: () => run((s, x) => skipMonth(s, c.plan.id, c.month, x)) }) },
          { label: 'Stop monthly billing…', danger: true, onSelect: () => confirm({ title: `Stop billing ${name(c)} every month?`, body: 'Their statements stay in the register. To start again, choose Bill every month on one of them.', confirm: 'Stop monthly billing', danger: true, undoable: true, onConfirm: () => run((s, x) => stopMonthly(s, c.plan.id, x)) }) },
        ]}
        empty={<EmptyState text="No client is billed every month yet. Tick Bill every month on a statement, or choose it from a statement’s ⋯ menu." />}
      />
    </Panel>
  );
}
