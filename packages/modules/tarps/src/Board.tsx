import { Button, cn, FilterBar, FilterChips, RowMenu, StatusPill, type RowAction } from '@keystone/ui';
import { Phone } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { count, shortDate } from '@keystone/core';
import { useKeystone } from '@keystone/kit';
import { CardPhoto } from './Picture';
import {
  boardOf, columnEmpty, columnLabel, columnOf, COLUMNS, columnTone, digitsOf, isDue, lastCallText, matchesOf, moveOf, numbersToCall, offerText, titleOf,
  type Column, type Tarp,
} from './rules';

/** How many cards a column shows before it is asked for more. */
const AT_FIRST = 30;

interface CardProps {
  tarp: Tarp;
  held: boolean;
  onHold: (held: boolean) => void;
  onOpen: () => void;
  onMove: (to: Column) => void;
  actions: RowAction[];
}

/** One tarp: its photo, where and what it is, and the number to call. Dragged to another column, or moved from its menu. */
function Card({ tarp: t, held, onHold, onOpen, onMove, actions }: CardProps) {
  const { ctx } = useKeystone();
  const [number] = numbersToCall(t);
  const photo = t.photos.find((p) => p.path)?.path;
  const matches = matchesOf(t).length;
  const what = [offerText(t.offer), t.place && t.property, t.contact].filter(Boolean).join(' · ');

  const moves = COLUMNS.flatMap((to): RowAction[] => {
    const move = moveOf(t, to);

    return !move || move.by === 'no' ? [] : [{ label: `Move to ${columnLabel(to)}${move.by.startsWith('undo') ? '' : '…'}`, onSelect: () => onMove(to) }];
  });

  return (
    // A press anywhere on the card opens it, as its name, a button, does from the keyboard.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <article
      aria-label={`${t.no}, ${titleOf(t)}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', t.no);
        onHold(true);
      }}
      onDragEnd={() => onHold(false)}
      onClick={onOpen}
      className={cn('cursor-pointer rounded-control bg-surface-2 transition-colors duration-150 hover:bg-surface-3 active:cursor-grabbing', held && 'opacity-40')}
    >
      {photo && <CardPhoto path={photo} label={`Photo of ${t.no}`} />}
      <div className="flex flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(); }} className="min-w-0 flex-1 text-left">
            <span className="line-clamp-3 text-[13px] font-semibold text-pretty text-ink">{titleOf(t)}</span>
          </button>
          {/* The menu's own presses are not presses on the card, wherever its list is drawn. */}
          {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
          <span className="-mt-1.5 -mr-1.5 shrink-0" onClick={(e) => e.stopPropagation()}><RowMenu label={`Actions for ${t.no}, ${titleOf(t)}`} actions={[...moves, ...actions]} /></span>
        </div>
        {what && <p className="m-0 line-clamp-2 text-xs text-ink-2">{what}</p>}
        {matches > 0 && !t.listing && <p className="m-0 text-xs font-semibold text-gold-bright">{count(matches, 'listing')} in List-It</p>}
        {t.listing?.kind === 'had' && <p className="m-0 text-xs text-ink-2">Already listed</p>}
        {t.calls.length > 0 && <p className={cn('m-0 text-xs', isDue(t, ctx) ? 'font-semibold text-warn' : 'text-ink-2')}>{lastCallText(t)}</p>}
        {number && !t.listing && (
          <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-2 tabular-nums">
            <a
              href={`tel:${digitsOf(number)}`} aria-label={`Call ${number}`} draggable={false} onClick={(e) => e.stopPropagation()}
              className="inline-flex h-8 items-center gap-2 rounded-control bg-ink/8 px-2 font-semibold text-ink hover:bg-ink/14"
            >
              <Phone size={16} aria-hidden="true" />{number}
            </a>
            {t.numbers.length > 1 && <span>+{t.numbers.length - 1}</span>}
          </p>
        )}
        <p className="m-0 flex flex-wrap justify-between gap-x-2 text-xs whitespace-nowrap text-ink-2 tabular-nums"><span>{t.no}</span><span>{shortDate(t.taken ?? t.date)}</span></p>
      </div>
    </article>
  );
}

/**
 * The tarps as cards, in a column for each place one can stand, to drag from one to the next. Where there is no room for
 * columns side by side (a phone, a narrow window) it shows one at a time, picked above it, and a card moves from its menu.
 */
export function Board({ tarps, column, onColumn, onOpen, onMove, actions, search, empty }: {
  tarps: Tarp[];
  column: Column;
  onColumn: (c: Column) => void;
  onOpen: (t: Tarp) => void;
  onMove: (t: Tarp, to: Column) => void;
  actions: (t: Tarp) => RowAction[];
  search: ReactNode;
  /** What an empty column says, when it is not simply empty. */
  empty?: string;
}) {
  const [held, setHeld] = useState<string | null>(null);
  const [over, setOver] = useState<Column | null>(null);
  const [more, setMore] = useState<Partial<Record<Column, number>>>({});
  const board = boardOf(tarps);
  const holding = tarps.find((t) => t.no === held);

  const letGo = () => { setHeld(null); setOver(null); };

  return (
    <div className="@container">
      <FilterBar chips={<div className="min-w-0 @min-[900px]:hidden"><FilterChips<Column> label="Show" value={column} onChange={onColumn} options={COLUMNS.map((c) => ({ value: c, label: columnLabel(c), count: board[c].length }))} /></div>}>
        {search}
      </FilterBar>
      <div className="@min-[900px]:-mx-2 @min-[900px]:overflow-x-auto @min-[900px]:px-2 @min-[900px]:pb-2">
        <div className="@min-[900px]:grid @min-[900px]:h-[max(440px,calc(var(--window-h)-200px))] @min-[900px]:grid-cols-[repeat(6,minmax(180px,1fr))] @min-[900px]:gap-3">
          {COLUMNS.map((c) => {
            const cards = board[c];
            const shown = more[c] ?? AT_FIRST;
            const can = holding && columnOf(holding) !== c && moveOf(holding, c)?.by !== 'no';

            return (
              <section
                key={c}
                aria-label={columnLabel(c)}
                onDragOver={(e) => {
                  if (!holding) return;
                  e.preventDefault();
                  setOver(c);
                }}
                onDragLeave={(e) => { if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setOver(null); }}
                onDrop={(e) => {
                  e.preventDefault();
                  letGo();

                  if (holding) onMove(holding, c);
                }}
                className={cn(
                  'min-h-0 flex-col @min-[900px]:bg-surface @min-[900px]:flex @min-[900px]:rounded-card', c === column ? 'flex' : 'hidden',
                  holding && !can && columnOf(holding) !== c && 'opacity-50', can && over === c && 'outline-2 -outline-offset-2 outline-gold',
                )}
              >
                <h2 className="m-0 hidden items-center justify-between gap-2 px-3 pt-3 pb-2 @min-[900px]:flex">
                  <StatusPill status={columnLabel(c)} tone={columnTone(c)} />
                  <span className="rounded-full bg-ink/10 px-1.5 text-xs font-bold text-ink tabular-nums">{cards.length}</span>
                </h2>
                {cards.length ? (
                  <ul aria-label={`${columnLabel(c)} leads`} className="m-0 grid min-h-0 list-none content-start gap-3 p-0 @min-[560px]:grid-cols-2 @min-[900px]:flex-1 @min-[900px]:grid-cols-1 @min-[900px]:gap-2 @min-[900px]:overflow-y-auto @min-[900px]:px-1.5 @min-[900px]:pb-1.5">
                    {cards.slice(0, shown).map((t) => (
                      <li key={t.no} className="min-w-0">
                        <Card tarp={t} held={held === t.no} onHold={(on) => (on ? setHeld(t.no) : letGo())} onOpen={() => onOpen(t)} onMove={(to) => onMove(t, to)} actions={actions(t)} />
                      </li>
                    ))}
                    {cards.length > shown && <li className="col-span-full"><Button size="sm" className="w-full" onClick={() => setMore({ ...more, [c]: shown + AT_FIRST })}>Show {Math.min(AT_FIRST, cards.length - shown)} more</Button></li>}
                  </ul>
                ) : <p className="m-0 px-3 py-2 text-xs text-pretty text-ink-2 @max-[900px]:px-0">{empty ?? columnEmpty(c)}</p>}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
