import { KeyBadge, SectionLabel } from '@keystone/ui';
import logo from '@keystone/ui/logo.png';
import { useEffect, useState } from 'react';
import { clockTime, greeting, weekdayLong } from '@keystone/core';
import { ConnectorShortcut, RAIL_KEYS, railOf, useKeystone, type ModuleDef } from '@keystone/kit';
import { House } from 'lucide-react';

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);

    return () => clearInterval(t);
  }, []);

  return now;
}

/** The kiosk-style front door shared with the attendance tracker. */
function Home() {
  const { state, ctx, registry, go } = useKeystone();
  const now = useNow();
  // In the rail's order, each with the number ⌘/Ctrl opens it by, as the rail shows them while it is held.
  const { keyed, account } = railOf(registry.modules);
  const tiles = [...keyed, ...account].filter((m) => m.onHome);
  const keyOf = (m: ModuleDef) => keyed.indexOf(m);

  return (
    <div className="mx-auto max-w-[1120px]">
      <div className="flex justify-end border-b border-line pb-4">
        <div className="text-right">
          <p className="m-0 text-xs text-ink-2">{weekdayLong(now)}</p>
          <p className="m-0 font-display text-xl font-semibold text-gold-bright tabular-nums" aria-live="off">{clockTime(now)}</p>
        </div>
      </div>

      <div className="py-6 text-center max-[699px]:py-5">
        <div className="mx-auto mb-3 grid size-[72px] place-items-center rounded-full border border-gold-soft bg-surface-2">
          <img src={logo} alt="Alpha Premier phoenix" className="size-[50px] object-contain" />
        </div>
        <h1 className="m-0 font-display text-[clamp(34px,5vw,58px)] leading-tight font-semibold">{greeting(now)}</h1>
      </div>

      <h2 className="sr-only">Systems</h2>
      <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 min-[700px]:grid-cols-2 min-[700px]:gap-4 min-[1000px]:grid-cols-3">
        {tiles.map((m) => {
          const [label, value] = m.stat?.(state, ctx, registry.modules) ?? ['', ''];

          return (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => go(m.id)}
                className="group relative flex h-full w-full flex-col rounded-tile border border-line bg-surface px-4 py-3.5 text-left min-[700px]:p-5 transition-[border-color,background-color,transform] duration-200 ease-out hover:border-gold hover:bg-surface-2 motion-safe:hover:-translate-y-0.5"
              >
                {/* A screen coming soon shows its tile as it will look, faded under a notice across the whole tile. */}
                <span className={`flex flex-1 flex-col gap-1 min-[700px]:gap-3 ${m.soon ? 'opacity-30 blur-[2px]' : ''}`}>
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-display text-sm font-semibold text-ink">
                      {m.title}
                      {m.soon && <span className="sr-only"> Coming soon</span>}
                    </span>
                    {keyOf(m) >= 0 && keyOf(m) < RAIL_KEYS && <span className="max-[699px]:hidden"><KeyBadge n={keyOf(m)} /></span>}
                  </span>
                  {/* On a phone the figure is what a tile is for; what the screen does is left out. */}
                  <span className="flex-1 text-[13px] text-pretty text-ink-2 max-[699px]:hidden">{m.blurb}</span>
                  {label && (
                    <span className="flex items-baseline justify-between gap-2 border-line text-[13px] text-ink-2 min-[700px]:border-t min-[700px]:pt-3">
                      {label}
                      <b className="font-display text-base leading-tight font-semibold text-gold-bright tabular-nums">{value}</b>
                    </span>
                  )}
                </span>
                {m.soon && (
                  <span aria-hidden="true" className="absolute inset-0 grid place-items-center rounded-tile px-6 text-center">
                    <span className="font-display text-lg font-semibold text-gold-bright">Coming soon</span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {registry.connectors.length > 0 && <>
      <div className="mt-8 mb-3 flex flex-wrap items-baseline justify-between gap-3 border-t border-line pt-5">
        <SectionLabel>Connected systems</SectionLabel>
        <p className="m-0 text-[12.5px] text-ink-2">Shortcuts to the other APG apps.</p>
      </div>
      <ul className="m-0 grid list-none grid-cols-2 gap-2.5 p-0 min-[700px]:gap-4 min-[1000px]:grid-cols-3">
        {registry.connectors.map((c) => <li key={c.id}><ConnectorShortcut connector={c} /></li>)}
      </ul>
      </>}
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
