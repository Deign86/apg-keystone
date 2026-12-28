import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox';
import { Menu } from '@base-ui/react/menu';
import { Check, ChevronRight, Minus, MoreHorizontal } from 'lucide-react';
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { TEXT_SCALE, useLook } from './look';
import { MenuList } from './menu';
import { Button, cn } from './primitives';

// A register: a real <table> with gold header capitals, rows on a 45px pitch split by
// 1px lines, figures right-aligned in tabular digits, one status per row and one menu
// at the far right. Clicking a row (or Enter on it) opens the record. A register that takes actions on several rows at
// once has a box at the end of each row, before its menu, and one over them all (at the end, so a row is still named
// by what it holds first); with any ticked, a bar at the foot of the window names how many
// and offers the actions for them. The row open elsewhere on the screen (in the form beside it) is marked, as the rail
// marks its screen, with a gold line at its edge. A long register shows a page of rows at a time, with Previous and
// Next under it.
//
// The table always fits what it is in. Too narrow for every column, it leaves out the `detail` ones; narrower still, it
// scrolls in its own box with the boxes to tick and the ⋯ menus held at its edge; and on a phone each row stacks into two
// or three lines (`Column.stack`), so the amount, the status and the menu are always on view.

/** Where a column goes in a row stacked for a phone: see `Column.stack`. */
export type StackPlace = 'lead' | 'title' | 'figure' | 'status' | 'more' | 'none';

export interface Column<T> {
  key: string;
  header: string;
  /** Fixed width in px; leave out for the identity column, which takes the spare width. */
  width?: number;
  align?: 'left' | 'right';
  /**
   * A breakdown the table can do without, such as the parts of a total shown beside it. Left out while the table is
   * too narrow to show every column whole, so the figures that stay are never cut short; show it elsewhere too.
   */
  detail?: boolean;
  /** Its heading may take two lines, for a narrow column with a long name ("Medical certificate"). */
  wrapHeader?: boolean;
  /**
   * Where it goes in a row stacked for a phone: `lead` (first line, left) and `figure` (first line, right), `title`
   * (the second line), `status` and `more` (the third line, each of the `more` after its heading), or `none`. Worked
   * out when not given: the first column leads, the identity column is the title, the last right-aligned one the figure,
   * the one keyed `status` the status, and the rest are `more`, but for the `detail` ones, which are left out.
   */
  stack?: StackPlace;
  cell: (row: T) => ReactNode;
}

/** What an identity column (one with no width) needs before a table counts as wide enough for every column: a name. */
const IDENTITY_ROOM = 160;

/** The ⋯ menu's column. */
const MENU_WIDTH = 40;

/** The menu's column as drawn, wider where its button takes a finger (styles.css): what sticks beside it starts there. */
const MENU_COLUMN = 'var(--menu-column)';

/** Narrower than this (a phone), a table with no room for its columns stacks each row instead of scrolling sideways. */
const STACK_UNDER = 560;

/** How a table lays out its columns in the room it has. */
type Fit = 'all' | 'main' | 'scroll' | 'stack';

/**
 * How the box's table lays out, measured again whenever the box changes size: every column (`all` px needed), all but
 * the `detail` ones (`main` px), those scrolling sideways, or stacked. Until the box has a width (a hidden screen, or
 * no layout at all), every column counts as fitting.
 */
function useFit(all: number, main: number) {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<Fit>('all');

  useLayoutEffect(() => {
    const b = box.current;

    if (!b) return;

    const measure = () => {
      const w = b.clientWidth;

      if (w) setFit(w >= all ? 'all' : w >= main ? 'main' : w < STACK_UNDER ? 'stack' : 'scroll');
    };

    const watch = new ResizeObserver(measure);
    watch.observe(b);
    measure();

    return () => watch.disconnect();
  }, [all, main]);

  return [box, fit] as const;
}

