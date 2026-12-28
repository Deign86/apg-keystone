import { Button, Field, FieldMarks, FieldRow, SelectInput, SheetActions, TextArea, TextInput, type Refusal } from '@keystone/ui';
import { useId, useState, type FormEvent } from 'react';
import { sentenceOf } from '@keystone/core';
import { useKeystone } from '@keystone/kit';
import { keepPhotos, PHOTO_FILES } from './photos';
import { OFFERS, offerText, saveTarp, type Tarp, type TarpDraft } from './rules';

const OFFER_OPTIONS = [{ value: '', label: 'Not noted' }, ...OFFERS.map((o) => ({ value: o, label: offerText(o) }))];

/** A new tarp, or one being changed: its photos, the numbers on it, and what is known of the property. */
export function TarpForm({ start, onSaved, onCancel }: { start: TarpDraft; onSaved: (t: Tarp) => void; onCancel: () => void }) {
  const { files, stored, run } = useKeystone();
  const [d, setD] = useState(start);
  const [error, setError] = useState<Refusal | null>(null);
  const [adding, setAdding] = useState(false);
  const said = useId();
  const set = (patch: Partial<TarpDraft>) => setD((now) => ({ ...now, ...patch }));

  const addPhotos = async () => {
    if (!stored) return;

    try {
      const picked = await files.openMany([{ name: 'Photos', extensions: PHOTO_FILES }]);

      setAdding(true);
      const { photos, failed } = await keepPhotos(picked, stored, new Set());

      setD((now) => ({ ...now, photos: [...now.photos, ...photos.filter((p) => !now.photos.some((x) => x.path === p.path))] }));
      setError(failed.length ? { error: failed.join(' ') } : null);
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
    <form className="flex flex-col gap-4" aria-label={d.editing ? `Editing ${d.editing}` : 'New tarp'} onSubmit={save}>
      <FieldMarks refusal={error} describedBy={said}>
        <div className="flex flex-wrap items-center gap-2">
          {stored && <Button disabled={adding} onClick={() => void addPhotos()}>{adding ? 'Adding photos…' : 'Add photos…'}</Button>}
          {d.photos.length > 0 && (
            <ul aria-label="Photos" className="m-0 flex min-w-0 list-none flex-wrap gap-2 p-0">
              {d.photos.map((p, i) => (
                <li key={p.path ?? p.name} className="flex min-w-0 items-center gap-1 text-[13px]">
                  <span className="max-w-40 truncate">{p.name}</span>
                  <Button size="sm" kind="quiet" aria-label={`Remove ${p.name}`} onClick={() => set({ photos: d.photos.filter((_, j) => j !== i) })}>Remove</Button>
                </li>
              ))}
            </ul>
          )}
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
        <Button kind="primary" type="submit" disabled={adding}>Save tarp</Button>
      </SheetActions>
    </form>
  );
}
