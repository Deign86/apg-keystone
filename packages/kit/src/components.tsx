import { Button, CellInput, Checkbox, EmptyState, Field, FieldMarks, FieldRow, MarkNote, Panel, SectionLabel, SelectInput, Tag, TextInput, Tip, cn, useConfirm, type Refusal } from '@keystone/ui';
import { Pin, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type FocusEvent, type FormEvent, type KeyboardEvent as KeyEvent, type ReactNode, type RefObject } from 'react';
import { companyOf, lineDraft, SERVICES, shortDate, signatoryNames, signatureOf, signedNames, signerOf, withLineDesc, type BankAccount, type Connector, type LineDraft, type LinePricing, type LogEntry, type RememberedLine } from '@keystone/core';
import { useChangedElsewhere, useConnectorUpdate, useDraft, useKeystone, useModuleApp, useOpenConnector, type HeldRecord } from './context';
import { printElement, savePdf } from './output';
import { MARKS } from './paper';
import { ActivePart, FILLS } from './parts';

// The module kit: building blocks any module may use. Everything here belongs to the
// kernel, so a module that uses it can be removed without touching another module.

/**
 * Description · amount · remove; or, priced by unit, description · quantity · unit price · remove. A refusal names a
 * cell as `<name>.<line index>.<desc|qty|amount>` (`lines.0.amount`). Enter in a line that is filled in moves to the
 * next line, adding one after the last; in a line that is not, it moves to its empty box. Either way it never submits
 * the form around it.
 */
