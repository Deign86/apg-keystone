import { useNotify } from '@keystone/ui';
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode,
} from 'react';
import { changedElsewhere, companyOf, DEADLINES, SERVICES, signatureOf, signatureOffsetOf, signatureSizeOf, type Change, type SignatureOffset, type Connector, type ConnectorEnv, type ConnectorUpdate, type Ctx, type ServiceName, type ServiceProviders, type SystemBridge, type TerminalState } from '@keystone/core';
import type { Platform, StoredFiles } from './platform';
import { closedTags, findService, providersFor, registryFor, type ModuleApp, type ModuleDef, type Registry } from './registry';
import { startScreenOf } from './start-screen';
import type { KeystoneStore, Outcome } from './store';

/** Asking the person where to save a file, or for one to open. */
export interface Files {
  /** Asks where to save, then writes. Returns the file's name, or null if cancelled. */
  save: Platform['saveFile'];
  /** Asks for one file and reads it. Null if cancelled. */
  open: Platform['openFile'];
  /** Asks for any number of files, each read when asked for. None if cancelled. */
  openMany: Platform['openFiles'];
  /** Prints the page to a PDF, as Print would (`Platform.printPdf`). Absent where the platform cannot. */
  printPdf?: () => Promise<Uint8Array>;
}

/** The card photos kept beside the records. Read one with `usePhoto`. */
export interface Photos {
  put: Platform['putPhoto'];
}

/** Everything Keystone holds, replaced at once from a backup. Half-filled forms are dropped with it. */
export interface Backup {
  restore(next: TerminalState): void;
}

/** What a screen may do to the machine: each capability by name, never the store or the platform themselves. */
interface Capabilities {
  files: Files;
  /** Files kept for records, in the cloud or on this computer (`Platform.storedFiles`). Absent where none can be. */
  stored?: StoredFiles;
  photos: Photos;
  backup: Backup;
  /** Where the records are kept when nobody signs in: this computer's data folder, or this browser. */
  kind: Platform['kind'];
}

interface KeystoneContextValue {
  store: KeystoneStore;
  registry: Registry;
  platform: Platform;
  capabilities: Capabilities;
  /** The services the platform offers beside the modules' (`Platform.provides`). */
  offered: ServiceProviders;
  /** The modules whose services a screen may ask for (`providersFor`): more than the screens a role opens. */
  providers: ModuleDef[];
  /** The log tags of the screens the member's role does not open (`closedTags`). */
  untold: ReadonlySet<string>;
  route: string;
  go: (id: string) => void;
}

function capabilitiesOf(store: KeystoneStore): Capabilities {
  const p = store.platform;
  const printPdf = p.printPdf?.bind(p);

  return {
    files: { save: (name, bytes, filters) => p.saveFile(name, bytes, filters), open: (filters) => p.openFile(filters), openMany: (filters) => p.openFiles(filters), ...(printPdf && { printPdf }) },
    photos: { put: (name, bytes) => p.putPhoto(name, bytes) },
    ...(p.storedFiles && { stored: p.storedFiles }),
    backup: { restore: (next) => store.replaceAll(next) },
    kind: p.kind,
  };
}

/**
 * What the platform offers, as a part is handed it. The accounts service is the platform's own, with one thing added:
 * when the member signed in changes their name or their bank account, the rules' context follows, so the rail and the
 * caller's log line (docs/adr/0020) carry the new name, and their next request for funds the account (docs/adr/0052).
 */
function offeredBy(store: KeystoneStore): ServiceProviders {
  const offered = store.platform.provides ?? {};
  const accounts = offered[SERVICES.accounts];

  if (!accounts) return offered;

  return {
    ...offered,
    [SERVICES.accounts]: {
      ...accounts,
      rename: async (name) => {
        await accounts.rename(name);

        if (store.ctx.who) store.ctx = { ...store.ctx, who: { ...store.ctx.who, name } };
      },
      // The rules' context follows a member's own bank account too, so their next request for funds starts with it.
      ...(accounts.setBank && {
        setBank: async (bank) => {
          await accounts.setBank?.(bank);

          if (!store.ctx.who) return;
          const { bank: _old, ...who } = store.ctx.who;

          store.ctx = { ...store.ctx, who: bank ? { ...who, bank: { ...bank } } : who };
        },
      }),
      // And the signature they linked, so what they sign next carries its name (docs/adr/0058).
      ...(accounts.setSignatory && {
        setSignatory: async (name) => {
          await accounts.setSignatory?.(name);

          if (!store.ctx.who) return;
          const { signatory: _old, ...who } = store.ctx.who;

          store.ctx = { ...store.ctx, who: name ? { ...who, signatory: name } : who };
        },
      }),
      // The CEO linking their own account from Company Details moves it the same way.
      ...(accounts.linkSignatory && {
        linkSignatory: async (uid, name) => {
          await accounts.linkSignatory?.(uid, name);

          if (store.ctx.who?.uid !== uid) return;
          const { signatory: _old, ...who } = store.ctx.who;

          store.ctx = { ...store.ctx, who: name ? { ...who, signatory: name } : who };
        },
      }),
    },
  };
}

