import { LIVE_PAUSED, roleLabel } from '@keystone/core';
import { KeyBadge, KeystoneMark, Tip, cn, initialsOf } from '@keystone/ui';
import { AlertTriangle, ArrowUpRight, ChevronDown, ChevronsUpDown, Keyboard, PanelLeftClose, PanelLeftOpen, Search, Square, UserRound } from 'lucide-react';
import keystoneMark from '@keystone/ui/keystone-mark.png';
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useKeystone, useRuntime } from './context';
import { RAIL_KEYS, railEntryOf, type RailLayout } from './rail-layout';
import type { ModuleDef } from './registry';
import { SignOutButton } from './Session';
import { UpdateNotice } from './UpdateNotice';

// The rail (docs/adr/0075): the brand, Go to a screen, the screens in their sections, and its foot, which holds what
// Keystone has to say (an update, a save that failed) and the menu under the name of whoever uses it. From 768px it is
// down the side, narrowed to its icons if the person chose so; on a phone the same list is in a drawer.

const isMac = () => navigator.platform.includes('Mac');

/** The key held with a number, as written in a hint: ⌘ on a Mac, Ctrl elsewhere. */
export const modKey = () => (isMac() ? '⌘' : 'Ctrl');

/** A shortcut as a tooltip writes it: ⌘3, Ctrl+3. */
export const shortcut = (key: string) => (isMac() ? `⌘${key}` : `Ctrl+${key}`);

/** How long ⌘/Ctrl is held alone before the screens' numbers show: long enough that ⌘/Ctrl+C never flashes them. */
export const HOLD_MS = 250;

/**
 * Whether ⌘/Ctrl has been held alone for `HOLD_MS`, so the rail shows each screen's number in place of its icon. Any
 * other key but a number lets them go; so does letting go of it, or leaving the window.
 */
export function useHeldKeys(): boolean {
  const [held, setHeld] = useState(false);

  useEffect(() => {
    const mod = isMac() ? 'Meta' : 'Control';
    let timer: ReturnType<typeof setTimeout> | undefined;

    const stop = () => {
      clearTimeout(timer);
      timer = undefined;
      setHeld(false);
    };

    const down = (e: KeyboardEvent) => {
      if (e.key === mod) {
        if (!e.repeat && !timer) timer = setTimeout(() => setHeld(true), HOLD_MS);

        return;
      }

      // A number with it opens a screen, and the numbers stay for the next one.
      if (/^\d$/.test(e.key) && (e.ctrlKey || e.metaKey)) return;
      stop();
    };

    const up = (e: KeyboardEvent) => { if (e.key === mod) stop(); };
    const away = () => stop();

    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', away);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', away);
    };
  }, []);

  return held;
}

/** The mark and the app's name, which go to the first screen. The company's address is on its papers, not here. */
export function Brand({ onGo, markOnly = false }: { onGo?: () => void; markOnly?: boolean }) {
  const { registry, go } = useKeystone();

  return (
    <button
      type="button"
      onClick={() => { if (registry.modules[0]) go(registry.modules[0].id); onGo?.(); }}
      aria-label={markOnly ? 'ALPHA PREMIER KEYSTONE' : undefined}
      className={cn('flex min-w-0 items-center gap-2.5 rounded-control text-left', markOnly && 'size-11 justify-center')}
    >
      <img src={keystoneMark} alt="" className={cn('on-black shrink-0 object-contain', markOnly ? 'size-[34px]' : 'size-[38px]')} />
      {!markOnly && (
        <span className="min-w-0">
          <span className="block font-display text-[11px] leading-tight font-bold text-ink">
            ALPHA PREMIER <span className="text-gold-bright">KEYSTONE</span>
          </span>
        </span>
      )}
    </button>
  );
}

