import { Button, cn, Field, FieldMarks, FieldRow, SelectInput, StatusPill, TextInput, type Refusal } from '@keystone/ui';
import { Phone } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { clockTime, count, shortDate, today } from '@keystone/core';
import { useKeystone } from '@keystone/kit';
import { Picture } from './Picture';
import {
  callsAgain, digitsOf, folderLink, listingDraft, logCall, markListed, matchesOf, needsCheck, nextTry, numbersToCall, numbersToCheck, offerText, OUTCOME_WORDS, OUTCOMES, sameOwner, statusOf,
  statusTone, undoCall, unmarkListed,
  type Call, type CallDraft, type ListingDraft, type Outcome, type Tarp,
} from './rules';

const LINK = 'text-gold-bright underline underline-offset-2 hover:text-ink';

const OUTCOME_OPTIONS = OUTCOMES.map((o) => ({ value: o, label: OUTCOME_WORDS[o].label }));

const KINDS = [{ value: 'made', label: 'Made from this lead' }, { value: 'had', label: 'We had it already' }];

/** One part of a tarp's page, under its heading. */
function Part({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();

  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 border-t border-line pt-4">
      <h3 id={id} className="m-0 text-sm font-semibold text-ink">{title}</h3>
      {children}
    </section>
  );
}

/** Saying how a call went. `outcomes` are the ways it can have gone, the first picked already when only some can; `onDone` hears it was saved, or given up. */
export function LogCall({ tarp: t, outcomes, onDone }: { tarp: Tarp; outcomes?: readonly Outcome[]; onDone?: () => void }) {
  const { ctx, run } = useKeystone();
  const numbers = numbersToCall(t);
  const start = (): CallDraft => ({ number: numbers[0] ?? '', outcome: outcomes?.[0] ?? '', again: nextTry(ctx), note: '' });
  const [d, setD] = useState(start);
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();
  // A number found to be wrong is no longer offered.
  const number = numbers.includes(d.number) ? d.number : numbers[0] ?? '';

  const save = (e: FormEvent) => {
    e.preventDefault();
    const r = run((s, c) => logCall(s, t.no, { ...d, number }, c));

    setError(r.ok ? null : r);

    if (!r.ok) return;
    setD(start());
    onDone?.();
  };

  return (
    <form aria-label="Log a call" className="flex flex-col gap-4" onSubmit={save}>
      <FieldMarks refusal={error} describedBy={said}>
        <FieldRow>
          {numbers.length > 1 && <Field name="number" label="Number called"><SelectInput value={number} onChange={(v) => setD({ ...d, number: v })} options={numbers.map((n) => ({ value: n, label: n }))} /></Field>}
          <Field name="outcome" label="How it went" hint={d.outcome ? OUTCOME_WORDS[d.outcome].hint : undefined}>
            <SelectInput value={d.outcome} onChange={(v) => setD({ ...d, outcome: OUTCOMES.find((o) => o === v) ?? '' })} options={outcomes ? OUTCOME_OPTIONS.filter((o) => outcomes.includes(o.value)) : [{ value: '', label: 'Pick one' }, ...OUTCOME_OPTIONS]} />
          </Field>
          {callsAgain(d.outcome) && <Field name="again" label="Call again on"><TextInput type="date" value={d.again} onChange={(again) => setD({ ...d, again })} /></Field>}
        </FieldRow>
        <Field label="Note" optional><TextInput value={d.note} onChange={(note) => setD({ ...d, note })} /></Field>
      </FieldMarks>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {error && <p id={said} role="alert" className="m-0 mr-auto text-[13px] text-pretty text-bad">{error.error}</p>}
        {onDone && <Button onClick={onDone}>Cancel</Button>}
        <Button kind="primary" type="submit">Save call</Button>
      </div>
    </form>
  );
}

