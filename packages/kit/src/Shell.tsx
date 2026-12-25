import { arrivalNotices } from '@keystone/core';
import { Button, Drawer, Palette, Sheet, cn } from '@keystone/ui';
import { Menu, UserRound } from 'lucide-react';
import { Component, useEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from 'react';
import { ChangedScreens, useKeystone, useModuleApp, useRuntime } from './context';
import { RAIL_KEYS, railEntryOf, railOf, useRailPrefs, type RailLayout } from './rail-layout';
import { Brand, COLUMN, GoToButton, modKey, Rail, RailFoot, RailList, RailPinned, RailScroll, shortcut, useHeldKeys } from './Rail';
import type { ModuleDef } from './registry';
import { IdleSignOut } from './Session';
import { UpdateCheck } from './UpdateNotice';

/** One module failing to render shows its own error; the rail and every other module keep working. */
interface BoundaryState { error: Error | null }

class ModuleBoundary extends Component<{ module: ModuleDef; children: ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`Module ${this.props.module.id} failed`, error, info.componentStack);
  }
  componentDidUpdate(prev: { module: ModuleDef }) {
    if (prev.module.id !== this.props.module.id && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div role="alert" className="plane rounded-card p-6">
        <p className="eyebrow m-0 text-bad">{this.props.module.title}</p>
        <h1 className="mt-2 mb-0 text-xl font-bold">This screen hit a problem</h1>
        <p className="mt-2 mb-4 text-sm text-ink-2">{this.state.error.message}. The rest of Keystone is unaffected and your data is safe.</p>
        <button type="button" className="h-9 rounded-control bg-ink/8 px-3.5 text-[13px] font-semibold text-ink hover:bg-ink/14" onClick={() => this.setState({ error: null })}>
          Try again
        </button>
      </div>
    );
  }
}

/** A module's screen, its failures its own: for a screen that shows others', as Settings shows its pages (docs/adr/0081). */
export function ModuleScreen({ module: m }: { module: ModuleDef }) {
  return <ModuleBoundary module={m}><m.Screen /></ModuleBoundary>;
}

/**
 * What arrives from others' saves (docs/adr/0049): each change told quietly as it arrives, in its Activity Log line, and
 * the screens it changed (by their log tags) marked in the rail until they are opened. Returns those screens' ids.
 */
function useArrivals(): ReadonlySet<string> {
  const { registry, route, notify } = useKeystone();
  const { store, untold } = useRuntime();
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set());
  // The screen open when something arrives, read then: it is not marked, the person is looking at it.
  const open = useRef(route);
  open.current = route;

  useEffect(() => store.onArrival((arrived) => {
    // What was saved on a screen the member's role does not open is not told to them (docs/adr/0072).
    const entries = untold.size ? arrived.filter((e) => !untold.has(e.mod)) : arrived;

    for (const sentence of arrivalNotices(entries, store.ctx.who)) notify(sentence, 'info');

    // A screen of one's own shows only them, so what someone else changed on theirs is not a change to it.
    const touched = registry.modules
      .filter((m) => m.section !== 'account' && m.id !== open.current && entries.some((e) => m.logTags && Object.hasOwn(m.logTags, e.mod)))
      .map((m) => m.id);

    if (touched.length) setFresh((f) => new Set([...f, ...touched]));
  }), [store, registry, untold, notify]);

  // Opening a marked screen is seeing what arrived on it.
  useEffect(() => {
    setFresh((f) => {
      if (!f.has(route)) return f;
      const left = new Set(f);

      left.delete(route);

      return left;
    });
  }, [route]);

  return fresh;
}