/** "Go to a screen", which ⌘/Ctrl+K opens too: a field's look in the open rail, a button with its icon in the narrow one. */
export function GoToButton({ onOpen, narrow = false }: { onOpen: () => void; narrow?: boolean }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={narrow ? 'Go to a screen' : undefined}
      aria-keyshortcuts={isMac() ? 'Meta+K' : 'Control+K'}
      className={cn(
        'flex h-9 shrink-0 items-center gap-2 rounded-input bg-ink/6 text-[13px] text-ink-3 hover:bg-ink/10 hover:text-ink-2',
        narrow ? 'w-full justify-center' : 'w-full pr-2 pl-2.5',
      )}
    >
      <Search size={15} aria-hidden="true" className="shrink-0" />
      {!narrow && (
        <>
          <span className="min-w-0 flex-1 truncate text-left">Go to a screen…</span>
          <kbd aria-hidden="true" className="hidden shrink-0 rounded-pill bg-ink/8 px-1.5 font-body text-[11px] leading-[18px] text-ink-2 md:inline">
            {modKey()} K
          </kbd>
        </>
      )}
    </button>
  );
}

/** The button that narrows the rail to its icons, or opens it again (⌘/Ctrl+B). */
export function CollapseButton({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={collapsed ? 'Open the rail' : 'Narrow the rail to its icons'}
      aria-keyshortcuts={isMac() ? 'Meta+B' : 'Control+B'}
      className="grid size-9 shrink-0 place-items-center rounded-control text-ink-3 hover:bg-surface hover:text-ink"
    >
      <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}

/** How many of each screen's records wait on whoever uses Keystone, as Overview lists them. */
function useWaiting(modules: readonly ModuleDef[]): ReadonlyMap<string, number> {
  const { state, ctx } = useKeystone();

  return useMemo(() => {
    const counts = new Map<string, number>();

    for (const m of modules) {
      if (!m.waiting || m.soon) continue;

      try {
        const n = m.waiting(state, ctx).length;

        if (n) counts.set(m.id, n);
      } catch (e) {
        // A screen's own failure stays its own: the rail lists it without a count.
        console.error(`Module ${m.id} could not say what waits`, e);
      }
    }

    return counts;
  }, [modules, state, ctx]);
}

/** One screen in the rail: its icon, or its number while ⌘/Ctrl is held, its name, and what waits on it. */
function Entry({ m, n, active, changed, waiting, keys, narrow, onGo }: {
  m: ModuleDef;
  /** Its key, 0–9, if it has one. */
  n?: number;
  active: boolean;
  changed: boolean;
  waiting: number;
  keys: boolean;
  narrow: boolean;
  onGo: () => void;
}) {
  const Icon = m.icon ?? Square;
  const note = useId();
  const named = m.soon ? `${m.title}, coming soon` : changed ? `${m.title}, changed by someone else` : undefined;

  return (
    <li className="relative">
      {/* The whole name where it is not all shown, and the keys that open it. */}
      <Tip text={m.title} says={narrow || m.short || n !== undefined ? 'name' : 'cut'} keys={n === undefined ? undefined : shortcut(String(n))} side="right">
        <button
          type="button"
          onClick={onGo}
          aria-current={active ? 'page' : undefined}
          aria-label={named}
          aria-describedby={waiting ? note : undefined}
          className={cn(
            'relative flex h-9 w-full items-center gap-2.5 rounded-control text-left text-[13px]',
            narrow ? 'justify-center px-0' : 'px-2',
            active ? 'bg-surface-3 font-semibold text-gold-bright' : 'font-medium text-ink-2 hover:bg-ink/6 hover:text-ink',
          )}
        >
          <span aria-hidden="true" className="relative grid size-[22px] shrink-0 place-items-center">
            {/* The one selection mark: the screen's icon in Keystone's own keystone, in gold. */}
            {active && !(keys && n !== undefined) && <KeystoneMark className="absolute top-1/2 left-1/2 h-[30px] w-[25px] -translate-x-1/2 -translate-y-1/2 text-gold" />}
            {keys && n !== undefined ? <KeyBadge n={n} active={active} /> : <Icon size={active ? 13 : 16} strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" className={cn('relative', active && '-mt-0.5 text-gold-ink')} />}
            {changed && !m.soon && <span className="absolute -top-0.5 -right-0.5 size-[9px] rounded-full border-2 border-rail bg-gold-bright" />}
            {narrow && waiting > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-4 rounded-full bg-ink px-1 text-center text-[11px] leading-4 font-bold text-bg tabular-nums">{waiting}</span>
            )}
          </span>
          {/* A shorter name where the full one does not fit; read aloud, the full one. */}
          {m.short && !narrow && <span aria-hidden="true" className="min-w-0 flex-1 truncate">{m.short}</span>}
          <span className={cn(narrow || m.short ? 'sr-only' : 'min-w-0 flex-1 truncate')}>{m.title}</span>
          {!narrow && m.soon && <span aria-hidden="true" className="ml-auto shrink-0 rounded-pill border border-line px-1.5 text-[11px] leading-4 font-semibold text-ink-3">Soon</span>}
          {!narrow && !m.soon && m.away && !waiting && <ArrowUpRight size={14} aria-hidden="true" className="ml-auto shrink-0 text-ink-3" />}
          {!narrow && !m.soon && waiting > 0 && (
            <span aria-hidden="true" className="ml-auto min-w-5 shrink-0 rounded-full bg-ink/10 px-1.5 text-center text-[11px] leading-[18px] font-semibold text-ink tabular-nums">{waiting}</span>
          )}
        </button>
      </Tip>
      {waiting > 0 && <span id={note} hidden>{waiting} waiting on you</span>}
    </li>
  );
}

/** Some of the rail's screens, each with its key, its marks and what waits on it. */
function Entries({ modules, layout, fresh, waiting, keys, narrow, onGo }: {
  modules: readonly ModuleDef[];
  layout: RailLayout;
  fresh: ReadonlySet<string>;
  waiting: ReadonlyMap<string, number>;
  keys: boolean;
  narrow: boolean;
  onGo?: () => void;
}) {
  const { route, go } = useKeystone();
  const open = railEntryOf(layout, route);

  return (
    <ul className="m-0 flex list-none flex-col gap-px p-0">
      {modules.map((m) => {
        const n = layout.keyed.indexOf(m);

        return (
          <Entry
            key={m.id}
            m={m}
            n={n < RAIL_KEYS ? n : undefined}
            active={open === m.id}
            // Settings is marked for its pages: which one changed shows in its own list.
            changed={fresh.has(m.id) || (m === layout.settings && layout.pages.some((p) => fresh.has(p.id)))}
            waiting={waiting.get(m.id) ?? 0}
            keys={keys}
            narrow={narrow}
            onGo={() => { go(m.id); onGo?.(); }}
          />
        );
      })}
    </ul>
  );
}

/** The screens pinned under the list (Settings): in reach however far the list is scrolled. */
export function RailPinned({ layout, fresh, keys, narrow = false, onGo }: {
  layout: RailLayout;
  fresh: ReadonlySet<string>;
  keys: boolean;
  narrow?: boolean;
  onGo?: () => void;
}) {
  const waiting = useWaiting(layout.foot);

  return layout.foot.length > 0 && <Entries modules={layout.foot} layout={layout} fresh={fresh} waiting={waiting} keys={keys} narrow={narrow} onGo={onGo} />;
}

/**
 * The screens in their sections. A section folds under its heading, keeping the screen that is open in view, and its
 * heading counts what waits in it meanwhile. Narrowed to icons, a line divides the sections instead.
 */
export function RailList({ layout, fresh, keys, narrow = false, folded = [], onFold, onGo }: {
  layout: RailLayout;
  fresh: ReadonlySet<string>;
  keys: boolean;
  narrow?: boolean;
  folded?: readonly string[];
  onFold?: (section: string) => void;
  onGo?: () => void;
}) {
  const { route } = useKeystone();
  const waiting = useWaiting(layout.keyed);
  const ids = useId();

  return (
    <div className="flex flex-col gap-2.5">
      {layout.groups.map((g, gi) => {
        const isFolded = !narrow && g.title !== null && folded.includes(g.id);
        const shown = isFolded ? g.modules.filter((m) => m.id === route) : g.modules;
        const inFold = g.modules.reduce((sum, m) => sum + (waiting.get(m.id) ?? 0), 0);
        const heading = `${ids}-${g.id}`;

        return (
          <div key={g.id} role="group" aria-labelledby={g.title !== null ? heading : undefined} aria-label={g.title === null ? 'Main screens' : undefined}>
            {g.title !== null && (narrow ? (
              gi > 0 && <span aria-hidden="true" className="mx-auto mb-2 block h-px w-6 bg-line" />
            ) : (
              <button
                type="button"
                id={heading}
                onClick={() => onFold?.(g.id)}
                aria-expanded={!isFolded}
                className="mb-0.5 flex h-7 w-full items-center gap-2 rounded-control px-2 text-xs font-medium text-ink-3 hover:text-ink"
              >
                <span className="flex-1 text-left">{g.title}</span>
                {isFolded && inFold > 0 && <span className="rounded-full bg-ink/10 px-1.5 text-[11px] leading-4 text-ink tabular-nums">{inFold}<span className="sr-only"> waiting</span></span>}
                <ChevronDown size={14} aria-hidden="true" className={cn('transition-transform duration-150 motion-reduce:transition-none', isFolded && '-rotate-90')} />
              </button>
            ))}
            {g.title !== null && narrow && <span id={heading} className="sr-only">{g.title}</span>}
            {shown.length > 0 && <Entries modules={shown} layout={layout} fresh={fresh} waiting={waiting} keys={keys} narrow={narrow} onGo={onGo} />}
          </div>
        );
      })}
    </div>
  );
}

/** Whoever uses Keystone, as the rail names them: their name and role, or the administrator where nobody signs in. */
function useWho() {
  const { registry, ctx, kind } = useKeystone();
  const { store } = useRuntime();
  // Whether others' saves arrive as they are made, where the records are shared (docs/adr/0049).
  const live = useSyncExternalStore(store.subscribe, () => store.live);
  // As the rules see them: under a name changed since signing in, too.
  const who = ctx.who;

  return {
    live,
    name: who ? who.name : 'Administrator',
    initials: who ? initialsOf(who.name) : '',
    line: who ? `${roleLabel(who, registry.roles)} · ${live ? 'Synced' : 'Updates paused'}` : kind === 'desktop' ? 'On this computer' : 'In this browser',
    where: who ? 'Saved in APG\'s records in the cloud' : kind === 'desktop' ? 'Saved on this computer' : 'Browser preview · saved in this browser',
  };
}

function Avatar({ initials, live, size = 32 }: { initials: string; live: boolean; size?: number }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size }} className="relative grid shrink-0 place-items-center rounded-full bg-surface-3 text-[11px] font-semibold text-ink">
      {initials || <UserRound size={16} strokeWidth={1.75} className="text-ink-2" />}
      <span className={cn('absolute -right-0.5 -bottom-0.5 size-[10px] rounded-full border-2 border-rail', live ? 'bg-good' : 'bg-warn')} />
    </span>
  );
}