export function LineEditor({ title, lines, onChange, pricing = 'amount', name = 'lines', remembered, amountPlaceholder }: {
  title: string; lines: LineDraft[]; onChange: (l: LineDraft[]) => void; pricing?: LinePricing; name?: string;
  /**
   * Lines saved before (core's `rememberedLines`, docs/adr/0053): their descriptions are offered as one is typed, and
   * one typed again brings its quantity and amount onto a line that has none yet.
   */
  remembered?: readonly RememberedLine[];
  /** What an empty amount cell shows, when a form takes more than a figure there ("0.00 or Pending"). */
  amountPlaceholder?: string;
}) {
  const set = (id: string, patch: Partial<LineDraft>) => onChange(lines.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const described = (l: LineDraft, desc: string) => onChange(lines.map((x) => (x.id === l.id ? withLineDesc(x, desc, remembered ?? []) : x)));
  const offered = useMemo(() => remembered?.map((r) => r.desc), [remembered]);
  const unit = pricing === 'unit';
  const box = useRef<HTMLFieldSetElement>(null);
  // The line whose description takes the caret once it is drawn (counted from 1), after Enter moved on.
  const [focusLine, setFocusLine] = useState<number | null>(null);

  useEffect(() => {
    if (focusLine === null) return;
    box.current?.querySelector<HTMLInputElement>(`input[aria-label="Line ${focusLine} description"]`)?.focus();
    setFocusLine(null);
  }, [focusLine, lines.length]);

  const filled = (l: LineDraft) => !!(l.desc.trim() && l.amount.trim() && (!unit || l.qty.trim()));

  const enter = (e: KeyEvent<HTMLDivElement>, i: number) => {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return;
    e.preventDefault();

    if (!filled(lines[i])) {
      [...e.currentTarget.querySelectorAll('input')].find((cell) => !cell.value.trim())?.focus();

      return;
    }

    if (i === lines.length - 1) onChange([...lines, lineDraft()]);
    setFocusLine(i + 2);
  };

  return (
    // Narrow (a phone), a line's description takes a row of its own, its figures and its remove button the next.
    <fieldset ref={box} className="@container m-0 mt-1.5 flex flex-col gap-1.5 border-0 border-t border-line p-0 pt-3">
      <div className="flex items-center justify-between">
        <legend className="p-0 text-sm font-semibold text-ink">{title}</legend>
        <Button size="sm" onClick={() => onChange([...lines, lineDraft()])}>Add line</Button>
      </div>
      {lines.map((l, i) => (
        <div key={l.id} className="flex flex-col gap-1">
        <div
          role="group"
          aria-label={`Line ${i + 1}`}
          onKeyDown={(e) => enter(e, i)}
          className={cn(
            'grid items-center gap-1.5',
            unit
              ? 'grid-cols-[minmax(0,1fr)_64px_112px_auto] @max-md:grid-cols-[64px_minmax(0,1fr)_auto] @max-md:[&>:first-child]:col-span-full'
              : 'grid-cols-[minmax(0,1fr)_144px_auto] @max-sm:grid-cols-[minmax(0,1fr)_auto] @max-sm:[&>:first-child]:col-span-full',
          )}
        >
          <CellInput name={`${name}.${i}.desc`} label={`Line ${i + 1} description`} placeholder="Description" value={l.desc} suggestions={offered} onChange={(v) => described(l, v)} />
          {unit && <CellInput name={`${name}.${i}.qty`} label={`Line ${i + 1} quantity`} placeholder="Qty" align="right" value={l.qty} onChange={(v) => set(l.id, { qty: v })} />}
          <CellInput name={`${name}.${i}.amount`} label={unit ? `Line ${i + 1} unit price` : `Line ${i + 1} amount`} placeholder={unit ? 'Unit price' : amountPlaceholder ?? '0.00'} align="right" value={l.amount} onChange={(v) => set(l.id, { amount: v })} />
          <button
            type="button"
            aria-label={`Remove line ${i + 1}`}
            disabled={lines.length === 1}
            onClick={() => onChange(lines.filter((x) => x.id !== l.id))}
            className="grid size-8 place-items-center rounded-control text-ink-3 hover:text-bad disabled:opacity-30"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
        {/* A cell is too small to say why it was refused: its line does, under it (docs/adr/0044). */}
        <MarkNote names={['desc', 'qty', 'amount'].map((cell) => `${name}.${i}.${cell}`)} />
        </div>
      ))}
    </fieldset>
  );
}

/** Where Workspace keeps whether the preview is pinned: one choice for every screen's preview, for as long as Keystone is open. */
const PINNED = 'workspace.pinned';

/**
 * The form on the left, the document it produces on the right; stacked where the screen has no room for both (780px: a
 * window under 1100px with the rail open, or a wider one at a larger display size). Stacked, the one column is as wide as
 * the screen, never as wide as the paper, so the paper scales down to fit a phone.
 *
 * Side by side, the preview is pinned by default: it stays in view at the right while the form scrolls, and is never
 * taller than the window, so a paper taller than that (a full A4 statement, a two-up voucher in a wide or short window)
 * scrolls inside its own box and its foot can be read without scrolling to the end of the form. That box can be
 * scrolled from the keyboard too. Unpinned, the preview scrolls with the page and shows the whole paper at once.
 *
 * While a field the form wraps in `Fills` has focus, the part of the paper it fills is marked (parts.tsx), and the
 * pinned preview scrolls, at once, to bring that part into view. Leaving the field clears the mark.
 */
export function Workspace({ form, preview, previewTitle, previewNote = 'Updates as you type' }: { form: ReactNode; preview: ReactNode; previewTitle: string; previewNote?: string }) {
  const [pinned, setPinned] = useDraft(PINNED, () => true);
  const [active, setActive] = useState<string | null>(null);
  const fields = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLElement>(null);
  // The part the last field in the form filled. A picker's list opens outside the form, on top of the page, but its
  // focus still comes through the form: while the list is open, the part its field fills stays marked.
  const filled = useRef<string | null>(null);

  const onFocus = (e: FocusEvent) => {
    if (fields.current?.contains(e.target)) filled.current = e.target.closest(`[${FILLS}]`)?.getAttribute(FILLS) ?? null;
    setActive(filled.current);
  };

  useEffect(() => {
    const b = box.current;
    const part = active ? b?.querySelector(`[${MARKS.active}]`) : null;

    // Only a pinned preview that scrolls in its own box: stacked or unpinned, scrolling would take the page, and the
    // field with it, out of view.
    if (!b || !part || b.scrollHeight <= b.clientHeight) return;

    const r = part.getBoundingClientRect();
    const view = b.getBoundingClientRect();

    // In the middle of the box, or its top at the top when it is taller than the box. No smooth scroll: no motion.
    if (r.top < view.top || r.bottom > view.bottom) b.scrollTop += r.top - view.top - Math.max(0, (view.height - r.height) / 2);
  }, [active]);

  return (
    <div className="@container">
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 @min-[780px]:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Takes no room, so the form is still the grid's first column. */}
      <div ref={fields} className="contents" onFocus={onFocus} onBlur={() => setActive(null)}>{form}</div>
      <section
        ref={box}
        aria-label={previewTitle}
        // A box that scrolls on its own takes focus, so the arrow keys scroll it.
        tabIndex={pinned ? 0 : undefined}
        // The scrollbar's room is kept even when the paper fits, so its coming and going never rescales the paper.
        className={cn(pinned && '@min-[780px]:sticky @min-[780px]:top-4 @min-[780px]:max-h-[calc(var(--window-h)-2rem)] @min-[780px]:overflow-y-auto @min-[780px]:[scrollbar-gutter:stable]')}
      >
        <div className="mb-2 flex items-center justify-between gap-3">
          <SectionLabel>{previewTitle}</SectionLabel>
          <span className="ml-auto text-xs text-ink-2">{previewNote}</span>
          {/* Pinning only means something side by side; stacked, the preview is under the form either way. */}
          <Tip text={pinned ? 'Pinned: stays in view while the form scrolls' : 'Not pinned: scrolls with the page'}>
            <Button
              size="sm"
              kind="quiet"
              aria-pressed={pinned}
              onClick={() => setPinned(!pinned)}
              className={cn('hidden @min-[780px]:inline-flex', pinned ? 'bg-ink/8 text-ink' : 'text-ink-2')}
            >
              <Pin size={14} aria-hidden="true" />
              Pin preview
            </Button>
          </Tip>
        </div>
        <ActivePart.Provider value={active}>{preview}</ActivePart.Provider>
      </section>
    </div>
    </div>
  );
}

/**
 * Print and Export PDF for the paper beside a form, at the left of its save row. `file` is the PDF's name. The same
 * element is the preview, the print and the PDF.
 */
export function PaperActions({ paper, file }: { paper: RefObject<HTMLElement | null>; file: string }) {
  const { files, notify } = useKeystone();
  const pdf = () => paper.current && savePdf(paper.current, file, files).then((n) => n && notify(`Saved ${n}.`), (e) => notify(String(e), 'error'));

  return (
    <div className="mr-auto -ml-2.5 flex">
      <Button kind="quiet" className="px-2.5" onClick={() => paper.current && printElement(paper.current)}>Print</Button>
      <Button kind="quiet" className="px-2.5" onClick={pdf}>Export PDF</Button>
    </div>
  );
}

/** What Enter moves through in a form: the boxes and lists a person fills in, not its buttons. */
const ENTERED = 'input:not([type="hidden"], [aria-hidden="true"], :disabled, [readonly]), textarea:not(:disabled), [role="combobox"]:not(input, :disabled)';

/**
 * Enter in a one-line box moves to the next one. A form here issues a numbered paper, so only its Save button and
 * ⌘/Ctrl+S save it; a long text box and a line of charges keep what Enter does in them.
 */
function nextOnEnter(e: KeyEvent<HTMLElement>) {
  if (e.key !== 'Enter' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return;

  if (!(e.target instanceof HTMLInputElement) || ['checkbox', 'radio', 'submit', 'button', 'file'].includes(e.target.type)) return;
  e.preventDefault();
  const boxes = [...e.currentTarget.querySelectorAll<HTMLElement>(ENTERED)];

  boxes[boxes.indexOf(e.target) + 1]?.focus();
}

/**
 * A form card: its heading, the fields, and the save row, which stays at the foot of the window while a long form
 * scrolls. ⌘/Ctrl+S saves. The refusal, when there is one, is written next to the save button as well as in a toast. A
 * refusal that names fields (a refused run's outcome) also marks them until each is edited, and the first takes the
 * focus (FieldMarks).
 */
export function FormCard({
  id, eyebrow, title, panels, children, actions, onSubmit, error, holds, last,
}: {
  id?: string; eyebrow?: string; title: string;
  /** Its fields come in cards of their own (`Panel`), under the screen's title: `title` then only names the form. */
  panels?: boolean; children: ReactNode; actions: ReactNode; onSubmit: () => void; error?: Refusal | null;
  /** The saved record the form holds, if any: the form says so when someone else changes it meanwhile (docs/adr/0049). */
  holds?: HeldRecord;
  /** The record just saved, now that the form is blank for the next one: its number, and the way back to it to print. */
  last?: { no: string; open: () => void } | null;
}) {
  const said = useId();
  const sentence = error?.error;
  const elsewhere = useChangedElsewhere(holds);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); onSubmit(); }
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [onSubmit]);

  const form = { id, 'aria-label': title, onKeyDown: nextOnEnter, onSubmit: (e: FormEvent) => { e.preventDefault(); onSubmit(); } };

  const inside = (
    <>
      {!panels && (
        <div>
          <h2 className="m-0 text-base font-semibold">{title}</h2>
          <p className="eyebrow m-0">{eyebrow}</p>
        </div>
      )}
      <FieldMarks refusal={error} describedBy={said}>{children}</FieldMarks>
      {/* By the save button, where it is read before saving over their change. */}
      {elsewhere && <p role="status" className="m-0 rounded-control bg-warn-soft px-3 py-2 text-[13px] text-pretty text-warn">{elsewhere}</p>}
      {/* Pinned from a tablet up; on a phone it would take too much of the screen, and the keyboard is over it. */}
      <div
        data-pinned-bar=""
        className={cn(
          'flex flex-wrap items-center justify-end gap-2 px-3.5 py-3 sm:px-[18px] md:sticky md:bottom-0 md:z-10',
          panels ? 'plane rounded-card' : '-mx-3.5 mt-0.5 -mb-3.5 rounded-b-card border-t border-line bg-surface sm:-mx-[18px] sm:-mb-[18px]',
        )}
      >
        {last && !sentence && (
          <p className="m-0 flex basis-full flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px] text-ink-2">
            <span><b className="font-semibold text-ink tabular-nums">{last.no}</b> is saved. The form is ready for the next one.</span>
            <Button size="sm" onClick={last.open}>Open it to print</Button>
          </p>
        )}
        {sentence && <p id={said} role="alert" className="m-0 basis-full text-[13px] text-pretty text-bad">{sentence}</p>}
        {actions}
      </div>
    </>
  );

  return panels ? <form {...form} className="flex flex-col gap-4">{inside}</form> : <Panel as="form" {...form} className="flex flex-col gap-3.5">{inside}</Panel>;
}

