import { Button, Checkbox, EmptyState, Field, FieldMarks, FieldRow, Panel, Register, ScreenHeader, SelectInput, Sheet, Tag, TextInput, cn, useConfirm, type Column, type Refusal, type RowAction } from '@keystone/ui';
import { useId, useMemo, useState } from 'react';
import {
  changeEach, DASH, count, DIRECTORY_TAG, directoryDraftOf, newDirectoryDraft, nextCode, recordsOf, removeDirectoryRecord, RECORD_TYPES, saveDirectoryRecord, usedByCode,
  type DirectoryDraft, type DirectoryRecord, type RecordType, type Figure, type TerminalState,
} from '@keystone/core';
import { useKeystone, type ModuleDef } from '@keystone/kit';
import { BookUser } from 'lucide-react';

function RecordForm({ draft, onDone }: { draft: DirectoryDraft; onDone: () => void }) {
  const { state, run, registry } = useKeystone();
  const [d, setD] = useState(draft);
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();

  const save = () => {
    // The screens a new record of this type can be picked on, as the installed modules say.
    const selectableIn = registry.modules.flatMap((m) => m.selects?.[d.type] ?? []);
    const r = run((s, c) => saveDirectoryRecord(s, d, c, selectableIn));

    if (r.ok) onDone(); else setError(r);
  };

  return (
    <form className="flex flex-col gap-3.5" onSubmit={(e) => { e.preventDefault(); save(); }}>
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
          <Field label="TIN"><TextInput figures placeholder="000-000-000-000" value={d.tin} onChange={(tin) => setD({ ...d, tin })} /></Field>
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
        {d.type === 'Client' && (
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Checkbox checked={d.vat} onChange={(vat) => setD({ ...d, vat })}>VAT-registered (statements add 12% VAT)</Checkbox>
            <Checkbox checked={d.ewt} onChange={(ewt) => setD({ ...d, ewt })}>Withholds EWT</Checkbox>
          </div>
        )}
      </FieldMarks>
      <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
        {error
          ? <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-xs text-pretty text-bad">{error.error}</p>
          : <span className="mr-auto text-xs text-ink-2">{d.editing ? `Keeps code ${d.editing}.` : `Gets code ${nextCode(state, d.type)}.`}</span>}
        <Button onClick={onDone}>Cancel</Button>
        <Button kind="primary" type="submit">{d.editing ? 'Save changes' : 'Add record'}</Button>
      </div>
    </form>
  );
}

