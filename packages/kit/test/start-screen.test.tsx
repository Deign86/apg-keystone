import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { App } from '../src/App';
import { buildRegistry, type ModuleDef } from '../src/registry';
import { startScreenOf, startScreens } from '../src/start-screen';
import { KeystoneStore } from '../src/store';
import { memoryPlatform } from './fakes';

// The screen Keystone opens on, on this device (docs/adr/0085).

const screenOf = (id: string, order: number, more: Partial<ModuleDef> = {}): ModuleDef => ({ id, title: id, blurb: '', order, Screen: () => <h1>{id}</h1>, ...more });

const home = screenOf('home', 1);
const ledger = screenOf('ledger', 0, { section: 'finance' });
const vault = screenOf('vault', 2, { section: 'finance', soon: true });
const mine = screenOf('mine', 3, { settings: 'you' });
const ALL = [ledger, home, vault, mine];

beforeEach(() => {
  localStorage.clear();
  window.location.hash = '';
});

afterEach(cleanup);

async function open(modules = ALL) {
  const store = await KeystoneStore.open(memoryPlatform().platform);

  render(<App store={store} registry={buildRegistry(modules, [])} />);
  await act(async () => {});
}

it('is Home until another is chosen, or the first there is without a Home', () => {
  expect(startScreenOf(ALL)).toBe('home');
  expect(startScreenOf([ledger, mine])).toBe('ledger');
  expect(startScreenOf([])).toBe('');
});

it('may be any open screen in the rail, not one still to come nor a page of Settings', () => {
  expect(startScreens(ALL).map((m) => m.id)).toEqual(['home', 'ledger']);

  for (const id of ['vault', 'mine', 'gone', '']) expect(startScreenOf(ALL, id)).toBe('home');
});

it('opens on the one chosen, but at the address asked for when there is one', async () => {
  localStorage.setItem('keystone.start', 'ledger');
  await open();
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('ledger');

  cleanup();
  window.location.hash = '#home';
  await open();
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('home');
});

it('opens on Home once the chosen screen is no longer open to whoever signs in', async () => {
  localStorage.setItem('keystone.start', 'ledger');
  await open([home, mine]);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('home');
});
