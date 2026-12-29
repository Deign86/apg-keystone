import { Button, EmptyState, FilterBar, FilterChips, Panel, Register, ScreenHeader, Sheet, StatusPill, TextInput, useConfirm, type Column } from '@keystone/ui';
import { useCallback, useRef, useState } from 'react';
import { count, sentenceOf, SERVICES, shortDate } from '@keystone/core';
import { useDraft, useKeystone, useModuleApp, type ModuleDef } from '@keystone/kit';
import { Megaphone } from 'lucide-react';
import { Detail, type ListItCheck } from './Detail';
import { eachOf, keepPhotos, PHOTO_FILES } from './photos';
import {
  deleteTarp, ID, importTarps, isDue, keepChecks, lastCallText, matchesOf, matchText, needsCheck, newTarp, numbersToCheck, offerText, sheetRows, shownTarps, statusOf, statusTone, TAG,
  tarpDocuments, tarpDraftOf, tarpOf, tarpsFinding, tarpsLine, tarpsOf, titleOf, viewHas, viewsOf, waitingCalls,
  type Check, type Tarp, type View,
} from './rules';
import { TarpForm } from './TarpForm';

/** Which tarps the list shows, and the tarp open over it: its number, 'new', or ''. */
const VIEW = `${ID}.view`;
const OPEN = `${ID}.open`;

/** How many questions List-It is asked at once. */
const QUESTIONS = 4;

/** Asking List-It which listings have the tarps' numbers, and keeping what it answers. */
function useListIt(): ListItCheck {
  const { run } = useKeystone();
  const owners = useModuleApp().service(SERVICES.listingOwners);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = useCallback(async (tarps: Tarp[]) => {
    if (!owners) return;
    setBusy(true);
    setError(null);
    const known = new Map<string, string[]>();
    let failed: string | null = null;

    await eachOf([...new Set(tarps.flatMap(numbersToCheck))], QUESTIONS, async (number) => {
      // One refusal answers for the rest: List-It is not asked hundreds of times while it is away.
      if (failed) return;

      try {
        known.set(number, await owners.find(number));
      } catch (e) {
        failed = sentenceOf(e);
      }
    });

    // Only a tarp whose every number was answered: half an answer would read as "none found".
    const answers = tarps.flatMap((t) => {
      const numbers = numbersToCheck(t);

      return numbers.length && numbers.every((n) => known.has(n)) ? [{ no: t.no, found: numbers.map((number): Check['found'][number] => ({ number, folders: known.get(number) ?? [] })) }] : [];
    });

    if (answers.length) run((s, c) => keepChecks(s, answers, c));
    setError(failed);
    setBusy(false);
  }, [owners, run]);

  return { ...(owners && { ask }), busy, error };
}