/** Marking the listing a tarp became. */
export function MarkListed({ tarp: t, start, onDone }: { tarp: Tarp; start: ListingDraft; onDone: () => void }) {
  const { run } = useKeystone();
  const [d, setD] = useState(start);
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();

  const save = (e: FormEvent) => {
    e.preventDefault();
    const r = run((s, c) => markListed(s, t.no, d, c));

    setError(r.ok ? null : r);

    if (r.ok) onDone();
  };

  return (
    <form noValidate aria-label="Mark as listed" className="flex flex-col gap-4" onSubmit={save}>
      <FieldMarks refusal={error} describedBy={said}>
        <Field label="Listing"><SelectInput value={d.kind} onChange={(v) => setD({ ...d, kind: v === 'had' ? 'had' : 'made' })} options={KINDS} /></Field>
        <Field name="link" label="Link to it" optional hint="Its folder in Google Drive."><TextInput type="url" value={d.link} onChange={(link) => setD({ ...d, link })} /></Field>
      </FieldMarks>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {error && <p id={said} role="alert" className="m-0 mr-auto text-[13px] text-pretty text-bad">{error.error}</p>}
        <Button onClick={onDone}>Cancel</Button>
        <Button kind="primary" type="submit">Mark as listed</Button>
      </div>
    </form>
  );
}

function CallLine({ call: c }: { call: Call }) {
  return (
    <li className="border-t border-line py-2 text-[13px] first:border-t-0 first:pt-0">
      <span className="block font-semibold">{OUTCOME_WORDS[c.outcome].label}{c.again && <span className="font-normal text-ink-2"> · again {shortDate(c.again)}</span>}</span>
      <span className="block text-xs text-ink-2 tabular-nums">{shortDate(c.at.slice(0, 10))}, {clockTime(new Date(c.at.replace(' ', 'T')))} · {c.number}{c.by && ` · ${c.by}`}</span>
      {c.note && <span className="block [overflow-wrap:anywhere] text-pretty">{c.note}</span>}
    </li>
  );
}

/** Asking List-It, as the screen does it for one tarp or many. */
export interface ListItCheck {
  /** Absent where List-It cannot be asked: nobody signs in. */
  ask?: (tarps: Tarp[]) => Promise<void>;
  busy: boolean;
  error: string | null;
}

