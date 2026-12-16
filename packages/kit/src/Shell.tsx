import { arrivalNotices, LIVE_PAUSED, roleLabel } from '@keystone/core';
import { Button, KeyBadge, Sheet, cn } from '@keystone/ui';
import { Menu } from 'lucide-react';
import keystoneMark from '@keystone/ui/keystone-mark.png';
import { Component, useEffect, useRef, useState, useSyncExternalStore, type ErrorInfo, type ReactNode } from 'react';
import { useKeystone, useRuntime } from './context';
import type { ModuleDef } from './registry';
import { InstallNotice } from './InstallNotice';
import { IdleSignOut, SignOutButton } from './Session';
import { UpdateNotice } from './UpdateNotice';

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
      <div role="alert" className="rounded-card border border-bad/50 bg-surface p-6">
        <p className="eyebrow m-0 text-bad">{this.props.module.title}</p>{/* taste-skill-ignore: the APG brand eyebrow (docs/DESIGN.md) */}
        <h1 className="mt-2 mb-0 text-xl font-bold">This screen hit a problem</h1>
        <p className="mt-2 mb-4 text-sm text-ink-2">{this.state.error.message}. The rest of Keystone is unaffected and your data is safe.</p>
        <button type="button" className="h-9 rounded-control border border-line-bright px-3.5 text-[13px] font-semibold text-gold-bright hover:border-gold" onClick={() => this.setState({ error: null })}>
          Try again
        </button>
      </div>
    );
  }
}

const shortcutKey = () => (navigator.platform.includes('Mac') ? '⌘' : 'Ctrl+');

/** The mark and the app's name, which go to the first screen. The company's address is on its papers, not here. */
function Brand({ onGo }: { onGo?: () => void }) {
  const { registry, go } = useKeystone();

  return (
    <button type="button" onClick={() => { if (registry.modules[0]) go(registry.modules[0].id); onGo?.(); }} className="flex min-w-0 items-center gap-2.5 rounded-control text-left">
      <img src={keystoneMark} alt="" className="size-[38px] shrink-0 object-contain" />
      <span className="min-w-0">
        <span className="block font-display text-[11px] leading-tight font-bold text-ink">
          ALPHA PREMIER <span className="text-gold-bright">KEYSTONE</span>
        </span>
      </span>
    </button>
  );
}