function Tarps() {
  const { state, ctx, run, files, stored, notify } = useKeystone();
  const confirm = useConfirm();
  const [view, setView] = useDraft<View>(VIEW, () => 'call');
  const [open, setOpen] = useDraft(OPEN, () => '');
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState('');
  const [importing, setImporting] = useState<string | null>(null);
  const importingNow = useRef(false);
  const listIt = useListIt();

  const tarps = tarpsOf(state);
  const shown = shownTarps(tarps, view, query);
  const tarp = tarps.find((t) => t.no === open);
  const unchecked = tarps.filter((t) => needsCheck(t, ctx));

  const show = (no: string) => { setEditing(false); setOpen(no); };

  const importFiles = async () => {
    if (!stored || importingNow.current) return;
    importingNow.current = true;

    try {
      const picked = await files.openMany([{ name: 'Photos and a sheet of what is on them', extensions: [...PHOTO_FILES, 'csv'] }]);
      const sheets = picked.filter((f) => /\.csv$/i.test(f.name));
      const photos = picked.filter((f) => !sheets.includes(f));

      if (!picked.length) return;
      setImporting('Importing…');
      const rows = (await Promise.all(sheets.map(async (f) => sheetRows(new TextDecoder().decode(await f.read()))))).flat();
      const known = new Set(tarpsOf(state).flatMap((t) => t.photos.flatMap((p) => p.path ?? [])));
      const kept = await keepPhotos(photos, stored, known, (n) => setImporting(`${n} of ${count(photos.length, 'photo')}…`));
      const r = run((s, c) => importTarps(s, rows, kept.photos, c));

      if (r.ok && r.record.added) setView(rows.length ? 'call' : 'unread');

      if (kept.failed.length) notify(`${count(kept.failed.length, 'photo')} could not be kept, so import ${kept.failed.length === 1 ? 'it' : 'them'} again. ${kept.failed[0]}`, 'error');
    } catch (e) {
      notify(sentenceOf(e), 'error');
    } finally {
      importingNow.current = false;
      setImporting(null);
    }
  };

  const remove = (t: Tarp) => confirm({
    title: `Delete ${t.no}?`, body: `${titleOf(t)}: its photos and ${count(t.calls.length, 'call')} are deleted for everyone. This cannot be undone.`, confirm: 'Delete', danger: true,
    onConfirm: () => {
      if (!run((s, c) => deleteTarp(s, t.no, c)).ok) return;

      // The record is gone either way; a photo that could not be removed is only space.
      for (const p of t.photos) if (p.path) stored?.remove(p.path).catch((e: Error) => console.warn(`A photo of ${t.no} was not removed.`, e));
    },
  });

  const columns: Column<Tarp>[] = [
    { key: 'no', header: 'Lead', width: 128, cell: (t) => <><span className="block font-semibold text-gold-bright tabular-nums">{t.no}</span> <span className="block text-xs text-ink-2 tabular-nums">{shortDate(t.taken ?? t.date)}</span></> },
    { key: 'what', header: 'Property', cell: (t) => <><span className="block truncate">{titleOf(t)}</span> <span className="block truncate text-xs text-ink-2">{[offerText(t.offer), t.place && t.property, t.contact].filter(Boolean).join(' · ')}</span></> },
    { key: 'numbers', header: 'Number', width: 150, cell: (t) => <span className="tabular-nums">{t.numbers[0] ?? 'None'}{t.numbers.length > 1 && <span className="text-ink-2"> +{t.numbers.length - 1}</span>}</span> },
    { key: 'call', header: 'Last call', width: 230, cell: (t) => <span className={isDue(t, ctx) ? 'font-semibold text-warn' : t.calls.length ? undefined : 'text-ink-2'}>{lastCallText(t)}</span> },
    { key: 'match', header: 'In List-It', width: 110, cell: (t) => <span className={matchesOf(t).length ? 'font-semibold' : 'text-ink-2'}>{matchText(t)}</span> },
    { key: 'status', header: 'Status', width: 130, stack: 'status', cell: (t) => <StatusPill status={statusOf(t)} tone={statusTone(statusOf(t))} /> },
  ];

  const empty = tarps.length
    ? <EmptyState text={query ? 'No lead here matches that.' : 'No leads here.'} />
    : <EmptyState text="No leads yet. Import the photos from an ocular, or add one by hand." action={<Button size="sm" kind="primary" onClick={() => show('new')}>Add a lead</Button>} />;

  return (
    <>
      <ScreenHeader
        eyebrow="People" title="Property Leads" line={tarpsLine(state, ctx)}
        actions={<>
          {listIt.ask && unchecked.length > 0 && <Button disabled={listIt.busy} onClick={() => void listIt.ask?.(unchecked)}>{listIt.busy ? 'Asking List-It…' : `Check ${unchecked.length} in List-It`}</Button>}
          {stored && <Button disabled={importing !== null} onClick={() => void importFiles()}>{importing ?? 'Import photos…'}</Button>}
          <Button kind="primary" onClick={() => show('new')}>Add a lead</Button>
        </>}
      />
      {listIt.error && !open && <p role="alert" className="mt-0 mb-4 text-[13px] text-pretty text-bad">{listIt.error}</p>}
      <FilterBar chips={<FilterChips<View> label="Show" value={view} onChange={setView} options={viewsOf(tarps)} />}>
        <TextInput search aria-label="Find a lead" placeholder="Place, name or number" value={query} onChange={setQuery} />
      </FilterBar>
      <Panel>
        <Register
          label="Leads" columns={columns} rows={shown} rowKey={(t) => t.no} rowLabel={(t) => `${t.no}, ${titleOf(t)}`} current={open} paged onOpen={(t) => show(t.no)}
          actions={(t) => [
            { label: 'Open', onSelect: () => show(t.no) },
            { label: 'Edit', onSelect: () => { setOpen(t.no); setEditing(true); } },
            { label: 'Delete…', danger: true, onSelect: () => remove(t) },
          ]}
          empty={empty}
        />
      </Panel>
      <Sheet open={open === 'new' || !!tarp} onOpenChange={(o) => { if (!o) show(''); }} title={tarp ? `${tarp.no} · ${titleOf(tarp)}` : 'New lead'}>
        {tarp && !editing ? <Detail key={tarp.no} tarp={tarp} listIt={listIt} onOpen={show} onEdit={() => setEditing(true)} /> : (
          <TarpForm
            key={open}
            start={tarp ? tarpDraftOf(tarp) : newTarp()}
            onCancel={() => (tarp ? setEditing(false) : show(''))}
            onSaved={(t) => { if (!viewHas(view, t)) setView('all'); show(t.no); }}
          />
        )}
      </Sheet>
    </>
  );
}

export const tarpsModule: ModuleDef = {
  id: ID,
  title: 'Property Leads',
  blurb: 'Photos of “for lease” and “for sale” tarps: who was called, which are in List-It already, and which became listings.',
  // After Payroll: it is worked by whoever calls, interns too, and takes no other screen's key.
  order: 8.2,
  section: 'people',
  icon: Megaphone,
  onHome: true,
  stat: (s, ctx) => ['To call', String(waitingCalls(s, ctx))],
  finding: tarpsFinding,
  create: { label: 'New lead', run: (app) => { app.setDraft(OPEN, 'new'); app.go(ID); } },
  finds: (s) => tarpsOf(s).map((t) => ({ id: t.no, label: `${t.no} · ${titleOf(t)}`, also: [t.contact, ...t.numbers].join(' ') })),
  openFound: (no, app) => { if (tarpOf(app.state, no)) app.setDraft(OPEN, no); app.go(ID); },
  logTags: { [TAG]: 'Property Leads' },
  documents: tarpDocuments,
  Screen: Tarps,
};
