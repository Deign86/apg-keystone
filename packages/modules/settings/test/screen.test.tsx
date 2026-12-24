import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Member, MemberRole } from '@keystone/core';
import { App, buildRegistry, KeystoneStore, type ModuleDef } from '@keystone/kit';
import { memoryPlatform } from '@keystone/kit/testing';
import { settingsModule } from '../src';

// Settings over made-up pages (docs/adr/0079): it lists what the registry holds, in its groups, and names none of them.

const pageOf = (id: string, title: string, order: number, more: Partial<ModuleDef>): ModuleDef => (
  { id, title, blurb: `About ${title}.`, order, Screen: () => <><h1>{title}</h1><input aria-label={`${title} note`} /></>, ...more }
);

const home = pageOf('home', 'Home', 0, {});
const keys = pageOf('keys', 'Keys', 9, { settings: 'admin' });
const mine = pageOf('mine', 'My Desk', 8, { settings: 'you' });
const phone = pageOf('phone', 'My Phone', 8.5, { settings: 'you' });
const office = pageOf('office', 'Office', 1, { settings: 'company' });
const ALL = [settingsModule, keys, office, phone, mine, home];

async function open(hash: string, modules = ALL, who?: Member, roles: MemberRole[] = []) {
  const store = await KeystoneStore.open({ ...memoryPlatform().platform, ...(who && { who }) });

  window.location.hash = hash;
  render(<App store={store} registry={buildRegistry(modules, [], roles)} />);
  await act(async () => {});
}

const list = () => within(screen.getByRole('navigation', { name: 'Settings' }));
const listed = () => list().getAllByRole('region').map((g) => [within(g).getByRole('heading').textContent, within(g).getAllByRole('button').map((b) => b.getAttribute('aria-label'))]);
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
const rail = () => within(screen.getByRole('navigation', { name: 'Keystone' }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.location.hash = '';
});

describe('with room for both', () => {
  it('lists the pages in their groups beside the first of them', async () => {
    await open('#settings');

    expect(listed()).toEqual([['You', ['My Desk', 'My Phone']], ['Company', ['Office']], ['Admin', ['Keys']]]);
    expect(heading()).toBe('My Desk');
    expect(window.location.hash).toBe('#mine');
    expect(list().getByRole('button', { current: 'page' })).toHaveAccessibleName('My Desk');
    expect(rail().getByRole('button', { current: 'page' })).toHaveAccessibleName('Settings');
    // The rail lists none of the pages.
    expect(rail().queryByRole('button', { name: 'Office' })).toBeNull();
  });

  it('opens a page at its own address, and another from the list, with no way back to show', async () => {
    await open('#office');
    expect(heading()).toBe('Office');

    fireEvent.click(list().getByRole('button', { name: 'Keys' }));
    expect(heading()).toBe('Keys');
    expect(window.location.hash).toBe('#keys');
    expect(document.title).toBe('Keys · Keystone');
    expect(within(screen.getByRole('main')).queryByRole('button', { name: 'Settings' })).toBeNull();
  });
});

describe('what is listed', () => {
  it('leaves out a page whose part is taken out, and a group left empty', async () => {
    await open('#settings', ALL.filter((m) => m !== office));

    expect(listed()).toEqual([['You', ['My Desk', 'My Phone']], ['Admin', ['Keys']]]);
  });

  it('shows a member only the pages their role opens', async () => {
    const roles: MemberRole[] = [{ id: 'desk', label: 'Desk', opens: ['home', 'settings', 'mine', 'office'] }];

    await open('#keys', ALL, { uid: 'd-1', name: 'Bea Lim', role: 'desk' }, roles);
    // The address of a page that is not theirs opens their first screen.
    expect(heading()).toBe('Home');

    fireEvent.click(rail().getByRole('button', { name: 'Settings' }));
    expect(listed()).toEqual([['You', ['My Desk']], ['Company', ['Office']]]);
  });

  it('says so when no part has settings', async () => {
    await open('#settings', [settingsModule]);

    expect(heading()).toBe('Settings');
    expect(screen.getByText('No part installed here has settings.')).toBeInTheDocument();
  });

  it('keeps a page that fails to itself', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await open('#broken', [...ALL, { ...office, id: 'broken', title: 'Broken', Screen: () => { throw new Error('Kaput'); } }]);

    expect(screen.getByRole('alert')).toHaveTextContent('Kaput');
    fireEvent.click(list().getByRole('button', { name: 'Keys' }));
    expect(heading()).toBe('Keys');
  });
});

describe('on a phone', () => {
  beforeEach(() => { vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(343); });

  it('shows the list first, then a page with a way back, and moves the focus with them', async () => {
    await open('#settings');

    expect(heading()).toBe('Settings');
    expect(window.location.hash).toBe('#settings');
    expect(list().queryByRole('button', { current: 'page' })).toBeNull();
    // Each row says what its page holds.
    expect(list().getByRole('button', { name: 'Office', description: 'About Office.' })).toBeInTheDocument();

    fireEvent.click(list().getByRole('button', { name: 'Office' }));
    expect(heading()).toBe('Office');
    expect(screen.queryByRole('navigation', { name: 'Settings' })).toBeNull();
    const main = within(screen.getByRole('main'));

    expect(screen.getByRole('main').contains(document.activeElement)).toBe(true);

    fireEvent.click(main.getByRole('button', { name: 'Settings' }));
    expect(heading()).toBe('Settings');
    expect(list().getByRole('button', { name: 'Office' })).toHaveFocus();
  });
});