/**
 * The foot of the rail: what Keystone has to say (a newer version, a save that failed), and the menu under the name of
 * whoever uses it, which holds the screens of their own (their profile), the keys and Sign out.
 * Narrowed, the rail keeps its sentences for screen readers, shows a mark where one needs reading, and opens to show it.
 */
export function RailFoot({ layout, narrow = false, keys, onExpand, onShortcuts, onGo }: {
  layout: RailLayout;
  narrow?: boolean;
  keys: boolean;
  onExpand?: () => void;
  onShortcuts?: () => void;
  onGo?: () => void;
}) {
  const { route, go } = useKeystone();
  const { store } = useRuntime();
  // Read as the store changes them: a save fails, or the first save replaces damaged records, a moment after any render.
  const saveError = useSyncExternalStore(store.subscribe, () => store.saveError);
  const loadError = useSyncExternalStore(store.subscribe, () => store.loadError);
  const who = useWho();
  const panel = useId();
  // A page of Settings is marked there, not here too.
  const current = railEntryOf(layout, route);
  const onOwn = layout.account.some((m) => m.id === current);
  const [open, setOpen] = useState(onOwn);
  const foot = useRef<HTMLDivElement>(null);
  const account = useRef<HTMLButtonElement>(null);

  /** Opens a screen of one's own. Where the menu closes with it, the focus stays on the button the menu is under. */
  const openOwn = (id: string) => {
    const closes = railEntryOf(layout, id) !== id;

    go(id);
    setOpen(!closes);

    if (closes) account.current?.focus();
    onGo?.();
  };

  // A screen of one's own that is open shows in the menu; opening any other screen closes it.
  useEffect(() => setOpen(onOwn), [onOwn, route]);

  // As any menu, Escape or a press beside it closes it: once the press has landed, since closing it moves the list over it.
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const press = (e: MouseEvent) => { if (e.target instanceof Node && !foot.current?.contains(e.target)) setOpen(false); };

    document.addEventListener('keydown', key);
    document.addEventListener('click', press);

    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('click', press);
    };
  }, [open]);

  const said: ReactNode = (
    <>
      {!who.live && <p role="status" className={cn('m-0 text-pretty text-warn', narrow && 'sr-only')}>{LIVE_PAUSED}</p>}
      {loadError && <p role="alert" className={cn('m-0 text-pretty text-bad', narrow && 'sr-only')}>{loadError}</p>}
      {saveError && <p role="alert" className={cn('m-0 text-bad', narrow && 'sr-only')}>{saveError}</p>}
    </>
  );

  if (narrow) {
    return (
      <div className="mt-auto flex flex-col items-center gap-2 text-[12px]">
        {said}
        <UpdateNotice narrow onOpen={onExpand} />
        {(loadError || saveError) && (
          <button type="button" onClick={onExpand} aria-label="Open the rail to read what went wrong" className="grid size-10 place-items-center rounded-control text-bad hover:bg-surface">
            <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
        <button type="button" onClick={onExpand} aria-label={`${who.name}, ${who.line}. Open the rail for your menu`} className="grid size-11 place-items-center rounded-control hover:bg-surface">
          <Avatar initials={who.initials} live={who.live} />
        </button>
      </div>
    );
  }

  return (
    <div ref={foot} className="mt-auto flex flex-col gap-2.5 text-[12px] leading-relaxed text-ink-2">
      <UpdateNotice />
      {said}
      {open && (
        <div id={panel} className="rounded-card bg-surface-2 p-1.5">
          {layout.account.length > 0 && (
            <ul className="m-0 list-none p-0">
              {layout.account.map((m) => {
                const Icon = m.icon ?? UserRound;
                const active = current === m.id;

                return (
                  <li key={m.id}>
                    <Tip text={m.title} says="cut" side="right">
                      <button
                        type="button"
                        onClick={() => openOwn(m.id)}
                        aria-current={active ? 'page' : undefined}
                        className={cn('flex h-9 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-[13px] font-semibold', active ? 'text-gold-bright' : 'text-ink hover:bg-ink/6')}
                      >
                        <span aria-hidden="true" className="grid size-[22px] shrink-0 place-items-center"><Icon size={16} strokeWidth={1.75} aria-hidden="true" /></span>
                        <span className="min-w-0 flex-1 truncate">{m.title}</span>
                      </button>
                    </Tip>
                  </li>
                );
              })}
            </ul>
          )}
          {onShortcuts && (
            <button type="button" onClick={onShortcuts} className="hidden h-9 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-[13px] font-semibold text-ink hover:bg-ink/6 md:flex">
              <span aria-hidden="true" className="grid size-[22px] shrink-0 place-items-center"><Keyboard size={16} strokeWidth={1.75} /></span>
              <span className="flex-1 truncate">Shortcuts</span>
              <span aria-hidden="true" className="text-[12px] font-normal text-ink-3">{modKey()} /</span>
            </button>
          )}
          <SignOutButton />
          <div className="mx-2.5 mt-1 mb-1 border-t border-line pt-1.5 text-ink-3">
            <p className="m-0">{who.where}</p>
          </div>
        </div>
      )}
      <button
        ref={account}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={open ? panel : undefined}
        // Named by the person alone; their role and whether saves arrive are said after it.
        aria-label={who.name}
        aria-describedby={`${panel}-line`}
        className={cn('flex w-full items-center gap-2.5 rounded-card p-2 text-left', open ? 'bg-surface-2' : 'hover:bg-ink/6')}
      >
        <Avatar initials={who.initials} live={who.live} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold text-ink">{who.name}</span>
          <span id={`${panel}-line`} className="block truncate text-[12px] text-ink-2">{who.line}</span>
        </span>
        <ChevronsUpDown size={15} aria-hidden="true" className="shrink-0 text-ink-3" />
      </button>
      {/* A phone has no keyboard to hold it on. */}
      <p className="m-0 hidden items-center gap-1.5 px-1.5 whitespace-nowrap text-ink-3 md:flex">
        <kbd className={cn('rounded-pill px-1.5 font-body text-[11px] leading-[18px]', keys ? 'bg-gold text-gold-ink' : 'bg-ink/8 text-ink-2')}>{modKey()}</kbd>
        <span>{keys ? '+ a number to open' : 'Hold to show screen keys'}</span>
      </p>
    </div>
  );
}

/**
 * Between the brand and the foot, the list scrolls on its own. On a window too short for that (a phone or a tablet on
 * its side, under 600px) the list would shrink to a row or less, so there the whole column scrolls instead: the list
 * keeps its height and every entry still takes a finger. Neither shows a scroll bar.
 */
export const COLUMN = '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden [@media(max-height:599px)]:overflow-y-auto';
const LIST = 'min-h-0 flex-1 overflow-y-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [@media(max-height:599px)]:flex-none [@media(max-height:599px)]:overflow-visible';

/**
 * The list, scrolling between the brand and the foot. With no scroll bar to say so, a line and an arrow at its foot or
 * its head say there are more screens that way, and the screen that is open is always brought into view.
 */
export function RailScroll({ children, className, inner }: { children: ReactNode; className?: string; inner?: string }) {
  const { route } = useKeystone();
  const list = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ above: false, below: false });

  useEffect(() => {
    const l = list.current;

    if (!l) return;

    const look = () => {
      const above = l.scrollTop > 4;
      const below = l.scrollTop + l.clientHeight < l.scrollHeight - 4;

      setMore((m) => (m.above === above && m.below === below ? m : { above, below }));
    };

    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(look);

    watch?.observe(l);

    if (l.firstElementChild) watch?.observe(l.firstElementChild);
    l.addEventListener('scroll', look, { passive: true });
    look();

    return () => {
      watch?.disconnect();
      l.removeEventListener('scroll', look);
    };
  }, []);

  useEffect(() => {
    list.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [route]);

  const edge = (at: 'above' | 'below') => more[at] && (
    <span aria-hidden="true" className={cn('pointer-events-none absolute inset-x-0 z-10 grid h-4 place-items-center border-line bg-rail text-ink-2', at === 'above' ? '-top-1 border-b' : '-bottom-1 border-t')}>
      <ChevronDown size={14} className={cn(at === 'above' && 'rotate-180')} />
    </span>
  );

  return (
    <div className={cn('relative flex min-h-0 flex-1 flex-col [@media(max-height:599px)]:flex-none', className)}>
      {edge('above')}
      <div ref={list} className={cn('scroll-py-6', inner, LIST)}>{children}</div>
      {edge('below')}
    </div>
  );
}

