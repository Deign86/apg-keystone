import { cn, EmptyState, MenuButton, Panel, ScreenHeader, SectionLabel, StatusPill, Tip, type Tone } from '@keystone/ui';
import { peso, topFinding, type Figure } from '@keystone/core';
import { useKeystone, useModuleApp, waitingOf, type ModuleDef } from '@keystone/kit';
import { ChevronRight, LayoutDashboard } from 'lucide-react';
import { useState } from 'react';

/** How many of the records waiting show at first. */
const FIRST = 5;

/** Everything waiting on whoever uses Keystone, the most urgent first; each opens in its own screen. */
function Waiting({ all, onAll }: { all: boolean; onAll: (all: boolean) => void }) {
  const { state, ctx, registry } = useKeystone();
  const app = useModuleApp();
  const waiting = waitingOf(registry.modules, state, ctx);

  return (
    <Panel aria-labelledby="waiting" className="@container flex min-w-0 flex-col px-2.5 pb-2.5 sm:px-3 sm:pb-3">
      <div className="flex min-h-7 items-center gap-2 px-2.5">
        <SectionLabel><span id="waiting">Waiting on you</span>{waiting.length > 0 && <span className="ml-1 font-medium text-ink-2"> {waiting.length}</span>}</SectionLabel>
        {waiting.length > FIRST && (
          <button type="button" aria-expanded={all} onClick={() => onAll(!all)} className="ml-auto h-7 rounded-control px-2.5 text-[13px] font-semibold text-ink-2 hover:bg-ink/8 hover:text-ink">
            {all ? `Show the first ${FIRST}` : 'See all'}
          </button>
        )}
      </div>
      {waiting.length === 0 ? <EmptyState text="Nothing is waiting on you." /> : (
        <ul className="m-0 mt-1.5 list-none p-0">
          {(all ? waiting : waiting.slice(0, FIRST)).map((w) => (
            <li key={`${w.owner.id}-${w.no}`} className="border-t border-line first:border-t-0">
              <button
                type="button"
                disabled={!w.owner.openWaiting}
                onClick={() => w.owner.openWaiting?.(w.no, app)}
                // One line, the amounts last and in one column; narrower, two, the amount beside its number.
                className="grid min-h-[56px] w-full grid-cols-[minmax(0,1fr)_120px] items-center gap-x-4 gap-y-0.5 rounded-control px-2.5 py-2 text-left enabled:hover:bg-ink/6 @2xl:grid-cols-[116px_minmax(0,1fr)_108px_128px]"
              >
                <span className="font-semibold whitespace-nowrap text-gold-bright tabular-nums">{w.no}</span>
                <span className="min-w-0 text-sm leading-5 @max-2xl:order-2 @max-2xl:text-[13px] @max-2xl:text-ink-2">{w.who}</span>
                <span className="text-right text-base font-semibold tabular-nums order-1">{w.amount === null ? '' : peso(w.amount)}</span>
                <span className="@max-2xl:order-3"><StatusPill status={w.status} tone={w.tone} /></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const MARK: Record<Tone, string> = { good: 'bg-good-mark', warn: 'bg-warn-mark', bad: 'bg-bad-mark', neutral: 'bg-ink-3' };

/**
 * How the money is: the figure the installed modules mark as the lead (what is owed to APG, from Billing), a bar split
 * as its parts are, and each part's amount in one column.
 */
function Lead({ figure, owner }: { figure: Figure; owner: ModuleDef }) {
  const { go } = useKeystone();
  const parts = figure.parts ?? [];
  const total = parts.reduce((sum, p) => sum + p.amount, 0);

  return (
    <Panel aria-labelledby="lead" className="@container flex min-w-0 flex-col">
      <div className="flex min-h-7 items-center"><SectionLabel id="lead">{figure.label}</SectionLabel></div>
      <p className="m-0 mt-2 text-[clamp(24px,10.6cqi,40px)] leading-[1.15] font-semibold tracking-[0.012em] whitespace-nowrap tabular-nums">{figure.value}</p>
      <p className="m-0 mt-1 text-[13px] text-ink-2">{figure.caption}</p>
      {parts.length > 0 && (
        <>
          {/* The rows under it say the same in words and amounts. */}
          <div aria-hidden="true" className="mt-6 flex h-3 shrink-0 gap-0.5 overflow-hidden rounded-[4px] bg-surface-3">
            {parts.filter((p) => p.amount > 0).map((p) => <Tip key={p.label} text={`${p.label}: ${peso(p.amount)}`}><span className={cn('min-w-1', MARK[p.tone])} style={{ flexGrow: p.amount / total, flexBasis: 0 }} /></Tip>)}
          </div>
          <dl className="m-0 mt-2">
            {parts.map((p) => (
              <div key={p.label} className="flex min-h-[58px] items-center gap-2.5 border-t border-line first:border-t-0">
                <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', MARK[p.tone])} />
                <dt className="text-[13px] font-medium">{p.label}</dt>
                <dd className="m-0 ml-auto text-right text-[15px] font-semibold whitespace-nowrap tabular-nums">{peso(p.amount)}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <button type="button" onClick={() => go(owner.id)} className="mt-auto -mb-1 -ml-2.5 flex h-8 items-center gap-1 self-start rounded-control px-2.5 text-[13px] font-semibold text-ink-2 hover:bg-ink/8 hover:text-ink">
        Open {owner.title} <ChevronRight size={14} aria-hidden="true" />
      </button>
    </Panel>
  );
}

/**
 * What needs the CEO, and how is the money. Overview knows no other module: every waiting item, every figure and the
 * finding come from whatever modules are installed.
 */
function Overview() {
  const { state, ctx, registry, go } = useKeystone();
  const app = useModuleApp();
  const [all, setAll] = useState(false);
  const mods = registry.modules;
  const figures = mods.flatMap((m) => (m.figure ? [{ figure: m.figure(state, ctx), owner: m }] : []));
  const lead = figures.find((f) => f.figure.lead);
  const others = figures.filter((f) => f !== lead);

  // The menu is already "New", so each says only what: "Check voucher".
  const what = (label: string) => label.replace(/^New (.)/, (_, c: string) => c.toUpperCase());
  const creators = mods.flatMap((m) => (m.create ? [{ label: what(m.create.label), onSelect: () => m.create?.run(app) }] : []));

  return (
    <>
      <ScreenHeader
        eyebrow="Administrator access"
        title="Overview"
        line={topFinding(mods.map((m) => m.finding?.(state, ctx)))}
        actions={creators.length > 0 && <MenuButton label="New" kind="primary" actions={creators} />}
      />
      {/* Laid out by the room there is, not the window's width: the rail and the display size take some of it.
          Side by side the two end level; once every record shows, the figure stays as tall as it is. */}
      <div className="@container">
      <div className={cn('grid gap-4', lead && '@min-[690px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]', all && 'items-start')}>
        <Waiting all={all} onAll={setAll} />
        {lead && <Lead {...lead} />}
      </div>
      {others.length > 0 && (
        // One quiet row under a thin line: a figure each, no surface of its own, each opening the screen it comes from.
        <dl aria-label="Other figures" className="m-0 mt-6 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-line-bright/60 pt-2 @min-[690px]:grid-cols-[repeat(auto-fit,minmax(160px,1fr))]">
          {others.map(({ figure: f, owner }) => (
            <div key={f.label} className="relative isolate flex min-w-0 flex-col pt-3.5 pb-2 before:absolute before:inset-y-0 before:-inset-x-2 before:-z-10 before:rounded-control hover:before:bg-ink/6">
              <dt className="text-[13px] text-ink-2">
                {/* The name is the button, and takes a press anywhere on the figure. */}
                <Tip text={`Open ${owner.title}`}><button type="button" data-touch-inline="" onClick={() => go(owner.id)} className="text-left after:absolute after:inset-y-0 after:-inset-x-2 after:rounded-control">{f.label}</button></Tip>
              </dt>
              <dd className="m-0 mt-0.5 text-lg leading-6 font-semibold">{f.value}</dd>
              <dd className="m-0 text-xs text-ink-2">{f.caption}</dd>
            </div>
          ))}
        </dl>
      )}
      </div>
    </>
  );
}

export const overviewModule: ModuleDef = {
  id: 'overview',
  title: 'Overview',
  blurb: 'What needs the CEO, and how the money is.',
  order: 1,
  icon: LayoutDashboard,
  onHome: true,
  // Its tile counts what its own card lists: everything waiting on you, from whichever modules are installed.
  stat: (state, ctx, installed) => ['Waiting on you', String(waitingOf(installed, state, ctx).length)],
  Screen: Overview,
};