/**
 * A connected system's shortcut: its app's logo, which opens the app, or fetches its installer when the app is not
 * on this computer. Under it, the newer version to install when one is out, asked when it shows and every hour after
 * (docs/adr/0007, 0029, 0035). A group named for the system, so "Update to …" is heard as that app's. Works for any
 * connector.
 */
export function ConnectorShortcut({ connector }: { connector: Connector }) {
  const open = useOpenConnector();
  const update = useConnectorUpdate(connector);
  const [doing, setDoing] = useState<string | null>(null);
  const busy = doing !== null;
  const run = (work: (say: (what: string) => void) => Promise<void>) => { setDoing(''); void work(setDoing).finally(() => setDoing(null)); };

  return (
    <div role="group" aria-label={connector.name} className="flex h-full flex-col">
      <button
        type="button"
        aria-label={`Open ${connector.name}`}
        aria-busy={busy}
        disabled={busy}
        onClick={() => run((say) => open(connector, say))}
        className="flex w-full flex-1 items-center gap-3 rounded-control p-2 text-left transition-colors duration-150 ease-out hover:bg-ink/6 disabled:cursor-progress"
      >
        <img
          src={connector.logo}
          alt=""
          draggable={false}
          className="on-black-tile pointer-events-none size-9 shrink-0 object-contain select-none"
        />
        <span className="min-w-0 text-[13px] leading-snug font-medium text-ink" role={doing ? 'status' : undefined}>{doing || connector.name}</span>
      </button>
      {update && !busy && (
        <button
          type="button"
          onClick={() => run((say) => update.install(say))}
          className="mb-1 ml-[48px] flex items-center gap-1.5 self-start rounded-control px-2 py-0.5 text-xs font-medium text-ink-2 transition-colors duration-150 hover:bg-ink/8 hover:text-ink"
        >
          <span aria-hidden="true" className="size-1.5 rounded-full bg-good-mark" />
          Update to {update.version}
        </button>
      )}
    </div>
  );
}

