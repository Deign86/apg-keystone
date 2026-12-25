import { useMemo } from 'react';
import { kept, useKept } from './kept';
import type { PointerHost } from './touch';

// How Keystone looks and works on this device (docs/adr/0085): the theme, the sizes, contrast, motion, how long a list's
// page is and how long a message stays. Each person's own device keeps its own; nothing here reaches the records, and a
// paper is never changed by any of it. What each choice does to the page is in styles.css.

/** Every choice, and what it may be. */
export const LOOK_CHOICES = {
  theme: ['dark', 'light', 'device'],
  contrast: ['normal', 'more'],
  text: ['small', 'default', 'large'],
  size: ['90', '100', '110', '125'],
  motion: ['full', 'less'],
  rows: ['10', '25', '50'],
  messages: ['short', 'long', 'stay'],
} as const;

export type Look = { [K in keyof typeof LOOK_CHOICES]: (typeof LOOK_CHOICES)[K][number] };

export const DEFAULT_LOOK: Look = { theme: 'dark', contrast: 'normal', text: 'default', size: '100', motion: 'full', rows: '10', messages: 'short' };

/** How much larger the words are drawn for each text size. */
export const TEXT_SCALE: Record<Look['text'], number> = { small: 0.93, default: 1, large: 1.12 };

/** Where the look is kept. `apps/keystone/public/first-look.js` reads it too, before Keystone's own code runs. */
export const LOOK_KEY = 'keystone.look';

const KEPT = kept(LOOK_KEY);

const oneOf = <T extends string>(allowed: readonly T[], value: string | undefined, fallback: T): T => allowed.find((a) => a === value) ?? fallback;

/** The look in a kept text: whatever is missing, damaged or no longer offered is as it is first seen. */
export function lookIn(text: string | null): Look {
  let saved: Partial<Record<keyof Look, string>> | null = null;

  try {
    saved = JSON.parse(text ?? 'null');
  } catch { /* something else's, or damaged */ }

  const c = LOOK_CHOICES;
  const d = DEFAULT_LOOK;

  return {
    theme: oneOf(c.theme, saved?.theme, d.theme),
    contrast: oneOf(c.contrast, saved?.contrast, d.contrast),
    text: oneOf(c.text, saved?.text, d.text),
    size: oneOf(c.size, saved?.size, d.size),
    motion: oneOf(c.motion, saved?.motion, d.motion),
    rows: oneOf(c.rows, saved?.rows, d.rows),
    messages: oneOf(c.messages, saved?.messages, d.messages),
  };
}

/** The look as it is now, for what happens outside a component's drawing. */
export const readLook = (): Look => lookIn(KEPT.get());

export const changeLook = (change: Partial<Look>): void => KEPT.set(JSON.stringify({ ...readLook(), ...change }));

/** The look on this device, drawn again whenever it changes. */
export function useLook(): Look {
  const text = useKept(KEPT);

  return useMemo(() => lookIn(text), [text]);
}

const LIGHT = '(prefers-color-scheme: light)';

const REDUCED = '(prefers-reduced-motion: reduce)';

/** Whether things on the page keep still: chosen in Keystone, or on the device for every app. */
export const keepsStill = (): boolean => readLook().motion === 'less' || !!window.matchMedia?.(REDUCED).matches;

/** Marks the page with a look, for styles.css to draw. `deviceLight` is whether the device itself is in light mode. */
export function applyLook(look: Look, deviceLight: boolean, root: HTMLElement = document.documentElement): void {
  const mark = (name: string, on: string | false) => (on ? root.setAttribute(name, on) : root.removeAttribute(name));

  mark('data-theme', (look.theme === 'light' || (look.theme === 'device' && deviceLight)) && 'light');
  mark('data-contrast', look.contrast === 'more' && 'more');
  mark('data-motion', look.motion === 'less' && 'less');
  mark('data-text', look.text !== 'default' && look.text);
  root.style.setProperty('--text-scale', String(TEXT_SCALE[look.text]));
  root.style.setProperty('--ui-scale', String(Number(look.size) / 100));

  // The bar a phone draws over the page takes the ground's colour.
  const ground = getComputedStyle(root).getPropertyValue('--color-bg').trim();

  if (ground) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', ground);
}

/** Draws the page in the look kept here, and follows it as it changes, and the device's own light or dark mode. Returns the way to stop. */
export function watchLook(root: HTMLElement = document.documentElement, host: PointerHost = window): () => void {
  const light = host.matchMedia?.(LIGHT);
  const draw = () => applyLook(readLook(), !!light?.matches, root);
  const stop = KEPT.subscribe(draw);

  draw();
  light?.addEventListener('change', draw);

  return () => {
    stop();
    light?.removeEventListener('change', draw);
  };
}