const KeystoneContext = createContext<KeystoneContextValue | null>(null);

export function KeystoneProvider({ store, registry: installed, children }: { store: KeystoneStore; registry: Registry; children: ReactNode }) {
  // The screens the member signed in opens: one given to members only for those given it (docs/adr/0059), and the rest
  // as their role opens them (docs/adr/0072). Their role and what the CEO gave them are read once, at sign-in, so the
  // rail is the same until the next start.
  const registry = useMemo(() => registryFor(installed, store.ctx.who), [installed, store]);
  const providers = useMemo(() => providersFor(installed, store.ctx.who), [installed, store]);
  const untold = useMemo(() => closedTags(installed, store.ctx.who), [installed, store]);
  // The route lives in the address (#vouchers), so screens can be linked to and reloads keep their place.
  const known = useCallback((id: string) => registry.modules.some((m) => m.id === id), [registry]);

  const [route, setRoute] = useState(() => {
    const fromHash = location.hash.slice(1);

    return known(fromHash) ? fromHash : startScreenOf(registry.modules);
  });

  const go = useCallback((id: string) => {
    if (!known(id)) return;
    setRoute(id);
    history.replaceState(null, '', `#${id}`);
  }, [known]);

  useEffect(() => {
    const onHash = () => {
      const id = location.hash.slice(1);

      if (known(id)) setRoute(id);
    };

    window.addEventListener('hashchange', onHash);

    return () => window.removeEventListener('hashchange', onHash);
  }, [known]);
  const capabilities = useMemo(() => capabilitiesOf(store), [store]);
  const offered = useMemo(() => offeredBy(store), [store]);
  const value = useMemo(() => ({ store, registry, platform: store.platform, capabilities, offered, providers, untold, route, go }), [store, registry, capabilities, offered, providers, untold, route, go]);

  return <KeystoneContext.Provider value={value}>{children}</KeystoneContext.Provider>;
}

function useCtx() {
  const v = useContext(KeystoneContext);

  if (!v) throw new Error('useKeystone outside KeystoneProvider');

  return v;
}

/** The store and the platform themselves, for the kit's own shell (saving, signing out, updating). Never for a screen. */
export function useRuntime() {
  const { store, platform, untold } = useCtx();

  return { store, platform, untold };
}

/**
 * The state, the rules' context, `run`, which applies a rule, shows its result and returns the state after it, and the
 * capabilities a screen may use: files, photos, the backup.
 */
export function useKeystone() {
  const { store, registry, capabilities, route, go } = useCtx();
  const state = useSyncExternalStore(store.subscribe, store.getState);
  const ctx = useSyncExternalStore(store.subscribe, () => store.ctx);
  const notify = useNotify();

  const run = useCallback(<T,>(rule: (s: TerminalState, ctx: Ctx) => Change<T>): Outcome<T> => {
    const r = store.run(rule);

    // A rule with nothing to say (a count stepped up, a box ticked) changes the records without a word.
    if (r.ok) {
      if (r.message) notify(r.message);
    } else notify(r.error, 'error');

    return r;
  }, [store, notify]);

  return { state, ctx, run, registry, route, go, notify, ...capabilities };
}

/** The app as a module sees it: navigation, drafts, and whether another module is installed. */
export function useModuleApp(): ModuleApp {
  const { store, registry, providers, offered, go } = useCtx();
  const state = useSyncExternalStore(store.subscribe, store.getState);
  const ctx = useSyncExternalStore(store.subscribe, () => store.ctx);

  return useMemo(() => ({
    go,
    has: (id: string) => registry.modules.some((m) => m.id === id),
    setDraft: <T,>(key: string, draft: T) => store.setDraft(key, draft),
    // A module's first; then the platform's own (the accounts, with a sign-in).
    service: <N extends ServiceName>(name: N) => findService(providers, name) ?? offered[name],
    state,
    ctx,
  }), [go, registry, providers, offered, store, state, ctx]);
}