/** One tarp: its photo, whom to call, whether the listing exists already, and every call so far. */
export function Detail({ tarp: t, listIt, onOpen, onEdit }: { tarp: Tarp; listIt: ListItCheck; onOpen: (no: string) => void; onEdit: () => void }) {
  const { state, ctx, run } = useKeystone();
  const [marking, setMarking] = useState<ListingDraft | null>(null);
  const status = statusOf(t);
  const matches = matchesOf(t);
  const others = sameOwner(state, t);
  const toCall = numbersToCall(t);
  const { ask } = listIt;
  const due = needsCheck(t, ctx);

  // Opening a tarp is when a caller needs to know, so List-It is asked then, once a day at most.
  useEffect(() => {
    if (due && ask) void ask([t]);
    // Asked once for each tarp opened: a refusal waits for the button, not for the next render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.no]);

  const facts: [label: string, value: ReactNode][] = [
    ['Offer', offerText(t.offer)],
    ['Property', t.property],
    ['Place', t.spot ? <a className={LINK} href={`https://www.google.com/maps?q=${t.spot.lat},${t.spot.lng}`} target="_blank" rel="noreferrer">{t.place || 'Open the map'}</a> : t.place],
    ['Contact', t.contact],
    ['Photo taken', t.taken && shortDate(t.taken)],
    ['Added', `${shortDate(t.date)}${t.by && ` by ${t.by}`}`],
    ['Notes', t.notes],
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusPill status={status} tone={statusTone(status)} />
        <Button size="sm" onClick={onEdit}>Edit lead</Button>
      </div>
      {t.photos.map((p, i) => <Picture key={p.path ?? p.name} photo={p} label={`Photo ${i + 1} of ${t.no}`} />)}
      <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13px]">
        {facts.map(([label, value]) => value && <div key={label} className="contents"><dt className="text-ink-2">{label}</dt><dd className="m-0 [overflow-wrap:anywhere] whitespace-pre-line">{value}</dd></div>)}
      </dl>

      <Part title="Phone numbers">
        {t.numbers.length ? (
          <ul aria-label="Phone numbers" className="m-0 flex list-none flex-wrap gap-2 p-0">
            {t.numbers.map((n) => (
              <li key={n}>
                {toCall.includes(n) ? (
                  <a href={`tel:${digitsOf(n)}`} aria-label={`Call ${n}`} className="inline-flex h-9 items-center gap-2 rounded-control bg-ink/8 px-4 text-[13px] font-semibold tabular-nums hover:bg-ink/14 pointer-coarse:h-11"><Phone size={16} aria-hidden="true" />{n}</a>
                ) : <span className="text-[13px] text-ink-2 tabular-nums">{n} ({digitsOf(n) ? 'wrong number' : 'cannot be read'})</span>}
              </li>
            ))}
          </ul>
        ) : <p className="m-0 text-[13px] text-ink-2">None noted. Read it from the photo, then Edit lead.</p>}
        {others.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
            <span>Same number on:</span>
            {others.map((o) => <Button key={o.no} size="sm" onClick={() => onOpen(o.no)}>{o.no} · {statusOf(o)}</Button>)}
          </div>
        )}
      </Part>

      <Part title="Listing">
        {t.listing ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <span>
              {t.listing.kind === 'made' ? 'Became a listing' : 'Was a listing already'}, marked {shortDate(t.listing.at.slice(0, 10))}{t.listing.by && ` by ${t.listing.by}`}.
              {t.listing.link && <> <a className={LINK} href={t.listing.link} target="_blank" rel="noreferrer">Open the listing</a></>}
            </span>
            <Button size="sm" kind="quiet" onClick={() => run((s, c) => unmarkListed(s, t.no, c))}>Not listed</Button>
          </div>
        ) : marking ? <MarkListed key={marking.link} tarp={t} start={marking} onDone={() => setMarking(null)} /> : (
          <>
            <p className={cn('m-0 text-[13px] text-pretty', matches.length ? 'text-ink' : 'text-ink-2')} aria-live="polite">
              {listIt.busy ? 'Asking List-It…'
                : listIt.error ?? (!numbersToCheck(t).length ? 'With a Philippine number, Keystone looks for it in List-It.'
                  : !t.check ? (ask ? 'Not checked in List-It yet.' : 'List-It is checked where you sign in to Keystone.')
                    : matches.length ? `This number is on ${count(matches.length, 'listing')} in List-It already. Open ${matches.length === 1 ? 'it' : 'them'} to see if this property is there.`
                      : `No listing in List-It had this number ${t.check.at.slice(0, 10) === today(ctx) ? 'today' : `on ${shortDate(t.check.at.slice(0, 10))}`}.`)}
            </p>
            {matches.length > 0 && (
              <ul aria-label="Listings with this number" className="m-0 flex list-none flex-col gap-2 p-0">
                {matches.map((f, i) => (
                  <li key={f} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <a className={LINK} href={folderLink(f)} target="_blank" rel="noreferrer">Open listing {i + 1}</a>
                    <Button size="sm" aria-label={`Listing ${i + 1} is this property`} onClick={() => setMarking(listingDraft(t, f))}>This is it…</Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              {ask && numbersToCheck(t).length > 0 && <Button size="sm" kind="quiet" disabled={listIt.busy} onClick={() => void ask([t])}>Check again</Button>}
              <Button size="sm" onClick={() => setMarking(listingDraft(t))}>Mark as listed…</Button>
            </div>
          </>
        )}
      </Part>

      <Part title="Calls">
        {!t.listing && toCall.length > 0 && <LogCall key={t.no} tarp={t} />}
        {t.calls.length ? (
          <>
            <ul aria-label="Calls" className="m-0 list-none p-0">{[...t.calls].reverse().map((c, i) => <CallLine key={t.calls.length - i} call={c} />)}</ul>
            <Button size="sm" kind="quiet" className="self-end" onClick={() => run((s, c) => undoCall(s, t.no, c))}>Take back last call</Button>
          </>
        ) : <p className="m-0 text-[13px] text-ink-2">No calls yet.</p>}
      </Part>
    </div>
  );
}