/** Who is using Keystone and where the records are kept, signing out, the save error if any, and the keys. */
function RailFoot() {
  const { registry, ctx, kind } = useKeystone();
  const { store } = useRuntime();
  // Read as the store changes them: a save fails, or the first save replaces damaged records, a moment after any render.
  const saveError = useSyncExternalStore(store.subscribe, () => store.saveError);
  const loadError = useSyncExternalStore(store.subscribe, () => store.loadError);
  // Whether others' saves arrive as they are made, where the records are shared (docs/adr/0049).
  const live = useSyncExternalStore(store.subscribe, () => store.live);
  const mod = shortcutKey();
  // As the rules see them: under a name changed since signing in, too.
  const who = ctx.who;

  return (
    <div className="mt-auto text-[11.5px] leading-relaxed text-ink-2">
      <UpdateNotice />
      <InstallNotice />
      <p className="m-0 flex items-center gap-1.5 font-semibold text-ink">
        <span aria-hidden="true" className={cn('size-[7px] rounded-full', live ? 'bg-good' : 'bg-warn')} />
        {who ? `${who.name} · ${roleLabel(who, registry.roles)}` : 'Administrator access'}
      </p>
      <p className="m-0">{who ? 'Saved in APG\'s records in the cloud' : kind === 'desktop' ? 'Saved on this computer' : 'Browser preview · saved in this browser'}</p>
      {!live && <p role="status" className="m-0 text-pretty text-warn">{LIVE_PAUSED}</p>}
      <SignOutButton />
      {loadError && <p role="alert" className="m-0 text-pretty text-bad">{loadError}</p>}
      {saveError && <p role="alert" className="m-0 text-bad">{saveError}</p>}
      {/* A phone has no keyboard to press them on. */}
      <p className="m-0 hidden text-[11px] text-ink-3 md:block">{mod}0 home · {mod}1–{mod}{Math.min(9, registry.modules.length - 1)} screens</p>
    </div>
  );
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

    const touched = registry.modules
      .filter((m) => m.id !== open.current && entries.some((e) => m.logTags && Object.hasOwn(m.logTags, e.mod)))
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

/**
 * The screens in rail order, with their shortcut badges, and a mark on those others changed since they were last open
 * (`fresh`). `onGo` runs after one is picked: the phone's menu closes.
 */
function Screens({ fresh, onGo }: { fresh: ReadonlySet<string>; onGo?: () => void }) {
  const { registry, route, go } = useKeystone();
  const mod = shortcutKey();

  return (
    <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
      {registry.modules.map((m, i) => {
        const active = route === m.id;
        const changed = fresh.has(m.id);

        return (
          <li key={m.id}>
            <button
              type="button"
              onClick={() => { go(m.id); onGo?.(); }}
              aria-current={active ? 'page' : undefined}
              aria-label={m.soon ? `${m.title}, coming soon` : changed ? `${m.title}, changed by someone else` : undefined}
              title={i < 10 ? `${m.title} (${mod}${i})` : m.title}
              className={cn(
                'relative flex h-[38px] w-full items-center gap-2.5 rounded-control px-2.5 text-left text-[13px] font-semibold',
                active ? 'text-gold-bright' : 'text-ink-2 hover:bg-surface hover:text-ink',
              )}
            >
              <KeyBadge n={i} active={active} />
              <span className="truncate">{m.title}</span>
              {m.soon && <span aria-hidden="true" className="ml-auto shrink-0 rounded-pill border border-line px-1.5 text-[10px] leading-4 font-semibold text-ink-3">Soon</span>}
              {changed && !m.soon && <span aria-hidden="true" className="ml-auto size-[7px] shrink-0 rounded-full bg-gold-bright" />}
              {/* The one selection mark: a 1px gold line on the rail's edge. */}
              <span aria-hidden="true" className={cn('absolute top-1.5 -right-3.5 bottom-1.5 w-px bg-gold transition-opacity duration-150', active ? 'opacity-100' : 'opacity-0')} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** The rail, from 768px wide: the brand, the screens and the foot. */
function Rail({ fresh }: { fresh: ReadonlySet<string> }) {
  return (
    <nav aria-label="Keystone" className="hidden h-dvh w-[var(--size-rail)] shrink-0 flex-col gap-6 border-r border-line bg-bg py-5 pr-3.5 pl-4 md:flex">
      <Brand />
      <Screens fresh={fresh} />
      <RailFoot />
    </nav>
  );
}

/** Narrower than 768px (a phone): a bar with the brand, and the rail behind a menu button. */
function TopBar({ fresh }: { fresh: ReadonlySet<string> }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-bg px-4 py-2.5 md:hidden">
      <Brand />
      <Button size="sm" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Menu size={14} aria-hidden="true" />
        Menu
      </Button>
      <Sheet open={open} onOpenChange={setOpen} title="Keystone">
        <nav aria-label="Keystone" className="flex flex-col gap-5">
          <Screens fresh={fresh} onGo={close} />
          <RailFoot />
        </nav>
      </Sheet>
    </header>
  );
}

export function Shell() {
  const { registry, route, go } = useKeystone();
  const active = registry.modules.find((m) => m.id === route) ?? registry.modules[0];
  const fresh = useArrivals();

  // ⌘/Ctrl + number opens the module at that rail position.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      const n = Number(e.key);

      if (!Number.isInteger(n) || !registry.modules[n]) return;
      e.preventDefault();
      go(registry.modules[n].id);
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [registry, go]);

  useEffect(() => {
    document.getElementById('main')?.scrollTo({ top: 0 });
  }, [route]);

  return (
    // Installed on a phone or tablet, Keystone runs under the status bar and round the notch: it keeps clear of them.
    <div className="flex h-dvh flex-col overflow-hidden pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] md:flex-row">
      <TopBar fresh={fresh} />
      <Rail fresh={fresh} />
      <main id="main" className="min-w-0 flex-1 overflow-y-auto">
        {active ? (
          <div key={active.id} className="mx-auto max-w-[var(--size-content)] px-4 pt-5 pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:px-8 md:pt-7 motion-safe:animate-[fade-in_180ms_ease-out]">
            <ModuleBoundary module={active}>
              <active.Screen />
            </ModuleBoundary>
          </div>
        ) : (
          <p className="m-8 text-ink-2">No screens are installed. Add a module to apps/keystone/src/modules.ts.</p>
        )}
      </main>
      <IdleSignOut />
    </div>
  );
}