/** The columns by where each goes in a stacked row (`Column.stack`). */
export function stackOf<T>(columns: readonly Column<T>[]): Record<StackPlace, Column<T>[]> {
  const identity = columns.find((c) => c.width === undefined);
  const figure = [...columns].reverse().find((c) => c.align === 'right' && c.key !== 'status' && !c.detail && !c.stack);
  const out: Record<StackPlace, Column<T>[]> = { lead: [], title: [], figure: [], status: [], more: [], none: [] };

  for (const c of columns) {
    const place = c.stack ?? (c.detail ? 'none' : c === identity ? 'title' : c.key === 'status' ? 'status' : c === figure ? 'figure' : c === columns[0] ? 'lead' : 'more');

    out[place].push(c);
  }

  return out;
}

/** The cells held at the table's edge while it scrolls sideways: opaque, so the columns pass under them. */
const HELD = 'sticky z-1 bg-surface group-hover/row:bg-surface-2 group-aria-[current]/row:bg-surface-2';

/**
 * Rows that belong together, such as vouchers to the same payee. Two or more of a kind fold into one row that opens to
 * show them; a row alone stays a row. The kinds keep the order their first rows have.
 */
export interface RowGroup<T> {
  /** Rows with the same key fold together. */
  key: (row: T) => string;
  /** The folded row's name, for screen readers and the box that ticks the group: "MERALCO, 3 vouchers". */
  label: (rows: T[]) => string;
  /** What the folded row shows, across the columns. */
  summary: (rows: T[]) => ReactNode;
  /** What it shows in the columns at the end, by their keys (a total under Amount), lined up with the rows' own. */
  cells?: Record<string, (rows: T[]) => ReactNode>;
}

/** A row of the register, or a fold of rows that share a group. */
type Entry<T> = { key: string; rows: T[]; folded: boolean };

/** The rows as entries: in a group, two or more of a kind are one fold, at the place of the first. */
export function entriesOf<T>(rows: T[], rowKey: (row: T) => string, group?: Pick<RowGroup<T>, 'key'>): Entry<T>[] {
  if (!group) return rows.map((r) => ({ key: rowKey(r), rows: [r], folded: false }));
  const kinds = new Map<string, T[]>();

  for (const r of rows) {
    const k = group.key(r);
    const kind = kinds.get(k);

    if (kind) kind.push(r);
    else kinds.set(k, [r]);
  }

  return [...kinds].map(([k, rs]) => (rs.length > 1 ? { key: `group:${k}`, rows: rs, folded: true } : { key: rowKey(rs[0]), rows: rs, folded: false }));
}

export interface RowAction {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
}

/** A box to tick, named for screen readers, that never opens the row it sits in. */
function Tick({ checked, mixed, label, onChange }: { checked: boolean; mixed?: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <BaseCheckbox.Root
      checked={checked}
      indeterminate={mixed}
      onCheckedChange={(v) => onChange(v)}
      aria-label={label}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      className="grid size-4 shrink-0 cursor-pointer place-items-center rounded-inner border border-line-bright bg-input data-[checked]:border-gold data-[checked]:bg-gold data-[indeterminate]:border-gold data-[indeterminate]:bg-gold"
    >
      <BaseCheckbox.Indicator className="text-gold-ink">
        {mixed ? <Minus size={11} className="stroke-[3.5]" aria-hidden="true" /> : <Check size={11} className="stroke-[3.5]" aria-hidden="true" />}
      </BaseCheckbox.Indicator>
    </BaseCheckbox.Root>
  );
}

/** The box column. */
const TICK_WIDTH = 36;

/**
 * Page `page` (counted from 0, kept within the pages there are) of `total` rows, `size` to a page: which page it is,
 * how many there are, and the rows it shows, from `first` up to but not including `end`.
 */
export function pageOf(total: number, size: number, page: number) {
  const pages = Math.max(1, Math.ceil(total / size));
  const at = Math.min(Math.max(0, page), pages - 1);

  return { page: at, pages, first: at * size, end: Math.min(total, (at + 1) * size) };
}

/** Previous or Next under a register. Kept in the tab order at either end, so a press there never loses focus. */
function PageButton({ children, off, onPress }: { children: ReactNode; off: boolean; onPress: () => void }) {
  return (
    <Button size="sm" aria-disabled={off || undefined} onClick={() => { if (!off) onPress(); }} className="aria-disabled:pointer-events-none aria-disabled:opacity-40">
      {children}
    </Button>
  );
}