/** The screens someone else changed since they were last opened here (docs/adr/0049): the shell keeps them. */
export const ChangedScreens = createContext<ReadonlySet<string>>(new Set());

/** The ids of the screens someone else changed and nobody here has opened since, for a screen that lists others. */
export const useChangedScreens = () => useContext(ChangedScreens);

const noSubscribe = () => () => {};
const noState = () => null;

export interface SignatureSize {
  /** A share of the standard height: 1 unless it was resized. */
  size: number;
  /** How far it is moved from its place on its line, in rem: none unless it was moved. */
  offset: SignatureOffset;
  /** Keeps a new size for this signatory, on every paper; missing where whoever is signed in may not. */
  resize?: (size: number) => void;
  /** Keeps a new place for this signatory's signature, on every paper; missing where whoever is signed in may not. */
  move?: (offset: SignatureOffset) => void;
}

/**
 * How large a signatory's signature is drawn (a share of the standard height), and, where whoever is signed in may
 * resize it, a way to (the company module's `SERVICES.signatureSizes`). Outside the app, as a paper in a test, the
 * standard size and no way to resize.
 */
export function useSignatureSize(who: string): SignatureSize {
  const v = useContext(KeystoneContext);
  const state = useSyncExternalStore(v?.store.subscribe ?? noSubscribe, v?.store.getState ?? noState);

  if (!v || !state) return { size: 1, offset: { x: 0, y: 0 } };
  const company = companyOf(state);
  const size = signatureSizeOf(company, who);
  const offset = signatureOffsetOf(company, who);
  const sizes = findService(v.providers, SERVICES.signatureSizes);

  if (!sizes?.canResize(v.store.ctx) || !signatureOf(company, who)) return { size, offset };

  return {
    size,
    offset,
    resize: (next) => { v.store.run((s, c) => sizes.resize(s, who, next, c)); },
    move: (next) => { v.store.run((s, c) => sizes.move(s, who, next, c)); },
  };
}

/** A form draft that survives switching screens. */
export function useDraft<T>(key: string, make: () => T): [T, (next: T) => void] {
  const { store } = useCtx();
  const [value, setValue] = useState<T>(() => store.draft(key, make));
  const first = useRef(make);

  // Put in place from outside while its screen is open: Go to a screen finding a record of the screen already shown.
  useEffect(() => store.watchDraft(key, () => setValue(() => store.draft(key, first.current))), [store, key]);

  const set = useCallback((next: T) => {
    store.setDraft(key, next);
    setValue(next);
  }, [store, key]);

  return [value, set];
}

/** The saved record a form holds: its number, as the form names it, and how to find it in a state. */
export interface HeldRecord {
  label: string;
  /** The record in `s`, or undefined when it is not there (deleted). */
  find: (s: TerminalState) => object | undefined;
}

/**
 * Whether someone else changed the saved record a form holds since the form opened it (docs/adr/0049): core's sentence
 * saying so, or null. The form keeps what it holds, so nothing changes under the person typing; they are told instead.
 * A change saved here (the form's own save) clears it. Outside the app, as a form in a test, never anything.
 */
export function useChangedElsewhere(held: HeldRecord | undefined): string | null {
  const store = useContext(KeystoneContext)?.store;
  const [said, setSaid] = useState<string | null>(null);
  // The latest `find`, read when the store changes: not the one of the render that subscribed.
  const latest = useRef(held);
  latest.current = held;
  const label = held?.label;

  useEffect(() => {
    setSaid(null);

    if (!store || !label) return;
    const text = () => JSON.stringify(latest.current?.find(store.state) ?? null);
    let seen = text();

    const stop = store.subscribe(() => {
      const now = text();

      if (now === seen) return;
      seen = now;
      setSaid(store.lastChange === 'elsewhere' ? changedElsewhere(label) : null);
    });

    return () => { stop(); };
  }, [store, label]);

  return said;
}

