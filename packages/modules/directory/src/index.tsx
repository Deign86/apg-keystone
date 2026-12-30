import { Button, Checkbox, EmptyState, Field, FieldMarks, FieldRow, FilterBar, FilterChips, Panel, Register, ScreenHeader, SectionLabel, SelectInput, Sheet, SheetActions, StatusPill, Tag, TextArea, TextInput, Tip, useConfirm, type Column, type Refusal, type RowAction } from '@keystone/ui';
import { useId, useMemo, useState } from 'react';
import {
  changeEach, DASH, count, DIRECTORY_TAG, directoryDraftOf, newDirectoryDraft, nextCode, recordsOf, removeDirectoryRecord, RECORD_TYPES, saveDirectoryRecord, shortDate, usedByCode,
  type DirectoryDraft, type DirectoryRecord, type RecordType,
} from '@keystone/core';
import { useDraft, useKeystone, type ModuleDef } from '@keystone/kit';
import { BookUser } from 'lucide-react';
import { ClientRecord, useBilling } from './Client';
import { clientStanding, contractsOf, directoryFinding, directoryWaiting, filesOf, ID, papersOf } from './rules';

/** The client whose record is open over the register, by code, or ''. */
const OPEN = `${ID}.open`;

/** The types in the order they are shown: the Directory is first the clients'. */
const SHOWN: RecordType[] = ['Client', 'Vendor', 'Employee'];

function RecordForm({ draft, onDone }: { draft: DirectoryDraft; onDone: (saved?: string) => void }) {
  const { state, run, registry } = useKeystone();
  const [d, setD] = useState(draft);
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();

  const save = () => {
    // The screens a new record of this type can be picked on, as the installed modules say.
    const selectableIn = registry.modules.flatMap((m) => m.selects?.[d.type] ?? []);
    const r = run((s, c) => saveDirectoryRecord(s, d, c, selectableIn));

    if (r.ok) onDone(r.record.code); else setError(r);
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <FieldMarks refusal={error} describedBy={said}>
        <FieldRow>
          <Field label="Type">
            <SelectInput
              value={d.type}
              onChange={(t) => {
                const type = RECORD_TYPES.find((r) => r === t);

                if (type) setD({ ...d, type, vat: type === 'Client' });
              }}
              options={RECORD_TYPES.map((t) => ({ value: t, label: t }))}
            />
          </Field>
          <Field label="TIN"><TextInput placeholder="000-000-000-000" value={d.tin} onChange={(tin) => setD({ ...d, tin })} /></Field>
        </FieldRow>
        <Field name="name" label="Name"><TextInput capitalize autoFocus value={d.name} onChange={(name) => setD({ ...d, name })} /></Field>
        <FieldRow>
          <Field label={d.type === 'Employee' ? 'Position' : 'Address'}><TextInput value={d.detail} onChange={(detail) => setD({ ...d, detail })} /></Field>
          {d.type === 'Employee' && <Field label="Department"><TextInput value={d.dept} onChange={(dept) => setD({ ...d, dept })} /></Field>}
        </FieldRow>
        <FieldRow>
          <Field label="Email"><TextInput type="email" value={d.email} onChange={(email) => setD({ ...d, email })} /></Field>
          <Field label="Phone"><TextInput type="tel" value={d.phone} onChange={(phone) => setD({ ...d, phone })} /></Field>
        </FieldRow>
        {d.type === 'Client' && (
          <Field label="Attention" hint="Who billing statements are addressed to."><TextInput capitalize placeholder="Contact person" value={d.attention} onChange={(attention) => setD({ ...d, attention })} /></Field>
        )}
        {d.type === 'Client' && <Field label="Notes" optional><TextArea rows={2} value={d.note} onChange={(note) => setD({ ...d, note })} /></Field>}
        {d.type === 'Client' && (
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Checkbox checked={d.vat} onChange={(vat) => setD({ ...d, vat })}>VAT-registered (statements add 12% VAT)</Checkbox>
            <Checkbox checked={d.ewt} onChange={(ewt) => setD({ ...d, ewt })}>Withholds EWT</Checkbox>
          </div>
        )}
      </FieldMarks>
      <SheetActions>
        {error
          ? <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-xs text-pretty text-bad">{error.error}</p>
          : <span className="mr-auto text-xs text-ink-2">{d.editing ? `Keeps code ${d.editing}.` : `Gets code ${nextCode(state, d.type)}.`}</span>}
        <Button onClick={() => onDone()}>Cancel</Button>
        <Button kind="primary" type="submit">{d.editing ? 'Save changes' : 'Add record'}</Button>
      </SheetActions>
    </form>
  );
}

