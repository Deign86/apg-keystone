import type { WaitingItem } from '@keystone/core';
import { FeedbackProvider } from '@keystone/ui';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeystoneProvider } from '../src/context';
import { RAIL_KEYS, railEntryOf, railOf, railPrefsIn } from '../src/rail-layout';
import { buildRegistry, type ModuleDef } from '../src/registry';
import { Shell } from '../src/Shell';
import { KeystoneStore } from '../src/store';
import { memoryPlatform } from './fakes';

// The rail in sections (docs/adr/0075): what each screen declares puts it there, ⌘/Ctrl and a number opens the screen at
// that place, holding ⌘/Ctrl shows the numbers, ⌘/Ctrl+K finds a screen by name, and the rail narrows to its icons.

const screenOf = (id: string, title: string, order: number, more: Partial<ModuleDef> = {}): ModuleDef => (
  { id, title, blurb: '', order, Screen: () => <h1>{title}</h1>, ...more }
);

const waits = (n: number) => (): WaitingItem[] => Array.from({ length: n }, (_, i) => ({ no: `W-${i}`, who: '', amount: null, status: 'Waiting', tone: 'warn', rank: i }));

const home = screenOf('home', 'Home', 0);
const log = screenOf('log', 'Activity Log', 2);
const ledger = screenOf('ledger', 'Ledger', 1, { section: 'finance', waiting: waits(2) });
const receipts = screenOf('receipts', 'Acknowledgement Receipts', 3, { section: 'finance', short: 'Receipts' });
const staff = screenOf('staff', 'Staff', 4, { section: 'people' });

// Pages of Settings (docs/adr/0081): in no section of the rail, whatever their order. The profile is in the menu too.
const company = screenOf('company', 'Company Details', 0.5, { settings: 'company', logTags: { CO: 'Company Details' } });
const profile = screenOf('profile', 'Profile', 9, { section: 'account', settings: 'you' });
const settings = screenOf('settings', 'Settings', 0.2, { section: 'foot', collectsSettings: true });
const ALL = [profile, settings, company, staff, receipts, ledger, log, home];

async function mount(modules: ModuleDef[] = ALL) {
  const store = await KeystoneStore.open(memoryPlatform().platform);

  render(
    <FeedbackProvider>
      <KeystoneProvider store={store} registry={buildRegistry(modules, [])}><Shell /></KeystoneProvider>
    </FeedbackProvider>,
  );
  await act(async () => {});

  return within(screen.getByRole('navigation', { name: 'Keystone' }));
}

const press = (key: string, mod = true) => fireEvent.keyDown(window, { key, ctrlKey: mod });
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  delete document.documentElement.dataset.rail;
});

describe('railOf', () => {
  it('puts the screens without a section at the top, then each section in its own order, and keys them in that order', () => {
    const rail = railOf(ALL);

    expect(rail.groups.map((g) => [g.title, g.modules.map((m) => m.id)])).toEqual([
      [null, ['home', 'log']],
      ['Finance', ['ledger', 'receipts']],
      ['People', ['staff']],
    ]);
    // Settings is pinned at the foot, and keyed last.
    expect(rail.foot.map((m) => m.id)).toEqual(['settings']);
    expect(rail.keyed.map((m) => m.id)).toEqual(['home', 'log', 'ledger', 'receipts', 'staff', 'settings']);
    // A screen of one's own sits in the menu under the name, and has no key.
    expect(rail.account.map((m) => m.id)).toEqual(['profile']);
  });

  it('leaves the pages of Settings to the screen that shows them, in their groups, and marks it while one is open', () => {
    const rail = railOf(ALL);

    expect(rail.settings?.id).toBe('settings');
    expect(rail.pages.map((m) => m.id)).toEqual(['profile', 'company']);
    expect(railEntryOf(rail, 'company')).toBe('settings');
    expect(railEntryOf(rail, 'profile')).toBe('settings');
    expect(railEntryOf(rail, 'ledger')).toBe('ledger');
  });

  it('lists the pages itself, last, when no screen shows them', () => {
    const rail = railOf(ALL.filter((m) => m !== settings));

    expect(rail.groups.at(-1)).toEqual({ id: 'settings', title: 'Settings', modules: [company] });
    expect(rail.keyed.at(-1)).toBe(company);
    expect(rail.pages).toEqual([]);
    expect(railEntryOf(rail, 'company')).toBe('company');
  });

  it('leaves out a section with no screen, and needs none at all', () => {
    expect(railOf([ledger, home]).groups.map((g) => g.id)).toEqual(['top', 'finance']);
    expect(railOf([ledger]).groups.map((g) => g.id)).toEqual(['finance']);
    expect(railOf([])).toEqual({ groups: [], foot: [], keyed: [], account: [], settings: undefined, pages: [] });
  });
});