/** What a connector is handed: the operating system and nothing else of the platform (no records, accounts or session). */
function systemOf(p: Platform): SystemBridge {
  return {
    platform: p.platform,
    // Read when asked: the desktop learns its processor a moment after it starts.
    get arch() { return p.arch; },
    latestRelease: p.latestRelease?.bind(p),
    installFrom: p.installFrom?.bind(p),
    locateApp: (locator) => p.locateApp(locator),
    launchApp: (app) => p.launchApp(app),
    openUrl: (url) => p.openUrl(url),
  };
}

/**
 * Runs one connector call. It has a few seconds (`DEADLINES.answerMs`), unless it says it is doing something slow
 * (`env.slow`): then it has the time a download needs (`DEADLINES.installMs`), and `doing` hears what to show meanwhile.
 * Work that answers after its deadline is ignored; the native download has given up by then (core's `DEADLINES`).
 */
function useConnectorCall() {
  const { platform } = useCtx();

  return useCallback(async <T,>(name: string, doing: ((what: string) => void) | undefined, work: (env: ConnectorEnv) => Promise<T>): Promise<T> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let late: (e: Error) => void = () => {};
    const deadline = new Promise<never>((_, reject) => { late = reject; });

    const within = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => late(new Error(`${name} did not answer within ${ms >= 60_000 ? `${Math.round(ms / 60_000)} minutes` : `${Math.round(ms / 1000)} seconds`}.`)), ms);
    };

    within(DEADLINES.answerMs);

    try {
      return await Promise.race([work({ system: systemOf(platform), slow: (what) => { within(DEADLINES.installMs); doing?.(what); } }), deadline]);
    } finally {
      clearTimeout(timer);
    }
  }, [platform]);
}

/** Opens a connected system's app, and says what happened when it did something else or could not. */
export function useOpenConnector() {
  const call = useConnectorCall();
  const notify = useNotify();

  return useCallback(async (c: Connector, doing?: (what: string) => void) => {
    try {
      const said = await call(c.name, doing, (env) => c.open(env));

      if (said) notify(said);
    } catch (e) {
      notify(e instanceof Error ? e.message : `${c.name} did not open.`, 'error');
    }
  }, [call, notify]);
}

/**
 * How often a shortcut on screen asks again whether its app has a newer version. Home is often left open all day; the
 * desktop platform answers a repeated question about one release from memory for ten minutes, so GitHub's limit of 60
 * an hour from one office holds.
 */
export const CONNECTOR_CHECK_EVERY_MS = 60 * 60 * 1000;

/**
 * The newer version of a connected app that Keystone can install; null when there is none, or Keystone cannot tell.
 * Asked when the shortcut shows and every `CONNECTOR_CHECK_EVERY_MS` while it stays (docs/adr/0035). A check that
 * fails keeps what the last one found. `install` fetches and opens its installer.
 */
export function useConnectorUpdate(c: Connector) {
  const call = useConnectorCall();
  const notify = useNotify();
  const [update, setUpdate] = useState<ConnectorUpdate | null>(null);

  useEffect(() => {
    const ask = c.update;

    if (!ask) return;
    let alive = true;

    const look = () => {
      void call(c.name, undefined, (env) => ask(env)).then(
        (u) => { if (alive) setUpdate(u); },
        // Never a reason the shortcut fails, but never dropped without a word either.
        (cause: unknown) => console.warn(`Keystone could not check ${c.name} for an update; it tries again within the hour.`, cause),
      );
    };

    look();
    const every = setInterval(look, CONNECTOR_CHECK_EVERY_MS);

    return () => {
      alive = false;
      clearInterval(every);
    };
  }, [c, call]);

  const install = useCallback(async (doing?: (what: string) => void) => {
    if (!update) return;

    try {
      const said = await call(c.name, doing, (env) => update.install(env));

      if (said) notify(said);
      setUpdate(null);
    } catch (e) {
      notify(e instanceof Error ? e.message : `${c.name} could not be updated.`, 'error');
    }
  }, [c, call, notify, update]);

  return update ? { version: update.version, install } : null;
}

/** A photo from the photo folder as an object URL, or null. */
export function usePhoto(name: string | undefined) {
  const { platform } = useCtx();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let made: string | null = null;

    if (!name) {
      setUrl(null);

      return;
    }

    platform.photoUrl(name).then((u) => {
      made = u;

      if (alive) setUrl(u);
    });

    return () => {
      alive = false;

      if (made) URL.revokeObjectURL(made);
    };
  }, [platform, name]);

  return url;
}