const Until = ({ day }: { day?: string }) => <span className="text-ink-2 tabular-nums">{day ? shortDate(day) : DASH}</span>;

/** Clients billed under a name the Directory does not have: each is added from what they were billed with. */
function NotInDirectory({ onAdd }: { onAdd: (draft: DirectoryDraft) => void }) {
  const { state } = useKeystone();
  const billing = useBilling();
  const known = new Set(recordsOf(state, 'Client').map((d) => d.name.trim().toLowerCase()));
  const missing = billing?.clients(state).filter((c) => !known.has(c.name.toLowerCase())) ?? [];

  if (!missing.length) return null;

  return (
    <Panel className="mb-4" aria-labelledby="not-in-directory">
      <SectionLabel id="not-in-directory">Billed, not in the Directory yet</SectionLabel>
      <ul aria-label="Billed, not in the Directory yet" className="m-0 mt-2 list-none p-0">
        {missing.map(({ address, ...c }) => (
          <li key={c.name} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-2 first:border-t-0">
            <span className="min-w-0 text-[13px] font-semibold break-words">{c.name}</span>
            <Button size="sm" aria-label={`Add ${c.name}`} onClick={() => onAdd({ ...newDirectoryDraft('Client'), ...c, detail: address })}>Add</Button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Directory() {
  const { state, ctx, run, registry, stored } = useKeystone();
  const confirm = useConfirm();
  const [filter, setFilter] = useState<RecordType | 'All'>('Client');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<DirectoryDraft | null>(null);
  const [open, setOpen] = useDraft(OPEN, () => '');
  const client = state.dir.find((d) => d.code === open && d.type === 'Client');
  // The record just saved: marked, with the page it is on shown.
  const [last, setLast] = useState<string>();

  const q = query.trim().toLowerCase();

  const rows = state.dir.filter((d) => (filter === 'All' || d.type === filter)
    && (!q || [d.code, d.name, d.tin, d.detail, d.dept, d.email, d.phone, d.attention, ...contractsOf(d).map((c) => c.what)].some((x) => x?.toLowerCase().includes(q))));

  // What the installed modules say their records refer to: a record one of them names is kept.
  const references = useMemo(() => registry.modules.flatMap((m) => m.refersTo ?? []), [registry]);
  // Each module reads everything it has saved to answer, so they are asked once for a state and the rows look here.
  const used = useMemo(() => usedByCode(state, references), [state, references]);
  const usedBy = (code: string) => used.get(code) ?? [];
  // Someone whose role leaves records on the server (docs/adr/0092) cannot be told what names one, so they remove none.
  const removes = !ctx.who?.withheld?.length;

  // What removing records does: those nothing names go quietly; for one a document names, say which and what it keeps.
  const removing = (picked: DirectoryRecord[]) => {
    const names = picked.map((d) => d.name).join(', ');
    const inUse = picked.filter((d) => usedBy(d.code).length);
    const files = picked.flatMap(filesOf).length;
    const kept = files ? ` ${count(files, 'file')} kept for ${picked.length === 1 ? 'it' : 'them'} ${files === 1 ? 'is' : 'are'} deleted too.` : '';
    const tags = [...new Set(inUse.flatMap((d) => usedBy(d.code)))].join(', ');

    return inUse.length
      ? `${names} ${picked.length === 1 ? 'is' : 'are'} removed from the directory. ${inUse.length === picked.length && picked.length === 1 ? 'It is' : `${inUse.map((d) => d.code).join(', ')} ${inUse.length === 1 ? 'is' : 'are'}`} named on ${tags} records: they keep what was saved on them, and show the code where they name ${inUse.length === 1 ? 'it' : 'them'} only by code.${kept}`
      : `${names} ${picked.length === 1 ? 'is' : 'are'} removed from the directory. Nothing refers to ${picked.length === 1 ? 'it' : 'them'} yet, so no document changes.${kept}`;
  };

  /** Deletes the files of records just removed. The records are gone either way; a file that could not be is only space. */
  const forget = (gone: DirectoryRecord[]) => {
    for (const f of gone.flatMap(filesOf)) stored?.remove(f.path).catch((e: Error) => console.warn(`${f.path} was not removed.`, e));
  };

  const show = (d: DirectoryRecord) => (d.type === 'Client' ? setOpen(d.code) : setEditing(directoryDraftOf(d)));

  const connector = (id: string) => registry.connectors.find((c) => c.id === id);
  const sourceName = (id: string) => connector(id)?.name ?? id;

  /** With only clients shown, what matters of them: who to talk to, and where their contract stands. */
  const clientColumns: Column<DirectoryRecord>[] = [
    { key: 'attention', header: 'Contact', width: 168, detail: true, cell: (d) => <span className="text-ink-2">{d.attention || d.phone || DASH}</span> },
    { key: 'papers', header: 'Files', width: 68, stack: 'more', cell: (d) => <span className="text-ink-2 tabular-nums">{contractsOf(d).filter((c) => c.file).length + papersOf(d).length || DASH}</span> },
    { key: 'until', header: 'Contract ends', width: 128, stack: 'figure', cell: (d) => <Until day={clientStanding(d, ctx).until} /> },
    {
      key: 'status', header: 'Status', width: 132, cell: (d) => {
        const { status, tone } = clientStanding(d, ctx);

        return <StatusPill status={status} tone={tone} />;
      },
    },
  ];

  const everyColumn: Column<DirectoryRecord>[] = [
    { key: 'code', header: 'Code', width: 68, cell: (d) => <span className="font-semibold text-gold-bright tabular-nums">{d.code}</span> },
    { key: 'type', header: 'Type', width: 88, stack: 'lead', cell: (d) => <span className="text-ink-2">{d.type}</span> },
    { key: 'name', header: 'Name', cell: (d) => <Tip text={d.name} says="cut"><span>{d.name}</span></Tip> },
    { key: 'tin', header: 'TIN', width: 138, detail: true, cell: (d) => <span className="text-ink-2 tabular-nums">{d.tin || DASH}</span> },
    {
      key: 'detail', header: 'Details', stack: 'more', cell: (d) => (
        <span className="text-ink-2">
          {[d.detail, d.dept, d.type === 'Client' ? `${d.vat ? 'VAT' : 'non-VAT'}${d.ewt ? ', EWT' : ''}` : null].filter(Boolean).join(' · ') || DASH}
        </span>
      ),
    },
    {
      key: 'used', header: 'Used by', width: 116, stack: 'figure', cell: (d) => {
        const tags = usedBy(d.code);
        const linked = Object.keys(d.links ?? {});

        return tags.length || linked.length ? (
          <Tip text={linked.length ? `Linked to ${linked.map(sourceName).join(', ')}` : undefined}>
            <span className="flex flex-wrap gap-1">
              {tags.map((u) => <Tag key={u}>{u}</Tag>)}
              {linked.map((l) => <Tag key={l}>{connector(l)?.tag ?? l.slice(0, 3).toUpperCase()}</Tag>)}
            </span>
          </Tip>
        ) : <span className="text-ink-3">{DASH}</span>;
      },
    },
  ];

  const columns = filter === 'Client' ? [...everyColumn.filter((c) => c.key === 'code' || c.key === 'name'), ...clientColumns] : everyColumn;

  return (
    <>
      <ScreenHeader
        eyebrow="Master data"
        title="Directory"
        line={`${count(recordsOf(state, 'Client').length, 'client')}, ${count(recordsOf(state, 'Vendor').length, 'vendor')} and ${count(recordsOf(state, 'Employee').length, 'employee')}.`}
        actions={<Button kind={rows.length || query ? 'primary' : 'secondary'} onClick={() => setEditing(newDirectoryDraft(filter === 'All' ? 'Client' : filter))}>Add record</Button>}
      />
      <FilterBar
        chips={(
          <FilterChips
            label="Show"
            value={filter}
            onChange={setFilter}
            options={[...SHOWN.map((t) => ({ value: t, label: `${t}s`, count: recordsOf(state, t).length })), { value: 'All', label: 'All', count: state.dir.length }]}
          />
        )}
      >
        <div className="md:w-72">
          <Field label="Search" className="sr-only-label">
            <TextInput search placeholder="Name, code, TIN or address" value={query} onChange={setQuery} />
          </Field>
        </div>
      </FilterBar>
      {filter === 'Client' && !q && <NotInDirectory onAdd={setEditing} />}
      <Panel>
        <Register
          // A change of filter starts again from the first page.
          key={`${filter}|${q}`}
          label="Directory"
          paged
          current={last}
          columns={columns}
          rows={rows}
          rowKey={(d) => d.code}
          onOpen={show}
          actions={(d) => [
            ...(d.type === 'Client' ? [{ label: 'Open', onSelect: () => show(d) }] : []),
            { label: 'Edit…', onSelect: () => setEditing(directoryDraftOf(d)) },
            { label: 'Copy code', onSelect: () => void navigator.clipboard?.writeText(d.code) },
            ...(removes ? [{
              label: 'Remove…', danger: true,
              onSelect: () => confirm({ title: `Remove ${d.code}?`, body: removing([d]), confirm: 'Remove record', danger: true, onConfirm: () => { if (run((s, c) => removeDirectoryRecord(s, d.code, c, references, true)).ok) forget([d]); } }),
            }] : []),
          ]}
          bulk={removes ? (picked, clear): RowAction[] => [{
            label: `Remove (${picked.length})…`, danger: true,
            onSelect: () => confirm({
              title: `Remove ${count(picked.length, 'record')}?`,
              body: removing(picked),
              confirm: 'Remove records', danger: true,
              onConfirm: () => { if (run((s, c) => changeEach(s, picked.map((d) => d.code), (x, code) => removeDirectoryRecord(x, code, c, references, true), (r) => `${count(r.length, 'record')} removed.`)).ok) { forget(picked); clear(); } },
            }),
          }] : undefined}
          empty={<EmptyState text={q ? `Nothing matches “${query}”.` : 'No records of this type yet.'} action={q ? <Button size="sm" onClick={() => setQuery('')}>Clear search</Button> : <Button size="sm" kind="primary" onClick={() => setEditing(newDirectoryDraft(filter === 'All' ? 'Client' : filter))}>Add one</Button>} />}
        />
      </Panel>
      <Sheet
        open={editing !== null || !!client}
        onOpenChange={(o) => { if (!o) { setEditing(null); setOpen(''); } }}
        title={editing ? (editing.editing ? `Edit ${editing.editing}` : 'Add record') : client ? `${client.code} · ${client.name}` : ''}
        description={editing ? 'Clients are billed, vendors paid, and employees timed in and paid.' : undefined}
      >
        {editing ? (
          <RecordForm
            key={editing.editing ?? 'new'}
            draft={editing}
            onDone={(saved) => {
              // A client just added opens, for their contract and documents.
              if (saved && !editing.editing) setOpen(saved);
              setEditing(null);
              setLast(saved ?? last);
            }}
          />
        ) : client && <ClientRecord key={client.code} client={client} onEdit={() => setEditing(directoryDraftOf(client))} />}
      </Sheet>
    </>
  );
}

export const directoryModule: ModuleDef = {
  id: ID,
  title: 'Directory',
  blurb: 'Every client’s details, contracts and documents, and the vendors and employees the other screens use.',
  order: 5,
  reads: ['dir'],
  section: 'people',
  icon: BookUser,
  onHome: true,
  stat: (s) => ['Records', String(s.dir.length)],
  finding: directoryFinding,
  waiting: directoryWaiting,
  openWaiting: (code, app) => { app.setDraft(OPEN, code); app.go(ID); },
  finds: (s) => recordsOf(s, 'Client').map((d) => ({ id: d.code, label: `${d.code} · ${d.name}`, also: [d.attention, d.phone, d.email].filter(Boolean).join(' ') })),
  openFound: (code, app) => { app.setDraft(OPEN, code); app.go(ID); },
  logTags: { [DIRECTORY_TAG]: 'Directory' },
  Screen: Directory,
};