/** A phone, narrower than 768px: a bar with the brand, and the rail's list and foot in a drawer behind a menu button. */
function TopBar({ layout, fresh, onGoTo }: { layout: RailLayout; fresh: ReadonlySet<string>; onGoTo: () => void }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <header className="flex shrink-0 items-center justify-between gap-3 bg-rail px-4 py-2.5 md:hidden">
      <Brand />
      <Button size="sm" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Menu size={14} aria-hidden="true" />
        Menu
      </Button>
      <Drawer open={open} onOpenChange={setOpen} title="Keystone" header={<Brand onGo={close} />}>
        {/* Across the drawer's whole width, so a column that scrolls (on a phone on its side) cuts nothing off at its edge. */}
        <nav aria-label="Keystone" className={cn('-mx-3 flex min-h-0 flex-1 flex-col gap-3 px-3', COLUMN)}>
          <GoToButton onOpen={() => { close(); onGoTo(); }} />
          {/* As in the rail: no scroll bar, and the list reaches the drawer's edge, where the selection mark is. */}
          <RailScroll className="-mr-3 -ml-1" inner="pr-3.5 pl-1">
            <RailList layout={layout} fresh={fresh} keys={false} onGo={close} />
          </RailScroll>
          <RailPinned layout={layout} fresh={fresh} keys={false} onGo={close} />
          <RailFoot layout={layout} keys={false} onGo={close} />
        </nav>
      </Drawer>
    </header>
  );
}