function Directory() {
  const { state, run, registry } = useKeystone();
  const confirm = useConfirm();
  const [filter, setFilter] = useState<RecordType | 'All'>('All');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<DirectoryDraft | null>(null);

  const q = query.trim().toLowerCase();

  const rows = state.dir.filter((d) => (filter === 'All' || d.type === filter)
    && (!q || [d.code, d.name, d.tin, d.detail, d.dept, d.email].some((x) => x?.toLowerCase().includes(q))));

  // What the installed modules say their records refer to: a record one of them names is kept.
  const references = useMemo(() => registry.modules.flatMap((m) => m.refersTo ?? []), [registry]);
  // Each module reads everything it has saved to answer, so they are asked once for a state and the rows look here.
  const used = useMemo(() => usedByCode(state, references), [state, references]);
  const usedBy = (code: string) => used.get(code) ?? [];

  // What removing records does: those nothing names go quietly; for one a document names, say which and what it keeps.
  const removing = (picked: DirectoryRecord[]) => {
    const names = picked.map((d) => d.name).join(', ');
    const inUse = picked.filter((d) => usedBy(d.code).length);
    const tags = [...new Set(inUse.flatMap((d) => usedBy(d.code)))].join(', ');

    return inUse.length
      ? `${names} ${picked.length === 1 ? 'is' : 'are'} removed from the directory. ${inUse.length === picked.length && picked.length === 1 ? 'It is' : `${inUse.map((d) => d.code).join(', ')} ${inUse.length === 1 ? 'is' : 'are'}`} named on ${tags} records: they keep what was saved on them, and show the code where they name ${inUse.length === 1 ? 'it' : 'them'} only by code.`
      : `${names} ${picked.length === 1 ? 'is' : 'are'} removed from the directory. Nothing refers to ${picked.length === 1 ? 'it' : 'them'} yet, so no document changes.`;
  };

  const connector = (id: string) => registry.connectors.find((c) => c.id === id);
  const sourceName = (id: string) => connector(id)?.name ?? id;

  const columns: Column<DirectoryRecord>[] = [
    { key: 'code', header: 'Code', width: 68, cell: (d) => <span className="font-semibold text-gold-bright tabular-nums">{d.code}</span> },
    { key: 'type', header: 'Type', width: 88, cell: (d) => <span className="text-ink-2">{d.type}</span> },
    { key: 'name', header: 'Name', cell: (d) => <span title={d.name}>{d.name}</span> },
    { key: 'tin', header: 'TIN', width: 138, cell: (d) => <span className="text-ink-2 tabular-nums">{d.tin || DASH}</span> },
    {
      key: 'detail', header: 'Details', cell: (d) => (
        <span className="text-ink-2">
          {[d.detail, d.dept, d.type === 'Client' ? `${d.vat ? 'VAT' : 'non-VAT'}${d.ewt ? ', EWT' : ''}` : null].filter(Boolean).join(' · ') || DASH}
        </span>
      ),
    },
    {
      key: 'used', header: 'Used by', width: 100, cell: (d) => {
        const tags = usedBy(d.code);
        const linked = Object.keys(d.links ?? {});

        return tags.length || linked.length ? (
          <span className="flex flex-wrap gap-1" title={linked.length ? `Linked to ${linked.map(sourceName).join(', ')}` : undefined}>
            {tags.map((u) => <Tag key={u}>{u}</Tag>)}
            {linked.map((l) => <Tag key={l}>{connector(l)?.tag ?? l.slice(0, 3).toUpperCase()}</Tag>)}
          </span>
        ) : <span className="text-ink-3">{DASH}</span>;
      },
    },
  ];

  return (
    <>
      <ScreenHeader
        eyebrow="Master data"
        title="Directory"
        line={`${count(recordsOf(state, 'Vendor').length, 'vendor')}, ${count(recordsOf(state, 'Client').length, 'client')} and ${count(recordsOf(state, 'Employee').length, 'employee')}. A vendor added here can be paid by voucher, a client billed, an employee given an ID.`}
        actions={<Button kind="primary" onClick={() => setEditing(newDirectoryDraft(filter === 'All' ? 'Vendor' : filter))}>Add record</Button>}
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
          {(['All', ...RECORD_TYPES] as const).map((t) => {
            const n = t === 'All' ? state.dir.length : recordsOf(state, t).length;
            const on = filter === t;

            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(t)}
                className={cn('flex h-[30px] items-center gap-2 rounded-full border px-3 text-[12.5px] font-semibold', on ? 'border-gold text-gold-bright' : 'border-line text-ink-2 hover:border-line-bright hover:text-ink')}
              >
                {t === 'All' ? 'All' : `${t}s`}
                <span className={cn('rounded-full px-1.5 text-[11px] font-bold tabular-nums', on ? 'bg-gold text-gold-ink' : 'bg-surface-2 text-ink')}>{n}</span>
              </button>
            );
          })}
        </div>
        <div className="ml-auto w-72">
          <Field label="Search" className="sr-only-label">
            <TextInput placeholder="Name, code, TIN or address" value={query} onChange={setQuery} />
          </Field>
        </div>
      </div>
      <Panel>
        <Register
          label="Directory"
          columns={columns}
          rows={rows}
          rowKey={(d) => d.code}
          onOpen={(d) => setEditing(directoryDraftOf(d))}
          actions={(d) => [
            { label: 'Edit…', onSelect: () => setEditing(directoryDraftOf(d)) },
            { label: 'Copy code', onSelect: () => void navigator.clipboard?.writeText(d.code) },
            {
              label: 'Remove…', danger: true,
              onSelect: () => confirm({ title: `Remove ${d.code}?`, body: removing([d]), confirm: 'Remove record', danger: true, onConfirm: () => run((s, c) => removeDirectoryRecord(s, d.code, c, references, true)) }),
            },
          ]}
          bulk={(picked, clear): RowAction[] => [{
            label: `Remove (${picked.length})…`, danger: true,
            onSelect: () => confirm({
              title: `Remove ${count(picked.length, 'record')}?`,
              body: removing(picked),
              confirm: 'Remove records', danger: true,
              onConfirm: () => { if (run((s, c) => changeEach(s, picked.map((d) => d.code), (x, code) => removeDirectoryRecord(x, code, c, references, true), (r) => `${count(r.length, 'record')} removed.`)).ok) clear(); },
            }),
          }]}
          empty={<EmptyState text={q ? `Nothing matches “${query}”.` : 'No records of this type yet.'} action={q ? <Button size="sm" onClick={() => setQuery('')}>Clear search</Button> : <Button size="sm" kind="primary" onClick={() => setEditing(newDirectoryDraft(filter === 'All' ? 'Vendor' : filter))}>Add one</Button>} />}
        />
      </Panel>
      <Sheet open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={editing?.editing ? `Edit ${editing.editing}` : 'Add record'} description="Vendors can be paid by voucher, clients billed, employees given an ID.">
        {editing && <RecordForm key={editing.editing ?? 'new'} draft={editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </>
  );
}

/** Overview's cell for the directory. */
function directoryFigure(s: TerminalState): Figure {
  return {
    label: 'Directory records', value: String(s.dir.length),
    caption: `${count(recordsOf(s, 'Vendor').length, 'vendor')} · ${count(recordsOf(s, 'Client').length, 'client')} · ${count(recordsOf(s, 'Employee').length, 'employee')}`,
  };
}

export const directoryModule: ModuleDef = {
  id: 'directory',
  title: 'Directory',
  blurb: 'One master list of vendors, clients, and employees shared by every system.',
  order: 5,
  section: 'people',
  icon: BookUser,
  onHome: true,
  stat: (s) => ['Records', String(s.dir.length)],
  figure: directoryFigure,
  logTags: { [DIRECTORY_TAG]: 'Directory' },
  Screen: Directory,
};
