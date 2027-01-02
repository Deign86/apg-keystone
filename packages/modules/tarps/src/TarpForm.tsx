import { Button, Field, FieldMarks, FieldRow, SelectInput, SheetActions, TextArea, TextInput, type Refusal } from '@keystone/ui';
import { useId, useState, type FormEvent } from 'react';
import { sentenceOf, SERVICES } from '@keystone/core';
import { useKeystone, useModuleApp } from '@keystone/kit';
import { keepPhotos, PHOTO_FILES } from './photos';
import { Picture } from './Picture';
import { OFFERS, offerText, readLine, saveTarp, unread, withRead, type Photo, type Tarp, type TarpDraft } from './rules';

const OFFER_OPTIONS = [{ value: '', label: 'Not noted' }, ...OFFERS.map((o) => ({ value: o, label: offerText(o) }))];

/** How many photos of one sign Claude is shown: what the server takes (apps/server/src/tarp-photo.ts). */
const SHOWN = 4;

/** A new tarp, or one being changed: its photos, the numbers on it, and what is known of the property. */
export function TarpForm({ start, onSaved, onCancel }: { start: TarpDraft; onSaved: (t: Tarp) => void; onCancel: () => void }) {
  const { files, stored, run } = useKeystone();
  const [d, setD] = useState(start);
  const [error, setError] = useState<Refusal | null>(null);
  const [adding, setAdding] = useState(false);
  const reader = useModuleApp().service(SERVICES.signReader);
  const [reading, setReading] = useState(false);
  const [read, setRead] = useState('');
  const said = useId();
  const set = (patch: Partial<TarpDraft>) => setD((now) => ({ ...now, ...patch }));

  /** Has Claude read the sign, into the boxes still empty. The form works the same whether or not it can (docs/adr/0102). */
  const readPhotos = async (photos: readonly Photo[]) => {
    const paths = photos.flatMap((p) => p.path ?? []).slice(0, SHOWN);

    if (!reader || !stored || !paths.length) return;
    setReading(true);
    setRead('');

    try {
      const found = await reader.read(await Promise.all(paths.map((p) => stored.read(p))));

      setD((now) => withRead(now, found));
      setRead(readLine(found));
    } catch (e) {
      setRead(`Claude did not read the photo, so fill this in yourself. ${sentenceOf(e)}`);
    } finally {
      setReading(false);
    }
  };

  const addPhotos = async () => {
    if (!stored) return;

    try {
      const picked = await files.openMany([{ name: 'Photos', extensions: PHOTO_FILES }]);

      setAdding(true);
      const { photos, failed } = await keepPhotos(picked, stored, new Set());

      setD((now) => ({ ...now, photos: [...now.photos, ...photos.filter((p) => !now.photos.some((x) => x.path === p.path))] }));
      setError(failed.length ? { error: failed.join(' ') } : null);

      if (unread(d)) void readPhotos(photos);
    } catch (e) {
      setError({ error: sentenceOf(e) });
    } finally {
      setAdding(false);
    }
  };

  const save = (e: FormEvent) => {
    e.preventDefault();

    if (adding) return;
    const r = run((s, c) => saveTarp(s, d, c));

    setError(r.ok ? null : r);

    if (r.ok) onSaved(r.record);
  };

  return (
    <form className="flex flex-col gap-4" aria-label={d.editing ? `Editing ${d.editing}` : 'New lead'} onSubmit={save}>
      <FieldMarks refusal={error} describedBy={said}>
        <div className="flex flex-wrap items-center gap-2">
          {stored && <Button disabled={adding || reading} onClick={() => void addPhotos()}>{adding ? 'Adding photos…' : 'Add photos…'}</Button>}
          {reader && !adding && d.photos.some((p) => p.path) && (reading || unread(d)) && <Button kind="quiet" disabled={reading} onClick={() => void readPhotos(d.photos)}>{reading ? 'Reading the photo…' : 'Read the photo'}</Button>}
          {d.photos.length > 0 && (
            <ul aria-label="Photos" className="m-0 flex w-full min-w-0 list-none flex-col gap-2 p-0">
              {d.photos.map((p, i) => (
                <li key={p.path ?? p.name} className="flex min-w-0 flex-col gap-1 text-[13px]">
                  {p.path && <Picture photo={p} label={p.name} />}
                  <span className="flex min-w-0 items-center justify-between gap-2">
                    <span className="truncate">{p.name}</span>
                    <Button size="sm" kind="quiet" aria-label={`Remove ${p.name}`} disabled={reading} onClick={() => set({ photos: d.photos.filter((_, j) => j !== i) })}>Remove</Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p role="status" className="m-0 w-full text-[13px] text-pretty text-ink-2 empty:hidden">{read}</p>
        </div>
        <Field name="numbers" label="Phone numbers" hint="As printed, one to a line. Type ? for a digit you cannot read."><TextArea rows={2} value={d.numbers} onChange={(numbers) => set({ numbers })} /></Field>
        <FieldRow>
          <Field label="Offer"><SelectInput value={d.offer} onChange={(v) => set({ offer: OFFERS.find((o) => o === v) ?? '' })} options={OFFER_OPTIONS} /></Field>
          <Field name="taken" label="Photo taken" optional><TextInput type="date" value={d.taken} onChange={(taken) => set({ taken })} /></Field>
        </FieldRow>
        <Field name="place" label="Place" hint="The street, building or city."><TextInput capitalize value={d.place} onChange={(place) => set({ place })} /></Field>
        <FieldRow>
          <Field label="Property" optional><TextInput value={d.property} onChange={(property) => set({ property })} placeholder="Warehouse, 500 sqm" /></Field>
          <Field label="Contact" optional><TextInput capitalize value={d.contact} onChange={(contact) => set({ contact })} /></Field>
        </FieldRow>
        <Field label="Notes" optional><TextArea rows={2} value={d.notes} onChange={(notes) => set({ notes })} /></Field>
      </FieldMarks>
      <SheetActions>
        {error && <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-xs text-pretty text-bad">{error.error}</p>}
        <Button onClick={onCancel}>Cancel</Button>
        <Button kind="primary" type="submit" disabled={adding}>Save lead</Button>
      </SheetActions>
    </form>
  );
}
