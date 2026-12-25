import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyLook, changeLook, DEFAULT_LOOK, keepsStill, LOOK_CHOICES, LOOK_KEY, lookIn, readLook, TEXT_SCALE, watchLook } from '../src/look';
import { FeedbackProvider, messageTime, useNotify } from '../src/overlays';
import { Register, type Column } from '../src/register';

// How Keystone looks and works on this device (docs/adr/0085): what is kept, what it does to the page, and that every
// theme can be read.

const root = document.documentElement;

/** The colours by theme, as `npm run sync` turns them into the stylesheet. */
interface Tokens { color: Record<string, string>; light: Record<string, string>; contrast: { dark: Record<string, string>; light: Record<string, string> } }

const tokens: Tokens = JSON.parse(readFileSync(resolve(process.cwd(), 'shared/design/tokens.json'), 'utf8'));

beforeEach(() => localStorage.clear());

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  applyLook(DEFAULT_LOOK, false);
});

describe('the look kept on this device', () => {
  it('reads back every choice, and changes only what is asked', () => {
    for (const theme of LOOK_CHOICES.theme) {
      changeLook({ theme });
      expect(readLook()).toEqual({ ...DEFAULT_LOOK, theme });
    }

    changeLook({ size: '125', rows: '50' });
    expect(readLook()).toEqual({ ...DEFAULT_LOOK, theme: 'device', size: '125', rows: '50' });
  });

  it('is as first seen where nothing is kept, or what is kept is damaged, not its own, or no longer offered', () => {
    for (const text of [null, '', '{not json', 'null', '3', '"light"', '[1,2]', '{"theme":"sepia","text":14,"size":"200","rows":null}']) expect(lookIn(text)).toEqual(DEFAULT_LOOK);

    expect(lookIn('{"theme":"light","size":"300"}')).toEqual({ ...DEFAULT_LOOK, theme: 'light' });
  });

  it('lasts until Keystone closes where the browser refuses to keep it', () => {
    const refuse = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });

    changeLook({ theme: 'light' });
    expect(readLook().theme).toBe('light');

    refuse.mockRestore();
    changeLook({ theme: 'dark' });
    expect(localStorage.getItem(LOOK_KEY)).toContain('dark');
  });
});

describe('what the look does to the page', () => {
  it('marks it for the stylesheet, and unmarks it as first seen', () => {
    applyLook({ ...DEFAULT_LOOK, theme: 'light', contrast: 'more', text: 'large', size: '125', motion: 'less' }, false);
    expect({ ...root.dataset }).toMatchObject({ theme: 'light', contrast: 'more', text: 'large', motion: 'less' });
    expect(root.style.getPropertyValue('--text-scale')).toBe(String(TEXT_SCALE.large));
    expect(root.style.getPropertyValue('--ui-scale')).toBe('1.25');

    applyLook(DEFAULT_LOOK, true);

    for (const mark of ['theme', 'contrast', 'text', 'motion']) expect(root.dataset[mark]).toBeUndefined();
    expect(root.style.getPropertyValue('--ui-scale')).toBe('1');
  });

  it('follows a change at once, one made in another tab, and the device going light or dark', () => {
    let light = false;
    const listeners = new Set<() => void>();

    const stop = watchLook(root, {
      matchMedia: () => ({
        get matches() { return light; },
        addEventListener: (_type: string, f: () => void) => { listeners.add(f); },
        removeEventListener: (_type: string, f: () => void) => { listeners.delete(f); },
      }),
    });

    changeLook({ theme: 'light' });
    expect(root.dataset.theme).toBe('light');

    localStorage.setItem(LOOK_KEY, '{"theme":"device"}');
    window.dispatchEvent(new StorageEvent('storage', { key: LOOK_KEY }));
    expect(root.dataset.theme).toBeUndefined();

    light = true;

    for (const f of listeners) f();
    expect(root.dataset.theme).toBe('light');

    stop();
    expect(listeners.size).toBe(0);
    changeLook({ theme: 'dark' });
    expect(root.dataset.theme).toBe('light');
  });

  it('keeps still when asked here', () => {
    expect(keepsStill()).toBe(false);
    changeLook({ motion: 'less' });
    expect(keepsStill()).toBe(true);
  });

  it('is light before the first paint by the same name and rule (apps/keystone/public/first-look.js)', () => {
    const first = readFileSync(resolve(process.cwd(), 'apps/keystone/public/first-look.js'), 'utf8');

    expect(first).toContain(`localStorage.getItem('${LOOK_KEY}')`);

    for (const [kept, theme] of [['{"theme":"light"}', 'light'], ['{"theme":"dark"}', undefined], ['{"theme":"device"}', undefined], ['{damaged', undefined], ['', undefined]] as const) {
      delete root.dataset.theme;
      localStorage.setItem(LOOK_KEY, kept);
      new Function(first)();
      expect(root.dataset.theme).toBe(theme);
    }
  });
});