/** When an entry was saved, as people write it: "2026-10-30 15:20" is "Oct 30, 2026 · 3:20 PM". */
function savedAt(when: string): string {
  const [date, time = ''] = when.split(' ');
  const [h, m] = time.split(':').map(Number);

  return Number.isFinite(h) && Number.isFinite(m) ? `${shortDate(date)} · ${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` : shortDate(date);
}

/** Time, tag and what happened, one entry per line. */
export function Feed({ entries, compact = false }: { entries: LogEntry[]; compact?: boolean }) {
  if (!entries.length) return <EmptyState text="No activity yet." />;

  return (
    <ol className="m-0 list-none p-0">
      {entries.map((e, i) => (
        // On a phone the time goes on a line of its own, over the tag and what happened.
        <li key={`${e.when}-${i}`} className={cn('grid items-baseline gap-x-3 border-t border-line py-2.5 text-[13px]', compact ? 'grid-cols-[46px_minmax(0,1fr)]' : 'grid-cols-[46px_minmax(0,1fr)] sm:grid-cols-[164px_46px_minmax(0,1fr)]', i === 0 && !compact && 'border-t-0')}>
          {!compact && <time className="text-xs text-ink-3 tabular-nums max-sm:col-span-2 max-sm:mb-1">{savedAt(e.when)}</time>}
          <Tag>{e.mod}</Tag>
          <span className="text-pretty [overflow-wrap:anywhere]">
            {e.text}
            {compact && <time className="ml-2 text-xs whitespace-nowrap text-ink-3 tabular-nums">{shortDate(e.when.slice(0, 10))}</time>}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The last choice in a signatory list, for a name not listed. No name is this: names are trimmed and have no "…". */
const OTHER_NAME = 'Other…';

/**
 * A signatory's name, picked from a list or typed under Other…, the same on every document that is signed. Once Company
 * Details keeps signatures, the list is whose they are, as kept, so whoever is picked signs the paper. Before then, and
 * with `anyone`, it is every employee in the directory, the names Company Details keeps, whoever is signed in, and
 * `names` (those the module's own documents were signed by), each once. `value` is shown as saved: a name not listed stays a choice.
 * Other… clears the name and shows a field to type it in.
 */
export function SignatoryPicker({ label, value, onChange, names = [], hint, anyone, name }: {
  label: string; value: string; onChange: (name: string) => void;
  /** How a refusal names this field (KeystoneError's fields). */
  name?: string;
  /** Names the module's own saved documents were signed by. */
  names?: Iterable<string>;
  hint?: string;
  /** List everyone who could sign, not only those with a signature: for picking whose signature to add. */
  anyone?: boolean;
}) {
  const { state, ctx } = useKeystone();
  // The name as last typed under Other…, or null. The field stays while the value is still that name (in any capitals:
  // a voucher keeps them in capitals); a new value from elsewhere, such as the next document, shows in the list again.
  const [typed, setTyped] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const d = companyOf(state);
  const signed = anyone ? [] : signedNames(d);
  const listed = signed.length ? signed : signatoryNames(state, [d.preparedBy, d.checkedBy, d.approvedBy, d.signatory, signerOf(ctx) ?? '', ...names]);
  // A name shows as the choice it matches, whatever its capitals: a voucher keeps names in capitals.
  const match = listed.find((n) => n.toUpperCase() === value.trim().toUpperCase());
  const options = [...(value.trim() && !match ? [value] : []), ...listed];
  // A typed name that is now listed (it was saved on a document) shows as listed once the field is left.
  const typing = typed !== null && typed.toUpperCase() === value.toUpperCase() && (!match || focused);

  const pick = (choice: string) => {
    setTyped(choice === OTHER_NAME ? '' : null);
    onChange(choice === OTHER_NAME ? '' : choice);
  };

  const type = (typedName: string) => {
    setTyped(typedName);
    onChange(typedName);
  };

  return (
    <Field label={label} hint={hint} name={name}>
      <SelectInput
        value={typing ? OTHER_NAME : match ?? value}
        onChange={pick}
        options={[...options, OTHER_NAME].map((n) => ({ value: n, label: n }))}
      />
      {typing && (
        <div onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
          <CellInput capitalize name={name} label={`${label}, name`} placeholder="Type the name" autoFocus value={value} onChange={type} />
        </div>
      )}
    </Field>
  );
}

/**
 * Which of a paper's signatories sign with the e-signature Company Details keeps for them (docs/adr/0061), by the part
 * of the paper each one's line is (`prepared`, `checked`…). The rest leave their line to sign by hand.
 */
export type ESigns = Record<string, boolean>;

/**
 * A form's e-signature ticks, one per signatory (docs/adr/0061): `defaults` until someone ticks or unticks one, then
 * kept while Keystone is open, as a draft is (`useDraft`), so the next paper on the form signs the same way.
 */
export function useESigns(form: string, defaults: ESigns): [ESigns, (part: string, on: boolean) => void] {
  const [ticked, setTicked] = useDraft<ESigns>(`${form}.esigns`, () => ({}));
  const eSigns = { ...defaults, ...ticked };

  return [eSigns, (part, on) => setTicked({ ...ticked, [part]: on })];
}

/**
 * The paper's lookup for `Signatures`' `signed`: the signature Company Details keeps for whoever is on a line whose part
 * is ticked in `eSigns`, else nothing, to sign by hand.
 */
export const eSignedBy = (company: Parameters<typeof signatureOf>[0], eSigns: ESigns) =>
  (who: string, _role?: string, part?: string) => (part && eSigns[part] ? signatureOf(company, who) : undefined);

/**
 * A paper's e-signature ticks, one per signatory (docs/adr/0061), the same on every signed paper: each `lines` entry is
 * the part of the paper the line is, its role as the paper prints it, and who is on it. Ticked, that line prints the
 * signature Company Details keeps for them; unticked, it is left to sign by hand. A ticked name with no signature kept
 * says so. Put it outside a form's locked fieldset: a saved paper is still printed, signed or not, after it locks.
 */
export function ESignChecks({ lines, eSigns, onChange }: {
  lines: [part: string, role: string, who: string][];
  eSigns: ESigns;
  onChange: (part: string, on: boolean) => void;
}) {
  const { state } = useKeystone();
  const company = companyOf(state);

  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
      <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink">E-signatures</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,190px),1fr))] gap-x-4 gap-y-1.5">
      {lines.map(([part, role, who]) => {
        const name = who.trim();
        const missing = !!eSigns[part] && !!name && !signatureOf(company, name);

        return (
          <div key={part} className="flex min-w-0 flex-col">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2">
              <Checkbox checked={!!eSigns[part]} onChange={(on) => onChange(part, on)}><span className="sr-only">E-signature for </span>{role}</Checkbox>
              {name && <span className="text-xs text-ink-2">{name}</span>}
            </div>
            {missing && <p className="m-0 ml-6 text-xs text-warn">None on file, so it is signed by hand.</p>}
          </div>
        );
      })}
      </div>
      <p className="m-0 text-xs text-ink-2">Unticked, a line is left blank to sign by hand. Signatures are kept on Company Details.</p>
    </fieldset>
  );
}

/** The last choice in a bank account list, for an account not kept yet. No account's label is this: each has " · ". */
const OTHERS = 'others';

/** An account typed under Others, before Bank Accounts keeps it. */
type TypedAccount = { bank: string; branch: string; name: string; number: string };

/**
 * A company bank account picked from Bank Accounts (SERVICES.bankAccounts), the same on every form that names one: the
 * bank a check is drawn on, the account a client pays into. `value` is the account as printed ("BPI · 4011 0258 68");
 * one no longer kept, or typed by hand, stays listed as it was saved. The list ends with Others…, a small form whose
 * account is saved to Bank Accounts and picked, so every form after lists it too; Remove… takes the picked one off.
 * `onChange` gets the account's label and the account, or "" when none is left. Nothing without the service.
 */
export function BankAccountPicker({ label, value, onChange, hint, noneHint, after, kept, name }: {
  label: string; value: string; onChange: (label: string, account?: BankAccount) => void;
  /** How a refusal names this field (KeystoneError's fields). */
  name?: string;
  /** Under the list when it has accounts, and when it has none. */
  hint: string; noneHint: string;
  /** Who else lists an account saved here: "every voucher after this one". */
  after: string;
  /** What happens to papers that named a removed account: "Vouchers already saved keep the bank written on them." */
  kept: string;
}) {
  const { state, run } = useKeystone();
  const app = useModuleApp();
  const confirm = useConfirm();
  const banks = app.service(SERVICES.bankAccounts);
  // The account's name starts as the company's: these are its own accounts.
  const blank = (): TypedAccount => ({ bank: '', branch: '', name: companyOf(state).name, number: '' });
  const [adding, setAdding] = useState<TypedAccount | null>(null);
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();

  if (!banks) return null;
  const accounts = banks.accounts(state);
  const labels = accounts.map((a) => banks.label(a));
  const picked = accounts.find((a) => banks.label(a) === value);
  const options = [...(value && !labels.includes(value) ? [value] : []), ...labels, OTHERS];

  const pick = (choice: string) => {
    setError(null);
    setAdding(choice === OTHERS ? blank() : null);

    if (choice !== OTHERS) onChange(choice, accounts.find((a) => banks.label(a) === choice));
  };

  const save = () => {
    if (!adding) return;
    const r = run((s, c) => banks.add(s, adding, c));

    if (!r.ok) return setError(r);
    onChange(banks.label(r.record), r.record);
    setAdding(null);
    setError(null);
  };

  const remove = (id: string) => {
    const r = run((s, c) => banks.remove(s, id, c));

    if (!r.ok) return;
    // The form then names the first account still kept, if any.
    const next = banks.accounts(r.state)[0];

    onChange(next ? banks.label(next) : '', next);
  };

  const field = (key: keyof TypedAccount) => ({ value: adding?.[key] ?? '', onChange: (v: string) => adding && setAdding({ ...adding, [key]: v }) });

  return (
    <div className="flex flex-col gap-2.5">
      <Field label={label} hint={accounts.length ? hint : noneHint} name={name}>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <SelectInput
              value={adding ? OTHERS : value}
              onChange={pick}
              options={options.map((l) => ({ value: l, label: l === OTHERS ? 'Others…' : l }))}
            />
          </div>
          {picked && !adding && (
            <Button
              onClick={() => confirm({
                title: `Remove ${picked.id}?`,
                body: `${banks.label(picked)}, in the name of ${picked.name}, is removed from Bank Accounts and from this list. ${kept}`,
                confirm: 'Remove account',
                danger: true,
                onConfirm: () => remove(picked.id),
              })}
            >
              Remove…
            </Button>
          )}
        </div>
      </Field>
      {adding && (
        // Inside the form that names it, so Enter saves the account here, not the form.
        <div
          role="group"
          aria-label="New bank account"
          className="flex flex-col gap-2.5 rounded-control bg-ink/4 p-3"
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }}
        >
          <FieldMarks refusal={error} describedBy={said}>
            <FieldRow>
              <Field label="Bank name" name="bank"><TextInput autoFocus placeholder="BDO" {...field('bank')} /></Field>
              <Field label="Account number" name="number"><TextInput placeholder="0012 3456 7890" {...field('number')} /></Field>
            </FieldRow>
            <FieldRow>
              <Field label="Account name" hint="As the bank holds it." name="name"><TextInput capitalize {...field('name')} /></Field>
              <Field label="Branch" name="branch"><TextInput placeholder="Optional" {...field('branch')} /></Field>
            </FieldRow>
          </FieldMarks>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {error
              ? <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-[13px] text-pretty text-bad">{error.error}</p>
              : <span className="mr-auto text-[13px] text-pretty text-ink-2">Saved to Bank Accounts, for {after}.</span>}
            {accounts.length > 0 && <Button size="sm" onClick={() => { setAdding(null); setError(null); }}>Cancel</Button>}
            <Button size="sm" onClick={save}>Save account</Button>
          </div>
        </div>
      )}
    </div>
  );
}
