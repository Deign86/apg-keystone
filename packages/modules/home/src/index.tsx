import { cn, KeystoneMark, StatusPill, Tip } from '@keystone/ui';
import logo from '@keystone/ui/logo.png';
import { useEffect, useState } from 'react';
import { clockTime, greeting, peso, weekdayLong } from '@keystone/core';
import { ConnectorShortcut, railOf, useKeystone, useModuleApp, waitingOf, type ModuleDef } from '@keystone/kit';
import { ChevronRight, House, Square } from 'lucide-react';

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);

    return () => clearInterval(t);
  }, []);

  return now;
}

/** How many of the records waiting show here; the rest are on Overview. */
const FIRST = 3;

/** The heading over a part of the page. */
const HEADING = 'm-0 text-[15px] leading-6 font-semibold text-ink';

/** The phoenix, the greeting, and the day and time, on one line. */
function Greeting() {
  const now = useNow();

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <div className="flex items-center gap-3.5">
        <span className="plane grid size-12 shrink-0 place-items-center rounded-full">
          <img src={logo} alt="Alpha Premier phoenix" className="on-black size-10 object-contain" />
        </span>
        <h1 className="m-0 font-display text-[clamp(22px,2.6vw,30px)] leading-tight font-semibold">{greeting(now)}</h1>
      </div>
      <p className="m-0 flex items-baseline gap-3 text-[13px] text-ink-2">
        <span>{weekdayLong(now)}</span>
        <span className="font-display text-lg font-semibold text-ink" aria-live="off">{clockTime(now)}</span>
      </p>
    </div>
  );
}