describe('what reads the look', () => {
  interface Row { no: string }

  const rows: Row[] = Array.from({ length: 60 }, (_, i) => ({ no: `R-${String(i + 1).padStart(3, '0')}` }));
  const columns: Column<Row>[] = [{ key: 'no', header: 'No.', width: 100, cell: (r) => r.no }, { key: 'name', header: 'Name', cell: () => 'Name' }];

  it('shows as many rows a page as chosen, in a paged register', () => {
    render(<Register label="Records" columns={columns} rows={rows} rowKey={(r) => r.no} paged empty={null} />);
    expect(screen.getAllByRole('row')).toHaveLength(11);

    act(() => changeLook({ rows: '25' }));
    expect(screen.getAllByRole('row')).toHaveLength(26);
    expect(screen.queryByText('1–25 of 60')).not.toBeNull();
  });

  it('widens a register\'s columns for larger words, and leaves them for smaller ones', () => {
    const { container } = render(<Register label="Records" columns={columns} rows={rows} rowKey={(r) => r.no} empty={null} />);
    const width = () => Number.parseFloat(container.querySelector('col')?.style.width ?? '');

    expect(width()).toBe(100);
    act(() => changeLook({ text: 'large' }));
    expect(width()).toBeCloseTo(112);
    act(() => changeLook({ text: 'small' }));
    expect(width()).toBe(100);
  });

  it('keeps a message up as long as chosen: a refusal longer than word of a save, or until it is closed', () => {
    expect([messageTime('success', 'short'), messageTime('error', 'short'), messageTime('success', 'long'), messageTime('error', 'long'), messageTime('info', 'stay')]).toEqual([3200, 6000, 10_000, 10_000, 0]);
  });

  it('leaves a message up until it is closed', async () => {
    vi.useFakeTimers();

    try {
      const Say = () => {
        const say = useNotify();

        return <button type="button" onClick={() => say('Saved.')}>Save</button>;
      };

      changeLook({ messages: 'stay' });
      render(<FeedbackProvider><Say /></FeedbackProvider>);
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      await act(async () => { vi.advanceTimersByTime(60_000); });
      expect(screen.getAllByText('Saved.').length).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('every theme can be read (WCAG 1.4.3, 1.4.11)', () => {
  const channel = (hex: string, at: number) => {
    const v = Number.parseInt(hex.slice(at, at + 2), 16) / 255;

    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };

  const light = (hex: string) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
  const ratio = (a: string, b: string) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

  const themes = {
    dark: tokens.color,
    light: { ...tokens.color, ...tokens.light },
    'dark, more contrast': { ...tokens.color, ...tokens.contrast.dark },
    'light, more contrast': { ...tokens.color, ...tokens.light, ...tokens.contrast.light },
  };

  it.each(Object.entries(themes))('%s: words on every surface, the main button, and the edge of a field', (_, c) => {
    for (const ground of [c.bg, c.rail, c.surface, c.surface2]) {
      for (const words of [c.ink, c.ink2, c.ink3, c.goldBright, c.good, c.warn, c.bad]) expect(ratio(words, ground), `${words} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }

    for (const words of [c.ink, c.ink2, c.goldBright, c.bad]) expect(ratio(words, c.surface3), `${words} on ${c.surface3}`).toBeGreaterThanOrEqual(4.5);

    for (const button of [c.gold, c.goldHover]) expect(ratio(c.goldInk, button)).toBeGreaterThanOrEqual(4.5);
  });

  it('light: a field\'s edge stands out from what is around it', () => {
    for (const c of [themes.light, themes['light, more contrast']]) expect(Math.min(ratio(c.lineBright, c.surface), ratio(c.lineBright, c.input))).toBeGreaterThanOrEqual(3);
  });

  it('changes no colour of a paper', () => {
    for (const changed of [tokens.light, tokens.contrast.dark, tokens.contrast.light]) expect(Object.keys(changed).filter((k) => /^(paper|card)/.test(k))).toEqual([]);
  });
});