/** The rail down the side, from 768px wide: open with its names, or narrowed to its icons. */
export function Rail({ layout, fresh, keys, collapsed, folded, onFold, onToggle, onGoTo, onShortcuts }: {
  layout: RailLayout;
  fresh: ReadonlySet<string>;
  keys: boolean;
  collapsed: boolean;
  folded: readonly string[];
  onFold: (section: string) => void;
  onToggle: () => void;
  onGoTo: () => void;
  onShortcuts: () => void;
}) {
  return (
    <nav
      aria-label="Keystone"
      className={cn('hidden h-[var(--window-h)] w-[var(--size-rail)] shrink-0 flex-col gap-4 bg-rail pt-5 pb-4 md:flex', COLUMN, collapsed ? 'items-stretch px-3.5' : 'pr-3.5 pl-4')}
    >
      {collapsed ? (
        <div className="flex flex-col items-center gap-1.5">
          <Brand markOnly />
          <CollapseButton collapsed onToggle={onToggle} />
          <GoToButton narrow onOpen={onGoTo} />
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <Brand />
            <CollapseButton collapsed={false} onToggle={onToggle} />
          </div>
          <GoToButton onOpen={onGoTo} />
        </>
      )}
      {/*
        The list scrolls, by wheel, finger or keyboard, without a bar: one would sit between the list and the rail's edge,
        where the selection mark is. It reaches to that edge, so the mark there is not cut off.
      */}
      <RailScroll className="-mr-3.5 -ml-1.5" inner="pr-3.5 pl-1.5">
        <RailList layout={layout} fresh={fresh} keys={keys} narrow={collapsed} folded={folded} onFold={onFold} />
      </RailScroll>
      <RailPinned layout={layout} fresh={fresh} keys={keys} narrow={collapsed} />
      <RailFoot layout={layout} narrow={collapsed} keys={keys} onExpand={onToggle} onShortcuts={onShortcuts} />
    </nav>
  );
}
