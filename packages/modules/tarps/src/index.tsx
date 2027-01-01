import { Button, EmptyState, Panel, ScreenHeader, Sheet, TextInput, useConfirm } from '@keystone/ui';
import { useCallback, useRef, useState } from 'react';
import { count, sentenceOf, SERVICES } from '@keystone/core';
import { useDraft, useKeystone, useModuleApp, type ModuleDef } from '@keystone/kit';
import { Megaphone } from 'lucide-react';
import { Board } from './Board';
import { Detail, LogCall, MarkListed, type ListItCheck } from './Detail';
import { eachOf, keepPhotos, PHOTO_FILES } from './photos';
import {
  columnLabel, columnOf, deleteTarp, foundTarps, ID, importTarps, keepChecks, listingDraft, moveOf, needsCheck, newTarp, numbersToCheck, photosOnlyOf, sheetRows, TAG, tarpDocuments, tarpDraftOf, tarpOf,
  tarpsFinding, tarpsLine, tarpsOf, titleOf, undoCall, unmarkListed, waitingCalls,
  type Check, type Column, type Move, type Tarp,
} from './rules';
import { TarpForm } from './TarpForm';

/** The column a phone shows, and the tarp open over the board: its number, 'new', or ''. */
const COLUMN = `${ID}.column`;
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
  const [column, setColumn] = useDraft<Column>(COLUMN, () => 'call');
  const [open, setOpen] = useDraft(OPEN, () => '');
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState('');
  const [moving, setMoving] = useState<{ no: string; to: Column; move: Move } | null>(null);
  const [importing, setImporting] = useState<string | null>(null);
  const importingNow = useRef(false);
  const listIt = useListIt();

  const tarps = tarpsOf(state);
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

      if (r.ok && r.record.added) setColumn(rows.length ? 'call' : 'unread');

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
      let only: string[] = [];

      // Worked out from the records as they are once it is confirmed: a photo another lead shows stays.
      const r = run((s, c) => {
        const gone = deleteTarp(s, t.no, c);

        only = photosOnlyOf(gone.state, gone.record);

        return gone;
      });

      if (!r.ok) return;

      // The record is gone either way; a photo that could not be removed is only space.
      for (const path of only) stored?.remove(path).catch((e: Error) => console.warn(`A photo of ${t.no} was not removed.`, e));
    },
  });

  /** Does what moving a lead to a column takes: at once when it takes nothing back but a mistake, else once it is said. */
  const move = (t: Tarp, to: Column) => {
    const m = moveOf(t, to);

    switch (m?.by) {
      case 'call':
      case 'listing': setMoving({ no: t.no, to, move: m }); break;
      case 'undo-call': run((s, c) => undoCall(s, t.no, c)); break;
      case 'undo-listing': run((s, c) => unmarkListed(s, t.no, c)); break;
      case 'number':
        setOpen(t.no);
        setEditing(true);
        break;
      case 'no': notify(m.why, 'error'); break;
      default:
    }
  };

  const mover = tarps.find((t) => t.no === moving?.no);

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
      {/* One element whatever it holds, so a dialog open while the first lead is saved keeps all of it out of reach. */}
      <div>
        {tarps.length ? (
          <Board
            tarps={foundTarps(tarps, query)} column={column} onColumn={setColumn} onOpen={(t) => show(t.no)} onMove={move}
            search={<TextInput search aria-label="Find a lead" placeholder="Place, name or number" value={query} onChange={setQuery} />}
            empty={query ? 'None match.' : undefined}
            actions={(t) => [
              { label: 'Open', onSelect: () => show(t.no) },
              { label: 'Edit', onSelect: () => { setOpen(t.no); setEditing(true); } },
              { label: 'Delete…', danger: true, onSelect: () => remove(t) },
            ]}
          />
        ) : <Panel><EmptyState text="No leads yet. Import the photos from an ocular, or add one by hand." action={<Button size="sm" kind="primary" onClick={() => show('new')}>Add a lead</Button>} /></Panel>}
      </div>
      <Sheet open={!!mover} onOpenChange={(o) => { if (!o) setMoving(null); }} title={mover ? `${mover.no} · ${titleOf(mover)}` : ''} description={moving ? `Move to ${columnLabel(moving.to)}` : undefined}>
        {mover && moving?.move.by === 'call' && <LogCall tarp={mover} outcomes={moving.move.outcomes} onDone={() => setMoving(null)} />}
        {mover && moving?.move.by === 'listing' && <MarkListed tarp={mover} start={listingDraft(mover)} onDone={() => setMoving(null)} />}
      </Sheet>
      <Sheet open={open === 'new' || !!tarp} onOpenChange={(o) => { if (!o) show(''); }} title={tarp ? `${tarp.no} · ${titleOf(tarp)}` : 'New lead'}>
        {tarp && !editing ? <Detail key={tarp.no} tarp={tarp} listIt={listIt} onOpen={show} onEdit={() => setEditing(true)} /> : (
          <TarpForm
            key={open}
            start={tarp ? tarpDraftOf(tarp) : newTarp()}
            onCancel={() => (tarp ? setEditing(false) : show(''))}
            onSaved={(t) => { setColumn(columnOf(t)); show(t.no); }}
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
