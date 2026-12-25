import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { App, buildRegistry, KeystoneStore, type ModuleDef } from '@keystone/kit';
import { memoryPlatform } from '@keystone/kit/testing';
import { DEFAULT_LOOK, readLook } from '@keystone/ui';
import { preferencesModule } from '../src';

// The page over made-up screens. What a choice does is packages/ui/test/look.test.tsx, and packages/kit/test for the
// first screen (start-screen.test.tsx) and the side menu (rail.test.tsx).

const screenOf = (id: string, title: string, more: Partial<ModuleDef> = {}): ModuleDef => ({ id, title, blurb: '', order: 1, Screen: () => <h1>{title}</h1>, ...more });

beforeEach(() => localStorage.clear());

async function open() {
  const store = await KeystoneStore.open(memoryPlatform().platform);

  window.location.hash = '#preferences';
  render(<App store={store} registry={buildRegistry([screenOf('home', 'Home'), screenOf('ledger', 'Ledger', { section: 'finance' }), screenOf('vault', 'Vault', { soon: true }), preferencesModule], [])} />);
  await act(async () => {});
}

it('offers the open screens to start on, and keeps the one picked', async () => {
  await open();
  const box = screen.getByRole('combobox', { name: 'Open Keystone on' });

  expect(box).toHaveTextContent('Home');
  fireEvent.click(box);
  const ledger = await screen.findByRole('option', { name: 'Ledger' });

  expect(within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Home', 'Ledger']);
  fireEvent.pointerDown(ledger);
  fireEvent.click(ledger);
  await act(async () => {});
  expect(localStorage.getItem('keystone.start')).toBe('ledger');
});

it('narrows the side menu and opens it again, and says so when its own button did', async () => {
  await open();
  fireEvent.click(screen.getByRole('radio', { name: 'Icons only' }));
  expect(document.documentElement.dataset.rail).toBe('narrow');

  fireEvent.click(screen.getByRole('button', { name: 'Open the rail' }));
  expect(document.documentElement.dataset.rail).toBeUndefined();
  expect(screen.getByRole('radio', { name: 'Full' })).toBeChecked();
});

it('keeps how many rows a page holds, and how long a message stays', async () => {
  await open();
  fireEvent.click(screen.getByRole('radio', { name: '25' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Until I close them' }));
  expect(readLook()).toEqual({ ...DEFAULT_LOOK, rows: '25', messages: 'stay' });
});
