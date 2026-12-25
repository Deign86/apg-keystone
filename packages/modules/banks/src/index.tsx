import { Button, EmptyState, Field, FieldMarks, FieldRow, Panel, Register, ScreenHeader, Sheet, SheetActions, TextInput, Tip, useConfirm, type Column, type Refusal, type RowAction } from '@keystone/ui';
import { useId, useState } from 'react';
import { changeEach, count, DASH, SERVICES, type BankAccount } from '@keystone/core';
import { useKeystone, type ModuleDef } from '@keystone/kit';
import { Landmark } from 'lucide-react';
import {
  accountDraftOf, accountLabel, accountsOf, bankAccounts, banksLine, newAccountDraft, nextAccountId, removeAccount, saveAccount, TAG,
  type AccountDraft, ID,
} from './rules';

function AccountForm({ draft, onDone }: { draft: AccountDraft; onDone: () => void }) {
  const { state, run } = useKeystone();
  const [d, setD] = useState(draft);
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();

  const save = () => {
    const r = run((s, c) => saveAccount(s, d, c));

    if (r.ok) onDone(); else setError(r);
  };

  return (
    <form className="flex flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <FieldMarks refusal={error} describedBy={said}>
        <FieldRow>
          <Field name="bank" label="Bank"><TextInput autoFocus value={d.bank} onChange={(bank) => setD({ ...d, bank })} /></Field>
          <Field name="branch" label="Branch"><TextInput placeholder="Optional" value={d.branch} onChange={(branch) => setD({ ...d, branch })} /></Field>
        </FieldRow>
        <Field name="name" label="Account name" hint="As the bank holds it. Statements print it for the client."><TextInput capitalize value={d.name} onChange={(name) => setD({ ...d, name })} /></Field>
        <Field name="number" label="Account number"><TextInput value={d.number} onChange={(number) => setD({ ...d, number })} /></Field>
      </FieldMarks>
      <SheetActions>
        {error
          ? <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-xs text-pretty text-bad">{error.error}</p>
          : <span className="mr-auto text-xs text-ink-2">{d.editing ? `Keeps ${d.editing}.` : `Gets ${nextAccountId(state)}.`}</span>}
        <Button onClick={onDone}>Cancel</Button>
        <Button kind="primary" type="submit">{d.editing ? 'Save changes' : 'Add account'}</Button>
      </SheetActions>
    </form>
  );
}

/** The company's bank accounts: a register, and a dialog to add or edit one. */
function Banks() {
  const { state, run } = useKeystone();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<AccountDraft | null>(null);
  const accounts = accountsOf(state);
  const add = () => setEditing(newAccountDraft());

  const columns: Column<BankAccount>[] = [
    { key: 'id', header: 'No.', width: 64, cell: (a) => <span className="font-semibold text-gold-bright tabular-nums">{a.id}</span> },
    { key: 'bank', header: 'Bank', width: 120, stack: 'lead', cell: (a) => <Tip text={a.bank} says="cut"><span>{a.bank}</span></Tip> },
    { key: 'branch', header: 'Branch', width: 120, detail: true, stack: 'more', cell: (a) => (a.branch ? <Tip text={a.branch} says="cut"><span className="text-ink-2">{a.branch}</span></Tip> : <span className="text-ink-3">{DASH}</span>) },
    { key: 'name', header: 'Account name', cell: (a) => <Tip text={a.name} says="cut"><span>{a.name}</span></Tip> },
    { key: 'number', header: 'Account number', width: 144, stack: 'figure', cell: (a) => <span className="tabular-nums">{a.number}</span> },
  ];

  return (
    <>
      <ScreenHeader
        title="Bank Accounts"
        line={banksLine(accounts)}
        actions={<Button kind={accounts.length ? 'primary' : 'secondary'} onClick={add}>Add account</Button>}
      />
      <Panel className="px-2.5 sm:px-3">
        <Register
          label="Bank accounts"
          columns={columns}
          rows={accounts}
          rowKey={(a) => a.id}
          onOpen={(a) => setEditing(accountDraftOf(a))}
          actions={(a) => [
            { label: 'Edit…', onSelect: () => setEditing(accountDraftOf(a)) },
            {
              label: 'Remove…', danger: true,
              onSelect: () => confirm({
                title: `Remove ${a.id}?`,
                body: `${accountLabel(a)}, in the name of ${a.name}, is removed from Bank Accounts. Statements already issued keep the payment instructions written on them.`,
                confirm: 'Remove account',
                danger: true,
                undoable: true,
                onConfirm: () => run((s, c) => removeAccount(s, a.id, c)),
              }),
            },
          ]}
          selectFirst
          bulk={(picked, clear): RowAction[] => [{
            label: `Remove (${picked.length})…`, danger: true,
            onSelect: () => confirm({
              title: `Remove ${count(picked.length, 'account')}?`,
              body: `${picked.map(accountLabel).join(', ')} ${picked.length === 1 ? 'is' : 'are'} removed from Bank Accounts. Statements already issued keep the payment instructions written on them.`,
              confirm: 'Remove accounts', danger: true, undoable: true,
              onConfirm: () => { if (run((s, c) => changeEach(s, picked.map((a) => a.id), (x, id) => removeAccount(x, id, c), (r) => `${count(r.length, 'account')} removed.`)).ok) clear(); },
            }),
          }]}
          empty={<EmptyState text="No bank accounts yet." action={<Button size="sm" kind="primary" onClick={add}>Add one</Button>} />}
        />
      </Panel>
      <Sheet
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing?.editing ? `Edit ${editing.editing}` : 'Add account'}
        description="Where the company pays checks from and asks clients to pay into."
      >
        {editing && <AccountForm key={editing.editing ?? 'new'} draft={editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </>
  );
}

export const banksModule: ModuleDef = {
  id: ID,
  title: 'Bank Accounts',
  blurb: 'Where checks are paid from and clients pay into.',
  order: 92,
  settings: 'company',
  icon: Landmark,
  logTags: { [TAG]: 'Bank Accounts' },
  provides: { [SERVICES.bankAccounts]: bankAccounts },
  Screen: Banks,
};