/** What the keys do, from the menu under the person's name or ⌘/Ctrl+/. */
function ShortcutsSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const k = modKey();

  const rows: [string, string][] = [
    [`${k} K`, 'Go to a screen by typing part of its name'],
    [`${k} 0–9`, 'Open the screen with that number in the rail'],
    [`Hold ${k}`, 'Show each screen’s number in the rail'],
    [`${k} B`, 'Narrow the rail to its icons, or open it again'],
    [`${k} /`, 'These shortcuts'],
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Keyboard shortcuts">
      <table className="w-full border-collapse text-[13px]">
        <caption className="sr-only">Keyboard shortcuts</caption>
        <tbody>
          {rows.map(([keys, does]) => (
            <tr key={keys} className="border-t border-line first:border-t-0">
              <th scope="row" className="w-24 py-2.5 pr-4 text-left align-top font-normal whitespace-nowrap">
                <kbd className="rounded-pill bg-ink/8 px-1.5 font-body text-[12px] text-ink">{keys}</kbd>
              </th>
              <td className="py-2.5 text-ink-2">{does}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Sheet>
  );
}

export function Shell() {
  const { registry, route, go, state, ctx } = useKeystone();
  const app = useModuleApp();
  const active = registry.modules.find((m) => m.id === route) ?? registry.modules[0];
  const layout = useMemo(() => railOf(registry.modules), [registry.modules]);
  // A page of Settings is drawn by Settings, which stays as it is from one page to the next.
  const shown = active && (registry.modules.find((m) => m.id === railEntryOf(layout, active.id)) ?? active);
  const fresh = useArrivals();
  const keys = useHeldKeys();
  const prefs = useRailPrefs();
  const { toggle } = prefs;
  const [goingTo, setGoingTo] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);

  // The keys: ⌘/Ctrl + a number opens the screen at that place in the rail, K goes to any screen by name, B narrows
  // the rail, / lists them.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      const key = e.key.toLowerCase();
      const n = Number(e.key);

      if (/^\d$/.test(e.key)) {
        if (!layout.keyed[n]) return;
        e.preventDefault();
        go(layout.keyed[n].id);
      } else if (key === 'k') {
        e.preventDefault();
        setGoingTo(true);
      } else if (key === 'b') {
        e.preventDefault();
        toggle();
      } else if (key === '/') {
        e.preventDefault();
        setShortcuts(true);
      }
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [layout, go, toggle]);

  useEffect(() => {
    document.getElementById('main')?.scrollTo({ top: 0 });
  }, [route]);

  // The window, the taskbar and a browser's tab say which screen this is.
  useEffect(() => {
    if (active) document.title = `${active.title} · Keystone`;
  }, [active]);

  // Narrowed, the rail is 72px wide, and whatever sits beside it (the toasts) follows.
  useEffect(() => {
    const root = document.documentElement;

    if (prefs.collapsed) root.dataset.rail = 'narrow';
    else delete root.dataset.rail;

    return () => { delete root.dataset.rail; };
  }, [prefs.collapsed]);

  const choices = useMemo(() => [...new Set([...layout.keyed, ...layout.pages, ...layout.account])].map((m) => {
    const n = layout.keyed.indexOf(m);
    const Icon = m.icon;
    const section = layout.pages.includes(m) ? layout.settings?.title : layout.groups.find((g) => g.modules.includes(m))?.title;

    return {
      id: m.id,
      label: m.title,
      // Found by its tag in the log and on its papers too: "CV", "RF", "DTR".
      also: [section, m.short, m.id, ...Object.entries(m.logTags ?? {}).flat(), m.soon && 'coming soon'].filter(Boolean).join(' '),
      hint: n >= 0 && n < RAIL_KEYS ? shortcut(String(n)) : undefined,
      icon: Icon ? <Icon size={16} strokeWidth={1.75} aria-hidden="true" /> : undefined,
    };
  }), [layout]);

  // What a screen finds inside it: an intern by name, which opens their record.
  const found = useMemo(() => (goingTo ? registry.modules.flatMap((m) => (m.soon ? [] : m.finds?.(state, ctx) ?? []).map((f) => ({
    id: `${m.id}:${f.id}`, label: f.label, also: f.also, hint: m.title, icon: <UserRound size={16} strokeWidth={1.75} aria-hidden="true" />,
  }))) : []), [goingTo, registry.modules, state, ctx]);

  const pick = (id: string) => {
    const at = id.indexOf(':');

    if (at < 0) go(id);
    else registry.modules.find((m) => m.id === id.slice(0, at))?.openFound?.(id.slice(at + 1), app);
  };

  return (
    <UpdateCheck>
    <ChangedScreens.Provider value={fresh}>
    {/* Installed on a phone or tablet, Keystone runs under the status bar and round the notch: it keeps clear of them. */}
    <div className="flex h-[var(--window-h)] flex-col overflow-hidden pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] md:flex-row">
      <TopBar layout={layout} fresh={fresh} onGoTo={() => setGoingTo(true)} />
      <Rail
        layout={layout}
        fresh={fresh}
        keys={keys}
        collapsed={prefs.collapsed}
        folded={prefs.folded}
        onFold={prefs.fold}
        onToggle={toggle}
        onGoTo={() => setGoingTo(true)}
        onShortcuts={() => setShortcuts(true)}
      />
      {/* Relative, so what is positioned in a screen (words for screen readers) scrolls with it, not with the window. */}
      <main id="main" tabIndex={-1} className="relative min-w-0 flex-1 overflow-y-auto outline-none md:scroll-pb-24">
        {shown ? (
          <div key={shown.id} className="mx-auto max-w-[var(--size-content)] px-4 pt-4 pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:px-8 md:pt-6 motion-safe:animate-[fade-in_180ms_ease-out]">
            <ModuleScreen module={shown} />
          </div>
        ) : (
          <p className="m-8 text-ink-2">No screens are installed. Add a module to apps/keystone/src/modules.ts.</p>
        )}
      </main>
      <Palette
        open={goingTo}
        onOpenChange={setGoingTo}
        title="Go to a screen"
        placeholder={found.length ? 'Type a screen’s or an intern’s name' : 'Type part of a screen’s name'}
        items={[...choices, ...found]}
        onPick={pick}
        empty={found.length ? 'No screen or intern has that name.' : 'No screen has that name.'}
        focusAfter={() => document.getElementById('main')}
      />
      <ShortcutsSheet open={shortcuts} onOpenChange={setShortcuts} />
      <IdleSignOut />
    </div>
    </ChangedScreens.Provider>
    </UpdateCheck>
  );
}