/** What waits on whoever uses Keystone, from every screen, the most urgent first: each opens in its own screen. */
function Waiting() {
  const { state, ctx, registry } = useKeystone();
  const app = useModuleApp();
  const waiting = waitingOf(registry.modules, state, ctx);
  // Overview lists them all; where it is not installed or still to come, they show here.
  const overview = registry.modules.some((m) => m.id === 'overview' && !m.soon);
  const [all, setAll] = useState(false);

  return (
    <section aria-labelledby="home-waiting" className="@container mt-6">
      <div className="mb-2 flex min-h-7 items-center justify-between gap-3">
        <h2 className={HEADING}><span id="home-waiting">Waiting on you</span>{waiting.length > 0 && <span className="ml-1 font-medium text-ink-2"> {waiting.length}</span>}</h2>
        {waiting.length > FIRST && (
          <button type="button" aria-expanded={overview ? undefined : all} onClick={() => (overview ? app.go('overview') : setAll(!all))} className="flex h-7 items-center gap-1 rounded-control px-2 text-[13px] font-semibold text-ink-2 hover:bg-ink/8 hover:text-ink">
            {overview ? <>See all on Overview <ChevronRight size={14} aria-hidden="true" /></> : all ? `Show the first ${FIRST}` : 'See all'}
          </button>
        )}
      </div>
      {waiting.length === 0 ? (
        <div className="plane flex items-center gap-3.5 rounded-card px-4 py-3 text-[13px] text-ink-2">
          <KeystoneMark className="h-7 w-[22px] text-surface-3" />
          <p className="m-0">Nothing is waiting on you.</p>
        </div>
      ) : (
        <ul className="m-0 grid list-none gap-2.5 p-0 @3xl:grid-cols-3 @3xl:gap-3">
          {(all ? waiting : waiting.slice(0, FIRST)).map((w) => (
            <li key={`${w.owner.id}-${w.no}`}>
              <button
                type="button"
                disabled={!w.owner.openWaiting}
                onClick={() => w.owner.openWaiting?.(w.no, app)}
                className="plane grid h-full w-full grid-cols-[minmax(0,1fr)_auto] content-start items-start gap-x-3 rounded-card px-4 py-3 text-left transition-colors duration-150 enabled:hover:bg-surface-2"
              >
                <span className="text-[13px] font-semibold whitespace-nowrap text-gold-bright tabular-nums">{w.no}</span>
                <StatusPill status={w.status} tone={w.tone} />
                {/* With no amount, who it is about takes its place: "Maria Bautista · Onboard". */}
                <span className={cn('col-span-2 mt-1 truncate leading-7 font-semibold', w.amount === null ? 'text-[17px]' : 'text-[22px] tabular-nums')}>{w.amount === null ? w.who.split(' · ')[0] : peso(w.amount)}</span>
                <span className="col-span-2 text-[13px] text-ink-2">{w.amount === null ? w.who.split(' · ').slice(1).join(' · ') : w.who}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** A screen in no section of the rail (Overview, the Activity Log), as a small link: its figure is a tile's to show. */
function SmallLink({ m }: { m: ModuleDef }) {
  const { go } = useKeystone();
  const Icon = m.icon ?? Square;

  return (
    <Tip text={m.blurb}>
      <button type="button" onClick={() => go(m.id)} className="flex h-8 items-center gap-2 rounded-control px-2.5 text-[13px] font-semibold text-ink-2 transition-colors duration-150 hover:bg-ink/8 hover:text-ink">
        <Icon size={15} strokeWidth={1.75} aria-hidden="true" /> {m.title}
        {m.soon && <span className="text-xs font-normal text-ink-3">Coming soon</span>}
      </button>
    </Tip>
  );
}

/** One screen: its picture, its name and its live figure. */
function Tile({ m }: { m: ModuleDef }) {
  const { state, ctx, registry, go } = useKeystone();
  const [label, value] = m.stat?.(state, ctx, registry.modules) ?? ['', ''];
  const Icon = m.icon ?? Square;

  return (
    <Tip text={m.blurb}>
      <button
        type="button"
        onClick={() => go(m.id)}
        className="plane flex h-full w-full items-center gap-3 rounded-tile py-2.5 pr-3.5 pl-2.5 text-left transition-colors duration-150 hover:bg-surface-2"
      >
        {m.logo
          ? <img src={m.logo} alt="" className="size-10 shrink-0 rounded-control object-contain" />
          : <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-control bg-ink/6 text-ink-2"><Icon size={19} strokeWidth={1.6} aria-hidden="true" /></span>}
        <span className="min-w-0 flex-1">
          <span className={cn('block text-[13.5px] leading-5 font-semibold', m.soon ? 'text-ink-2' : 'text-ink')}>{m.title}</span>
          {m.soon ? <span className="block text-xs text-ink-3"> Coming soon</span> : label && (
            <span className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs leading-5 text-ink-2"> {label} <b className="text-[13px] font-semibold text-ink">{value}</b></span>
          )}
        </span>
      </button>
    </Tip>
  );
}

/**
 * The hub of APG's systems: what waits on you, Keystone's own screens in the rail's groups, and at the foot the other
 * APG apps, which Keystone only opens (docs/adr/0007): it says when one has a newer version, and nothing else of them.
 */
function Home() {
  const { registry } = useKeystone();
  const { groups, account } = railOf(registry.modules);

  // The screens in no section of the rail are small links under what waits; those of one's own go with them.
  const onHome = (mods: ModuleDef[]) => mods.filter((m) => m.onHome);
  const top = onHome([...groups.filter((g) => g.title === null).flatMap((g) => g.modules), ...account]);
  const sections = groups.filter((g) => g.title !== null).map((g) => ({ ...g, modules: onHome(g.modules) })).filter((g) => g.modules.length > 0);

  const columns = [sections.slice(0, 1), sections.slice(1)].filter((c) => c.length > 0);

  return (
    <div className="mx-auto max-w-[1240px]">
      <Greeting />
      <Waiting />

      {top.length > 0 && (
        <ul aria-label="Main screens" className="m-0 mt-3 -ml-2.5 flex list-none flex-wrap gap-x-1 p-0">
          {top.map((m) => <li key={m.id}><SmallLink m={m} /></li>)}
        </ul>
      )}
      {/* By the room there is, not the window's width: the rail and the display size take some of it. */}
      <div className="@container mt-5"><div className="grid items-start gap-6 @min-[970px]:grid-cols-2">
        {/* The first section beside the rest, one under another, so a short one leaves no gap under it. */}
        {columns.map((column) => <div key={column[0].id} className="grid gap-6">{column.map((g) => (
          <section key={g.id} aria-labelledby={`home-${g.id}`} className="@container">
            <h2 id={`home-${g.id}`} className={cn(HEADING, 'mb-2')}>{g.title}</h2>
            <ul className="m-0 grid list-none gap-2.5 p-0 @min-[440px]:grid-cols-2 @min-[690px]:grid-cols-3">
              {g.modules.map((m) => <li key={m.id}><Tile m={m} /></li>)}
            </ul>
          </section>
        ))}</div>)}
      </div></div>

      {registry.connectors.length > 0 && (
        <section aria-labelledby="home-connected" className="@container mt-6">
          <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
            <h2 id="home-connected" className={HEADING}>Connected systems</h2>
            <p className="m-0 text-[13px] text-ink-2">Shortcuts to the other APG apps.</p>
          </div>
          {/* One row from a laptop up, or two where more than six would squeeze their names. Where all their names fit, each is as wide as its own; else all are alike. */}
          <ul className={cn('plane m-0 grid list-none grid-cols-1 gap-1 rounded-card p-1.5 min-[400px]:grid-cols-2 min-[900px]:grid-cols-3 @min-[1116px]:flex', registry.connectors.length > 6 ? 'min-[1240px]:grid-cols-4' : 'min-[1240px]:grid-cols-[repeat(auto-fit,minmax(0,1fr))]')}>
            {registry.connectors.map((c) => <li key={c.id} className="min-w-0 @min-[1116px]:flex-auto"><ConnectorShortcut connector={c} /></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

export const homeModule: ModuleDef = {
  id: 'home',
  title: 'Home',
  blurb: '',
  order: 0,
  icon: House,
  Screen: Home,
};
