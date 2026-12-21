import { sentenceOf } from '@keystone/core';
import { Button } from '@keystone/ui';
import { RotateCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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

/** "Keystone 0.1.2", the version running, in the menu under the name of whoever uses it. Nothing where it cannot be read. */
export function AppVersion() {
  const { platform } = useRuntime();
  const updater = platform.updater;
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    if (!updater) return;
    let live = true;

    updater.currentVersion().then((v) => { if (live) setCurrent(v); }, () => {});

    return () => { live = false; };
  }, [updater]);

  return current ? <p className="m-0">Keystone {current}</p> : null;
}

/**
 * A newer Keystone, when it is out, in the rail's foot. Checks quietly in the background (being offline never
 * interrupts work); installing writes the last save first, then the app restarts into the new version. Shows nothing
 * where the platform cannot update (the browser preview). In the rail narrowed to its icons (`narrow`), it is a mark
 * that opens the rail (`onOpen`), and its sentence is read aloud.
 */
export function UpdateNotice({ narrow = false, onOpen }: { narrow?: boolean; onOpen?: () => void } = {}) {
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

  if (!updater) return null;

  const install = async (update: AppUpdate) => {
    installing.current = true;
    setState({ step: 'installing', update, done: null });

    try {
      await store.flush();
      await update.install((done) => setState({ step: 'installing', update, done }));
    } catch (e) {
      installing.current = false;
      setState({ step: 'failed', update, error: sentenceOf(e) });
    }
  };

  const update = state.step === 'idle' ? null : state.update;
  const notesUrl = update?.notesUrl;

  if (!update) return null;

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
    <div role="status" className="rounded-card border border-line-bright bg-surface p-2.5 text-ink">
      <p className="m-0 text-[13px] font-semibold">Keystone {update.version} is ready.</p>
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
    </div>
  );
}
