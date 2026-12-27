import { AlertSheet, Button } from '@keystone/ui';
import { LogOut } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRuntime } from './context';

// Signing out of the records in the cloud (docs/adr/0012): in the rail's menu under the name of whoever is signed in
// (docs/adr/0075), and on its own once Keystone has sat
// unused for the session's idleMs, with a minute's warning first. Nothing shows without a sign-in.

/** How long before signing out by itself Keystone says so, with a way to stay. */
const WARN_BEFORE_MS = 60_000;

/** How often it looks at the clock. A timer stops while the computer sleeps, so the time is read, never counted. */
const LOOK_EVERY_MS = 1_000;

/** How often it tells the session it is in use, so a restart knows when it was last used. */
export const NOTE_USE_EVERY_MS = 30_000;

/** What counts as using Keystone. While the warning shows, only a key press or a click does. */
const USE = ['pointerdown', 'keydown', 'pointermove', 'wheel', 'scroll', 'touchstart'] as const;
const ANSWER = new Set(['pointerdown', 'keydown']);

/** Whether it answers "Still there?" with yes: a press or a key, and not one on the way to "Sign out now". */
function stays(e: Event): boolean {
  if (!ANSWER.has(e.type) || (e.target instanceof Element && e.target.closest('[data-leaves]'))) return false;

  return !(e instanceof KeyboardEvent && (e.key === 'Tab' || e.key === 'Shift'));
}

/** Writes the last save, then signs out once, however many times it is asked. */
function useSignOut() {
  const { platform, store } = useRuntime();
  const session = platform.session;
  const leaving = useRef(false);

  return useCallback(async () => {
    if (!session || leaving.current) return;
    leaving.current = true;
    await store.flush();
    await session.signOut();
  }, [session, store]);
}

/** "Sign out" in the rail's menu under the name of whoever is signed in. */
export function SignOutButton() {
  const { platform } = useRuntime();
  const signOut = useSignOut();

  if (!platform.session) return null;

  return (
    <button type="button" onClick={() => void signOut()} className="flex h-9 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-[13px] font-semibold text-ink hover:bg-ink/6">
      <span aria-hidden="true" className="grid size-[22px] shrink-0 place-items-center"><LogOut size={16} strokeWidth={1.75} /></span>
      Sign out
    </button>
  );
}

/** Signs out after the session's idleMs without use, and asks "Still there?" for the last minute. */
export function IdleSignOut() {
  const { platform } = useRuntime();
  const session = platform.session;
  const signOut = useSignOut();
  const [left, setLeft] = useState<number | null>(null);
  const last = useRef(0);
  const warned = useRef(false);
  const stayButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!session) return;
    let noted = 0;

    // Used in another tab, or in an interns' app in one, counts here too. A time still to come is no use of it: the clock
    // was put back.
    const timeLeft = (now: number) => {
      const elsewhere = session.lastUsed?.() ?? 0;

      if (last.current > now) last.current = now;

      return session.idleMs - (now - Math.max(last.current, elsewhere <= now ? elsewhere : 0));
    };

    const leave = () => {
      clearInterval(timer);
      void signOut();
    };

    const use = (e?: Event) => {
      if (e && warned.current && !stays(e)) return;
      const now = Date.now();

      // The first touch as the computer wakes comes too late to count.
      if (e && timeLeft(now) <= 0) {
        leave();

        return;
      }

      last.current = now;

      if (noted > now || now - noted >= NOTE_USE_EVERY_MS) {
        noted = now;
        session.used(now);
      }
    };

    const look = () => {
      const remaining = timeLeft(Date.now());

      // Use is noted now and then. Before anything is asked, the last of it is, or another tab would sign out early by it.
      if (remaining <= WARN_BEFORE_MS + NOTE_USE_EVERY_MS && last.current > noted && last.current > (session.lastUsed?.() ?? 0)) {
        noted = last.current;
        session.used(noted);
      }

      if (remaining <= 0) {
        leave();

        return;
      }

      warned.current = remaining <= WARN_BEFORE_MS;
      setLeft(warned.current ? remaining : null);
    };

    const timer = setInterval(look, LOOK_EVERY_MS);

    use();

    for (const type of USE) window.addEventListener(type, use, { capture: true, passive: true });

    return () => {
      clearInterval(timer);

      for (const type of USE) window.removeEventListener(type, use, { capture: true });
    };
  }, [session, signOut]);

  const stay = () => {
    last.current = Date.now();
    warned.current = false;
    setLeft(null);
  };

  const seconds = Math.max(1, Math.ceil((left ?? 0) / 1000));

  return (
    <AlertSheet
      open={left !== null}
      title="Still there?"
      description={`Keystone has not been used for a while. It signs out in ${seconds} second${seconds === 1 ? '' : 's'} to keep APG's records safe.`}
      initialFocus={stayButton}
    >
      <Button kind="quiet" data-leaves onClick={() => void signOut()}>Sign out now</Button>
      <Button ref={stayButton} kind="primary" onClick={stay}>Stay signed in</Button>
    </AlertSheet>
  );
}
