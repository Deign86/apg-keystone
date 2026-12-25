import { useSyncExternalStore } from 'react';

/** One text kept on this device under a name of its own, never in the records: a choice about how Keystone looks or works here. */
export interface Kept {
  get(): string | null;
  set(text: string): void;
  /** Word of every change, one made in another tab too. Returns the way to stop. */
  subscribe(listener: () => void): () => void;
}

/** Where the browser refuses to keep it (private mode, storage full), the text lasts until Keystone closes. */
export function kept(key: string): Kept {
  const listeners = new Set<() => void>();
  let refused: string | null = null;

  return {
    get() {
      if (refused !== null) return refused;

      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set(text) {
      try {
        localStorage.setItem(key, text);
        refused = null;
      } catch {
        refused = text;
      }

      for (const f of listeners) f();
    },
    subscribe(listener) {
      const elsewhere = (e: StorageEvent) => { if (e.key === key || e.key === null) listener(); };

      listeners.add(listener);
      window.addEventListener('storage', elsewhere);

      return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', elsewhere);
      };
    },
  };
}

/** A kept text, drawn again whenever it changes. */
export const useKept = (k: Kept) => useSyncExternalStore(k.subscribe, k.get);
