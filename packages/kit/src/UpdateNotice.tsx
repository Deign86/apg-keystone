import { sentenceOf } from '@keystone/core';
import { Button } from '@keystone/ui';
import { RotateCw } from 'lucide-react';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useRuntime } from './context';
import type { AppUpdate } from './platform';

/** As the attendance app does: the first check soon after start, then every 8 hours. */
export const FIRST_CHECK_MS = 4_000;
export const CHECK_EVERY_MS = 8 * 60 * 60 * 1000;

type UpdateState =
  | { step: 'idle' }
  | { step: 'ready'; update: AppUpdate }
  | { step: 'installing'; update: AppUpdate; done: number | null }
  | { step: 'failed'; update: AppUpdate; error: string };

/** The version running ("0.1.2"), or null until it is read, and where it cannot be. */
export function useAppVersion(): string | null {
  const { platform } = useRuntime();
  const updater = platform.updater;
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    if (!updater) return;
    let live = true;

    updater.currentVersion().then((v) => { if (live) setCurrent(v); }, () => {});

    return () => { live = false; };
  }, [updater]);

  return current;
}

/** A newer Keystone, as it stands: none found, ready, being installed, or not installed and why. */
export interface AppUpdateNews {
  state: UpdateState;
  install(update: AppUpdate): Promise<void>;
}

const UpdateContext = createContext<AppUpdateNews | null>(null);

/** What is known of a newer Keystone, wherever it shows: one check for all. Null where Keystone cannot update itself. */
export const useAppUpdate = () => useContext(UpdateContext);

/**
 * Looks for a newer Keystone while the app is open, once for every place that shows it (the rail, the device's page).
 * Checks quietly in the background (being offline never interrupts work); installing writes the last save first, then
 * the app restarts into the new version.
 */
export function UpdateCheck({ children }: { children: ReactNode }) {
  const { platform, store } = useRuntime();
  const updater = platform.updater;
  const [state, setState] = useState<UpdateState>({ step: 'idle' });
  const installing = useRef(false);

  useEffect(() => {
    if (!updater) return;
    let live = true;

    const look = async () => {
      if (installing.current) return;

      try {
        const update = await updater.check();

        if (live && update && !installing.current) setState({ step: 'ready', update });
      } catch (e) {
        console.warn('Keystone could not check for updates; it tries again later.', e);
      }
    };

    const first = setTimeout(look, FIRST_CHECK_MS);
    const every = setInterval(look, CHECK_EVERY_MS);

    return () => {
      live = false;
      clearTimeout(first);
      clearInterval(every);
    };
  }, [updater]);

  const news = useMemo<AppUpdateNews | null>(() => updater ? {
    state,
    install: async (update) => {
      installing.current = true;
      setState({ step: 'installing', update, done: null });

      try {
        await store.flush();
        await update.install((done) => setState({ step: 'installing', update, done }));
      } catch (e) {
        installing.current = false;
        setState({ step: 'failed', update, error: sentenceOf(e) });
      }
    },
  } : null, [updater, store, state]);

  return <UpdateContext.Provider value={news}>{children}</UpdateContext.Provider>;
}

/**
 * That a newer Keystone is ready, its button and how far it has come. Nothing until there is one. For a card of the
 * place that shows it, which says it aloud or not.
 */
export function UpdateOffer() {
  const { platform } = useRuntime();
  const news = useAppUpdate();

  if (!news || news.state.step === 'idle') return null;
  const { state, install } = news;
  const { update } = state;
  const { notesUrl } = update;

  return (
    <>
      <p className="m-0 text-[13px] font-semibold text-ink">Keystone {update.version} is ready.</p>
      {state.step === 'installing' && (
        <p className="m-0 mt-1 text-ink-2">
          {state.done === 1 ? 'Installing. Keystone restarts by itself.' : `Downloading${state.done === null ? '…' : ` ${Math.round(state.done * 100)}%`}`}
        </p>
      )}
      {state.step === 'failed' && <p role="alert" className="m-0 mt-1 text-bad">The update did not install: {state.error}</p>}
      {state.step !== 'installing' && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Button size="sm" onClick={() => void install(update)}>{state.step === 'failed' ? 'Try again' : 'Update and restart'}</Button>
          {notesUrl && <Button size="sm" kind="quiet" onClick={() => void platform.openUrl(notesUrl)}>What’s new</Button>}
        </div>
      )}
    </>
  );
}

/**
 * A newer Keystone, when it is out, in the rail's foot. In the rail narrowed to its icons (`narrow`), it is a mark that
 * opens the rail (`onOpen`), and its sentence is read aloud.
 */
export function UpdateNotice({ narrow = false, onOpen }: { narrow?: boolean; onOpen?: () => void } = {}) {
  const news = useAppUpdate();

  if (!news || news.state.step === 'idle') return null;
  const { update } = news.state;

  if (narrow) {
    return (
      <>
        <p role="status" className="sr-only">Keystone {update.version} is ready.</p>
        <button type="button" onClick={onOpen} aria-label="Open the rail to update Keystone" className="relative grid size-10 place-items-center rounded-control text-gold-bright hover:bg-surface">
          <RotateCw size={18} strokeWidth={1.75} aria-hidden="true" />
          <span aria-hidden="true" className="absolute top-2 right-2 size-[7px] rounded-full bg-gold-bright" />
        </button>
      </>
    );
  }

  return (
    <div role="status" className="rounded-card bg-surface-2 p-2.5 text-ink">
      <UpdateOffer />
    </div>
  );
}