/** Previous and Next under a long list, with which of its entries are on view. */
export function Pager({ label, at, total, onPage }: { label: string; at: ReturnType<typeof pageOf>; total: number; onPage: (page: number) => void }) {
  return (
    <nav aria-label={`${label}, pages`} className="flex items-center justify-end gap-2 border-t border-line pt-3">
      <span aria-live="polite" className="mr-auto text-xs text-ink-2 tabular-nums">{at.first + 1}–{at.end} of {total}</span>
      <PageButton off={at.page === 0} onPress={() => onPage(at.page - 1)}>Previous</PageButton>
      <PageButton off={at.page === at.pages - 1} onPress={() => onPage(at.page + 1)}>Next</PageButton>
    </nav>
  );
}

export function Register<T>({
  label, columns, rows, rowKey, rowLabel = rowKey, onOpen, opens = () => true, actions, bulk, selectFirst, empty, caption, current, paged = false, pageSize: fixed, group,
}: {
  label: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** How a row is named to a screen reader ("Actions for …"), when its key means nothing to a person. Its key by default. */
  rowLabel?: (row: T) => string;
  onOpen?: (row: T) => void;
  /** Whether a row can be opened, when some cannot (a day still to come). All can by default. */
  opens?: (row: T) => boolean;
  /** The row's ⋯ menu. A row with none gets no menu. */
  actions?: (row: T) => RowAction[];
  /**
   * The actions on the rows ticked, shown in a bar at the foot of the table, and of the window, while any are. Given, each row gets a box to tick. `clear`
   * unticks them all: call it once an action is done (not when it is cancelled), so the rows stay ticked to try again.
   */
  bulk?: (selected: T[], clear: () => void) => RowAction[];
  /** The boxes stay out of the way until Select is pressed, on a wide screen too: for a short list seldom acted on in bulk. */
  selectFirst?: boolean;
  empty: ReactNode;
  caption?: string;
  /** The key of the row open elsewhere on the screen, such as in the form beside the register: marked, and announced as current. */
  current?: string;
  /** For a register that grows with use: a page of rows at a time, as many as chosen on this device, with Previous and Next under it. */
  paged?: boolean;
  /** As `paged`, but always this many rows. */
  pageSize?: number;
  /** Given, rows of the same kind fold into one that opens to show them; a page then counts folds, not the rows in them. */
  group?: RowGroup<T>;
}) {
  const look = useLook();
  const pageSize = fixed ?? (paged ? Number(look.rows) : undefined);
  // Larger words need wider columns; smaller ones leave them as they are.
  const wider = Math.max(1, TEXT_SCALE[look.text]);
  const main = columns.filter((c) => !c.detail);
  const widthOf = (cs: Column<T>[]) => cs.reduce((sum, c) => sum + (c.width ?? IDENTITY_ROOM) * wider, (actions ? MENU_WIDTH : 0) + (bulk ? TICK_WIDTH : 0));
  const [box, fit] = useFit(widthOf(columns), widthOf(main));
  const stacked = fit === 'stack';
  const held = fit === 'scroll';
  const shown = fit === 'all' ? columns : main;
  const places = stackOf(columns);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set());
  // Only rows still in the register count: one deleted or filtered away drops out of the selection.
  const selected = bulk ? rows.filter((r) => ticked.has(rowKey(r))) : [];
  // On a phone the boxes stay out of the way until someone chooses to select; then a press on a row ticks it. Rows ticked
  // before the register was stacked (a tablet turned on its side) keep theirs.
  const [chose, setChose] = useState(false);
  const asked = stacked || !!selectFirst;

  // With no rows left there is nothing to choose, and no Done to end it with.
  if (chose && rows.length === 0) setChose(false);
  const choosing = chose || selected.length > 0;
  const ticking = !!bulk && (!asked || choosing);
  const clear = () => { setTicked(new Set()); setChose(false); };

  const entries = entriesOf(rows, rowKey, group);

  // A row opened from elsewhere (Home, Overview, another page) is brought into view: its page is shown, and the fold it is
  // in opened, when the register opens with it current, and whenever it becomes current.
  const entryWith = (key: string | undefined) => (key === undefined ? -1 : entries.findIndex((e) => e.rows.some((r) => rowKey(r) === key)));

  const pageWith = (key: string | undefined) => {
    const i = entryWith(key);

    return i >= 0 && pageSize ? Math.floor(i / pageSize) : null;
  };

  const foldWith = (key: string | undefined) => {
    const e = entries[entryWith(key)];

    return e?.folded ? e.key : null;
  };

  const [opened, setOpened] = useState<ReadonlySet<string>>(() => {
    const f = foldWith(current);

    return new Set(f ? [f] : []);
  });

  const unfold = (key: string, on: boolean) => setOpened((prev) => {
    const next = new Set(prev);

    if (on) next.add(key);
    else next.delete(key);

    return next;
  });

  const [page, setPage] = useState(() => pageWith(current) ?? 0);
  const [seen, setSeen] = useState(current);

  if (current !== seen) {
    setSeen(current);
    const p = pageWith(current);
    const f = foldWith(current);

    if (p !== null) setPage(p);

    if (f && !opened.has(f)) setOpened(new Set([...opened, f]));
  }

  const long = pageSize !== undefined && entries.length > pageSize;
  const at = pageOf(entries.length, pageSize ?? Math.max(1, entries.length), page);

  const shownEntries = long ? entries.slice(at.first, at.end) : entries;
  const visible = shownEntries.flatMap((e) => e.rows);
  // The box over the rows ticks those on view: the page shown, or every row when there is one page.
  const all = visible.length > 0 && visible.every((r) => ticked.has(rowKey(r)));
  const some = visible.some((r) => ticked.has(rowKey(r)));

  const tick = (keys: string[], on: boolean) => setTicked((prev) => {
    const next = new Set(prev);

    for (const key of keys) {
      if (on) next.add(key);
      else next.delete(key);
    }

    return next;
  });

  const bulkActions = bulk && selected.length ? bulk(selected, clear) : [];

  /** The columns in one place of a stacked row, one after the other. */
  const placed = (place: StackPlace, r: T) => places[place].map((c) => <Fragment key={c.key}>{c.cell(r)} </Fragment>);

  /** A row's columns stacked for a phone: its number and figure, then who or what it is, then its status and the rest. */
  const led = places.lead.length > 0;

  const stack = (r: T) => (
    <>
      <span className="flex items-baseline justify-between gap-3">
        <span className={cn('min-w-0', led ? 'truncate' : 'break-words')}>{placed(led ? 'lead' : 'title', r)}</span>
        <span className="shrink-0 text-right tabular-nums">{placed('figure', r)}</span>
      </span>
      {led && <span className="mt-0.5 block break-words">{placed('title', r)}</span>}
      {places.status.length + places.more.length > 0 && (
        <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {places.status.length > 0 && <span className="flex flex-wrap items-center gap-1.5">{placed('status', r)}</span>}
          {places.more.map((c) => <span key={c.key} className="inline-flex min-w-0 items-baseline gap-1"><span className="shrink-0 text-ink-3">{c.header}</span> <span className="min-w-0">{c.cell(r)}</span></span>)}
        </span>
      )}
    </>
  );

  /** The box to tick, taking a click anywhere in its cell: beside the box is never the row it would open. */
  const tickCell = (keys: string[], on: boolean, mixed: boolean, name: string) => (
    <td
      className={cn('cursor-pointer pl-3', held && cn(HELD, 'border-l border-line'))}
      style={held ? { right: actions ? MENU_COLUMN : 0 } : undefined}
      onClick={(e) => { e.stopPropagation();

 if (e.target === e.currentTarget) tick(keys, !on); }}
    >
      <Tick checked={on} mixed={mixed} label={name} onChange={(v) => tick(keys, v)} />
    </td>
  );

  /** One record's row; `inFold` sets it in under the fold it is in. */
  const row = (r: T, inFold: boolean) => {
    const key = rowKey(r);
    const open = key === current;
    const openRow = asked && ticking ? () => { setChose(true); tick([key], !ticked.has(key)); } : onOpen && opens(r) ? onOpen : undefined;
    const mark = open && <span aria-hidden="true" className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-gold" />;

    return (
      <tr
        key={key}
        tabIndex={openRow ? 0 : undefined}
        aria-current={open || undefined}
        onClick={openRow ? () => openRow(r) : undefined}
        onKeyDown={openRow ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) openRow(r); } : undefined}
        className={cn('group/row border-t border-line', openRow && 'cursor-pointer hover:bg-surface-2 focus-visible:bg-surface-2', open && 'bg-surface-2', ticked.has(key) && 'bg-gold-tint')}
      >
        {stacked ? <td className={cn('relative max-w-0 px-2.5 py-2.5', inFold && 'pl-5')}>{mark}{stack(r)}</td> : shown.map((c, i) => (
          <td key={c.key} className={cn('h-[45px] max-w-0 truncate px-2.5 py-0.5', c.align === 'right' && 'text-right tabular-nums', i === 0 && 'relative', i === 0 && inFold && 'pl-5')}>
            {i === 0 && mark}
            {c.cell(r)}
          </td>
        ))}
        {ticking && tickCell([key], ticked.has(key), false, `Select ${rowLabel(r)}`)}
        {actions && (
          <td className={cn('px-1 text-right', held && cn(HELD, 'right-0', !bulk && 'border-l border-line'))} onClick={(e) => e.stopPropagation()}>
            {actions(r).length > 0 && <RowMenu label={`Actions for ${rowLabel(r)}`} actions={actions(r)} />}
          </td>
        )}
      </tr>
    );
  };

  /** What can be done to the rows ticked. It stays at the foot of the window however long the register is, and never moves the rows. */
  const bar = selected.length > 0 && (
    <div role="toolbar" data-pinned-bar="" aria-label={`${label}: selected`} className="sticky bottom-3 z-10 mt-2 flex flex-wrap items-center gap-2 rounded-control bg-surface-3 px-3 py-2 shadow-[0_12px_32px_-8px_rgb(0_0_0/0.7)]">
      <span className="mr-auto text-[13px] font-semibold text-gold-bright tabular-nums" aria-live="polite">{selected.length} selected</span>
      {bulkActions.map((a) => (
        <button
          key={a.label}
          type="button"
          disabled={a.disabled}
          onClick={a.onSelect}
          className={cn(
            'h-7 rounded-control px-2.5 text-[13px] font-semibold whitespace-nowrap disabled:pointer-events-none disabled:opacity-40',
            a.danger ? 'bg-bad-soft text-bad hover:bg-bad-mark/28' : 'bg-ink/8 text-ink hover:bg-ink/14',
          )}
        >
          {a.label}
        </button>
      ))}
      <button type="button" onClick={clear} className="h-7 rounded-control px-2.5 text-[13px] text-ink-2 hover:text-ink">Clear</button>
    </div>
  );

  // A fold's name spans the columns up to the first it has a cell for; the rest line up with the rows' own.
  const foldAt = group?.cells ? shown.findIndex((c) => group.cells && c.key in group.cells) : -1;
  const foldSpan = stacked || foldAt < 1 ? shown.length : foldAt;

  return (
    // A cell is inset 10px so a row's tint has room around its words; the table reaches out by as much, so the words line up with the card's own.
    <div className="-mx-2.5 min-w-0">
    {asked && bulk && rows.length > 0 && (
      <div className="flex justify-end">
        <Button size="sm" kind="quiet" aria-label={`${choosing ? 'Done selecting' : 'Select'} in ${label}`} onClick={() => (choosing ? clear() : setChose(true))}>{choosing ? 'Done' : 'Select'}</Button>
      </div>
    )}
    {/* Relative, so the screen-reader-only caption and header scroll with the table instead of widening a phone's page. */}
    <div ref={box} className="relative overflow-x-auto">
      {/* Never narrower than its columns need, but on a phone, where each row stacks. */}
      <table className="w-full border-collapse text-[13px]" style={stacked ? undefined : { minWidth: widthOf(shown) }} aria-label={label}>
        {caption && <caption className="sr-only">{caption}</caption>}
        <colgroup>
          {stacked ? <col /> : shown.map((c) => <col key={c.key} style={c.width ? { width: c.width * wider } : undefined} />)}
          {ticking && <col data-tick-col="" style={{ width: TICK_WIDTH }} />}
          {actions && <col style={{ width: MENU_COLUMN }} />}
        </colgroup>
        <thead className={cn(stacked && !ticking && 'sr-only')}>
          <tr>
            {stacked ? <th scope="col" className="px-2.5 text-left text-xs font-normal text-ink-3"><span className={cn(!ticking && 'sr-only')}>{ticking ? 'Tick to act on several' : label}</span></th> : shown.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={cn('h-8 px-2.5 text-xs font-medium text-ink-3', c.wrapHeader ? 'py-1.5 leading-tight' : 'whitespace-nowrap', c.align === 'right' ? 'text-right' : 'text-left')}
              >
                {c.header}
              </th>
            ))}
            {ticking && (
              <th scope="col" className={cn('pl-3', held && 'sticky border-l border-line bg-surface')} style={held ? { right: actions ? MENU_COLUMN : 0 } : undefined}>
                {rows.length > 0 && <Tick checked={all} mixed={!all && some} label={long ? `Select every row on this page of ${label}` : `Select every row in ${label}`} onChange={(on) => tick(visible.map(rowKey), on)} />}
              </th>
            )}
            {actions && <th scope="col" className={cn(held && 'sticky right-0 bg-surface', held && !bulk && 'border-l border-line')}><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody className={cn(stacked && !bulk && '[&>tr:first-child]:border-t-0')}>
          {shownEntries.map((e) => {
            if (!e.folded || !group) return row(e.rows[0], false);
            const isOpen = opened.has(e.key);
            const keys = e.rows.map(rowKey);
            const allOn = keys.every((k) => ticked.has(k));
            const anyOn = keys.some((k) => ticked.has(k));

            return (
              <Fragment key={e.key}>
                <tr className={cn('group/row border-t border-line', allOn && 'bg-gold-tint')}>
                  <td colSpan={stacked ? 1 : foldSpan} className="h-[45px] max-w-0 p-0">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => unfold(e.key, !isOpen)}
                      className="flex min-h-[45px] w-full min-w-0 items-center gap-1.5 px-2.5 py-1 text-left group-hover/row:bg-surface-2 focus-visible:bg-surface-2"
                    >
                      <ChevronRight size={16} aria-hidden="true" className={cn('shrink-0 text-ink-2 transition-transform duration-150', isOpen && 'rotate-90')} />
                      <span className="sr-only">{group.label(e.rows)}</span>
                      <span aria-hidden="true" className="flex min-w-0 flex-1 items-center gap-x-3 gap-y-1 max-sm:flex-wrap">
                        {group.summary(e.rows)}
                        {stacked && group.cells && <span className="ml-auto flex items-center gap-2">{Object.entries(group.cells).map(([k, cell]) => <Fragment key={k}>{cell(e.rows)}</Fragment>)}</span>}
                      </span>
                    </button>
                  </td>
                  {!stacked && shown.slice(foldSpan).map((c) => (
                    <td key={c.key} onClick={() => unfold(e.key, !isOpen)} className={cn('cursor-pointer px-2.5 group-hover/row:bg-surface-2', c.align === 'right' && 'text-right tabular-nums')}>{group.cells?.[c.key]?.(e.rows)}</td>
                  ))}
                  {ticking && tickCell(keys, allOn, !allOn && anyOn, `Select ${group.label(e.rows)}`)}
                  {actions && <td className={cn(held && cn(HELD, 'right-0'))} />}
                </tr>
                {isOpen && e.rows.map((r) => row(r, true))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
      {rows.length === 0 && <div className="px-2.5">{empty}</div>}
      {bar}
      {long && <div className="px-2.5"><Pager label={label} at={at} total={entries.length} onPage={setPage} /></div>}
    </div>
  );
}

export function RowMenu({ label, actions }: { label: string; actions: RowAction[] }) {
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={label}
        className="grid size-8 place-items-center rounded-control text-ink-3 hover:bg-surface-2 hover:text-gold-bright data-[popup-open]:text-gold-bright"
      >
        <MoreHorizontal size={16} aria-hidden="true" />
      </Menu.Trigger>
      <MenuList actions={actions} />
    </Menu.Root>
  );
}