describe('what the rail keeps on this computer', () => {
  it('reads back what a person did to it: narrowed, a section folded', async () => {
    const rail = await mount();

    fireEvent.click(rail.getByRole('button', { name: 'Finance' }));
    fireEvent.click(rail.getByRole('button', { name: 'Narrow the rail to its icons' }));
    expect(railPrefsIn(localStorage.getItem('keystone.rail'))).toEqual({ collapsed: true, folded: ['finance'] });
  });

  it('opens as first seen when nothing is kept, or what is kept is not its own', () => {
    expect(railPrefsIn(localStorage.getItem('keystone.rail'))).toEqual({ collapsed: false, folded: [] });

    for (const kept of ['{not json', '[1,2]', '"narrow"', '{"collapsed":"yes","folded":"finance"}']) {
      localStorage.setItem('keystone.rail', kept);
      expect(railPrefsIn(localStorage.getItem('keystone.rail'))).toEqual({ collapsed: false, folded: [] });
    }

    localStorage.setItem('keystone.rail', '{"collapsed":true,"folded":["people",3,null,""]}');
    expect(railPrefsIn(localStorage.getItem('keystone.rail'))).toEqual({ collapsed: true, folded: ['people'] });
  });
});

describe('the rail', () => {
  it('lists the screens under their sections, and the account screens only in the menu under the name', async () => {
    const rail = await mount();

    expect(rail.getByRole('group', { name: 'Main screens' })).toBeInTheDocument();
    expect(rail.getAllByRole('button', { expanded: true }).map((b) => b.textContent)).toEqual(['Finance', 'People']);
    expect(within(rail.getByRole('group', { name: 'Finance' })).getAllByRole('listitem').map((li) => within(li).getByRole('button').getAttribute('aria-description'))).toEqual(['Ctrl+2', 'Ctrl+3']);
    expect(rail.queryByRole('button', { name: 'Profile' })).toBeNull();

    fireEvent.click(rail.getByRole('button', { name: 'Administrator', expanded: false }));
    fireEvent.click(rail.getByRole('button', { name: 'Profile' }));
    // A page of Settings: the screen that shows it draws it, is the one marked, and the menu closes.
    expect(heading()).toBe('Settings');
    expect(window.location.hash).toBe('#profile');
    expect(rail.getByRole('button', { current: 'page' })).toHaveAccessibleName('Settings');
    expect(rail.getByRole('button', { name: 'Administrator' })).toHaveAttribute('aria-expanded', 'false');
    expect(rail.getByRole('button', { name: 'Administrator' })).toHaveFocus();
  });

  it('without a screen for the pages of Settings, a screen of one\'s own keeps its menu open and is the one marked', async () => {
    const rail = await mount(ALL.filter((m) => m !== settings));

    fireEvent.click(rail.getByRole('button', { name: 'Administrator', expanded: false }));
    fireEvent.click(rail.getByRole('button', { name: 'Profile' }));
    expect(heading()).toBe('Profile');
    expect(rail.getByRole('button', { current: 'page' })).toHaveAccessibleName('Profile');
    expect(rail.getByRole('button', { name: 'Administrator' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('shows a short name where the full one does not fit, and reads out the full one', async () => {
    const rail = await mount();
    const entry = rail.getByRole('button', { name: 'Acknowledgement Receipts' });

    expect(entry).toHaveTextContent('Receipts');
    expect(within(entry).getByText('Receipts')).toHaveAttribute('aria-hidden', 'true');
  });

  it('counts what waits on each screen, and on a folded section, which keeps the open screen in view', async () => {
    window.location.hash = '#receipts';
    const rail = await mount();

    expect(rail.getByRole('button', { name: 'Ledger', description: '2 waiting on you' })).toHaveTextContent('2');

    fireEvent.click(rail.getByRole('button', { name: 'Finance' }));
    expect(rail.getByRole('button', { name: /^Finance/ })).toHaveAttribute('aria-expanded', 'false');
    expect(rail.getByRole('button', { name: /^Finance/ })).toHaveTextContent('2 waiting');
    expect(rail.queryByRole('button', { name: 'Ledger' })).toBeNull();
    expect(rail.getByRole('button', { name: 'Acknowledgement Receipts' })).toHaveAttribute('aria-current', 'page');

    // Folded stays folded on this computer.
    cleanup();
    const again = await mount();

    expect(again.getByRole('button', { name: /^Finance/ })).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('the keys', () => {
  it('shows each screen\'s number while ⌘/Ctrl is held a moment, and not for a quick press or another shortcut', async () => {
    vi.useFakeTimers();
    const rail = await mount();
    const numbers = () => rail.getAllByRole('listitem').map((li) => within(li).getByRole('button').textContent?.match(/^\d/)?.[0] ?? '');

    fireEvent.keyDown(window, { key: 'Control', ctrlKey: true });
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(numbers().join('')).toBe('');

    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(numbers()).toEqual(['0', '1', '2', '3', '4', '5']);
    expect(rail.getByText('+ a number to open')).toBeInTheDocument();

    fireEvent.keyUp(window, { key: 'Control' });
    expect(numbers().join('')).toBe('');

    // ⌘/Ctrl+C copies: no numbers come up while C is pressed with it.
    fireEvent.keyDown(window, { key: 'Control', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'c', ctrlKey: true });
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(numbers().join('')).toBe('');
  });

  it('opens the screen at that place in the rail with ⌘/Ctrl and its number', async () => {
    await mount();

    press('5');
    expect(heading()).toBe('Settings');
    press('0');
    expect(heading()).toBe('Home');
    // Without ⌘/Ctrl a number is typed, and past the rail's end it opens nothing.
    press('2', false);
    press('9');
    expect(heading()).toBe('Home');
  });

  it('keys only the first ten screens', async () => {
    const many = Array.from({ length: 12 }, (_, i) => screenOf(`s${i}`, `Screen ${i}`, i));
    const rail = await mount(many);

    expect(rail.getByRole('button', { name: 'Screen 9' })).toHaveAttribute('aria-description', 'Ctrl+9');
    expect(rail.getByRole('button', { name: 'Screen 10' })).not.toHaveAttribute('aria-description');
    expect(RAIL_KEYS).toBe(10);
  });

  it('finds a screen by part of its name with ⌘/Ctrl+K, its section or its short name, and opens it', async () => {
    await mount();

    press('k');
    const box = screen.getByRole('combobox', { name: 'Go to a screen' });

    await waitFor(() => expect(box).toHaveFocus());
    fireEvent.change(box, { target: { value: 'settings' } });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['SettingsCtrl+5', 'Profile', 'Company Details']);

    fireEvent.change(box, { target: { value: 'rec' } });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Acknowledgement ReceiptsCtrl+3']);

    // Profile has no key, and is found all the same, once.
    fireEvent.change(box, { target: { value: 'pro' } });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Profile']);
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(window.location.hash).toBe('#profile');
    expect(screen.queryByRole('combobox', { name: 'Go to a screen' })).toBeNull();

    press('k');
    fireEvent.change(screen.getByRole('combobox', { name: 'Go to a screen' }), { target: { value: 'nothing like it' } });
    expect(screen.queryAllByRole('option')).toEqual([]);
    expect(screen.getByRole('status')).toHaveTextContent('No screen has that name.');
  });

  it('narrows the rail to its icons with ⌘/Ctrl+B, keeping every name for screen readers, and keeps it so', async () => {
    let rail = await mount();

    press('b');
    expect(document.documentElement.dataset.rail).toBe('narrow');
    expect(rail.getByRole('button', { name: 'Open the rail' })).toBeInTheDocument();
    expect(rail.getByRole('button', { name: 'Ledger', description: '2 waiting on you' })).toBeInTheDocument();
    expect(rail.queryByRole('button', { name: 'Finance' })).toBeNull();

    cleanup();
    rail = await mount();
    expect(document.documentElement.dataset.rail).toBe('narrow');

    fireEvent.click(rail.getByRole('button', { name: 'Open the rail' }));
    expect(document.documentElement.dataset.rail).toBeUndefined();
    expect(rail.getByRole('button', { name: 'Narrow the rail to its icons' })).toBeInTheDocument();
  });

  it('lists the keys with ⌘/Ctrl+/', async () => {
    await mount();

    press('/');
    const sheet = within(screen.getByRole('dialog', { name: 'Keyboard shortcuts' }));

    expect(sheet.getAllByRole('rowheader').map((r) => r.textContent)).toEqual(['Ctrl K', 'Ctrl 0–9', 'Hold Ctrl', 'Ctrl B', 'Ctrl /']);
  });
});
