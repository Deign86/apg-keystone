import { act, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SERVICES } from '@keystone/core';
import { App, buildRegistry, documentLayout, findService, KeystoneStore, railOf, registryFor, startScreenOf, type Platform } from '@keystone/kit';
import { connectors, shippedConnectors } from '../connectors';
import { builtInModules, HIDDEN, RELEASED, shippedModules } from '../modules';
import { browserPlatform } from '../platform/browser';
import { isBeta } from '../platform/config';
import { roles } from '../roles';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rules = readFileSync(resolve(import.meta.dirname, '../../../../firestore.rules'), 'utf8');
const storageRules = readFileSync(resolve(import.meta.dirname, '../../../../storage.rules'), 'utf8');

// Outside a beta build only the released screens open, and the others say "Coming soon" (docs/adr/0017). A screen
// coming soon must still keep its records where they are, in the cloud too, and keep what it does for the screens that
// are open.

const platform: Platform = { ...browserPlatform, loadState: async () => null, saveState: async () => {} };

afterEach(() => {
  window.location.hash = '';
});

describe('which build is a beta', () => {
  it('follows VITE_KEYSTONE_CHANNEL, as CI sets it', () => {
    expect(isBeta({ VITE_KEYSTONE_CHANNEL: 'beta', DEV: false })).toBe(true);
    expect(isBeta({ VITE_KEYSTONE_CHANNEL: 'stable', DEV: true })).toBe(false);
  });

  it('without it, is the dev server and never a built app', () => {
    expect(isBeta({ DEV: true })).toBe(true);
    expect(isBeta({ DEV: false })).toBe(false);
    expect(isBeta({ VITE_KEYSTONE_CHANNEL: ' ', DEV: false })).toBe(false);
  });
});

// Interns and the Daily Progress Report (docs/adr/0082): their work is done in APG Intern Systems.
describe.each([['a beta', true], ['a release', false]])('the hidden screens in %s', (_, beta) => {
  const registry = buildRegistry(shippedModules(beta), connectors);

  it('open for nobody, and stay installed with their records and services', () => {
    const hidden = registry.modules.filter((m) => m.hidden).map((m) => m.id);

    expect(HIDDEN).toEqual(['interns', 'daily-progress']);
    // And the interns' apps, in a build that does not have them (docs/adr/0088).
    expect(hidden).toEqual([...HIDDEN, 'onboard', 'progress', 'certify']);
    expect(registryFor(registry, undefined).modules.filter((m) => HIDDEN.includes(m.id))).toEqual([]);
    expect(documentLayout(registry.modules)).toEqual(documentLayout(builtInModules));
    expect(findService(registry.modules, SERVICES.internRoster)).toBeDefined();
  });

  it('show nowhere, and their addresses open Home', async () => {
    const store = await KeystoneStore.open(platform);

    for (const id of HIDDEN) {
      window.location.hash = `#${id}`;
      const view = render(<App store={store} registry={registry} />);
      await act(async () => {});

      expect(within(screen.getByRole('navigation', { name: 'Keystone' })).getByRole('button', { current: 'page' })).toHaveTextContent('Home');
      expect(screen.queryByText('Interns')).toBeNull();
      expect(screen.queryByText('Daily Progress Report')).toBeNull();
      // The way there stays.
      expect(screen.getByRole('button', { name: 'Open Intern Systems' })).toBeInTheDocument();
      view.unmount();
    }
  });
});

// Built in beside Keystone's own page (docs/adr/0088), they are in the menu, and the desktop app's shortcut is not.
describe('a build with the interns\' apps', () => {
  const registry = buildRegistry(shippedModules(false, true), shippedConnectors(true), roles);
  const seenBy = (role: string) => registryFor(registry, { uid: 'u', name: 'Bea Lim', role }).modules.map((m) => m.id);

  it('has all three in the menu under Interns, and no shortcut to the desktop app', () => {
    expect(railOf(registryFor(registry, undefined).modules).groups.find((g) => g.id === 'interns')?.modules.map((m) => m.title)).toEqual(['Onboard', 'Daily Progress', 'Certify']);
    expect(registry.connectors.map((c) => c.id)).toEqual(connectors.map((c) => c.id).filter((id) => id !== 'intern-systems'));
  });

  it('shows Onboard and Certify to the CEO, staff, IT, HR and its interns, and to nobody else, as firestore.rules do', () => {
    for (const role of ['owner', 'staff', 'hr', 'hr-intern', 'it-intern']) expect(seenBy(role)).toEqual(expect.arrayContaining(['onboard', 'progress', 'certify']));

    for (const role of ['intern', 'marketing']) {
      expect(seenBy(role)).not.toContain('onboard');
      expect(seenBy(role)).not.toContain('certify');
      expect(seenBy(role)).toContain('progress');
    }

    // Until a role is ticked otherwise (docs/adr/0095), each file of rules names the same ones.
    const body = (text: string, fn: string) => new RegExp(`function ${fn}\\(\\w+\\) \\{([\\s\\S]*?)\\n {4}\\}`).exec(text)?.[1] ?? '';
    const quoted = (text: string) => [...text.matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);
    const all = ['hr', 'hr-intern', 'it-intern', 'owner', 'staff'];

    expect(body(rules, 'atFirst').split('\n').flatMap((l) => (l.includes("'onboard'") ? quoted(l.split(/\? [{[]/)[0].replace(/^.*'opens': /, '')) : [])).sort()).toEqual(all);
    expect([...body(storageRules, 'opensOnboard').matchAll(/ in \[([^\]]*)\]/g)].flatMap((m) => quoted(m[1])).sort()).toEqual(all);
  });

  it('never starts on one of them, or coming back would leave again', () => {
    expect(startScreenOf(registry.modules, 'onboard')).toBe('home');
  });
});

describe('a build that is not a beta', () => {
  const stable = buildRegistry(shippedModules(false), connectors);

  it('opens Home, with the connected systems, Check Vouchers, Requests for Funds, Budget Proposals, Billing Statements, Statements of Account, Acknowledgement Receipts, the Directory, Excuse Letters, Timekeeping, Payroll, Property Leads, Settings with My Profile, This Device, Appearance, Preferences, Company Details, Bank Accounts, User Accounts and Roles, and nothing else', () => {
    expect(stable.refused).toEqual([]);
    expect(registryFor(stable, undefined).modules.filter((m) => !m.soon).map((m) => m.id)).toEqual(['home', 'vouchers', 'funds', 'proposals', 'billing', 'soa', 'receipts', 'directory', 'excuses', 'timekeeping', 'payroll', 'tarps', 'settings', 'profile', 'device', 'appearance', 'preferences', 'company', 'banks', 'accounts', 'roles']);
    expect(stable.modules.map((m) => m.id)).toEqual(buildRegistry(builtInModules, connectors).modules.map((m) => m.id));
    expect(stable.connectors.length).toBe(connectors.length);
    expect(RELEASED.every((id) => builtInModules.some((m) => m.id === id))).toBe(true);
  });

  it('keeps every record where it is kept, and the services the open screens use', () => {
    const everything = buildRegistry(builtInModules, connectors);

    expect(documentLayout(stable.modules)).toEqual(documentLayout(everything.modules));

    for (const name of Object.values(SERVICES)) {
      expect(findService(stable.modules, name)).toBe(findService(everything.modules, name));
    }
  });

  it('marks each screen not released in the rail, and opens it behind "Coming soon"', async () => {
    const store = await KeystoneStore.open(platform, stable.modules.flatMap((m) => (m.onOpen ? [m.onOpen] : [])));

    for (const m of stable.modules.filter((x) => x.soon)) {
      window.location.hash = `#${m.id}`;
      const view = render(<App store={store} registry={stable} />);
      await act(async () => {});

      // Marked in the rail, or in the list of Settings for a page of it.
      const list = within(screen.getByRole('navigation', { name: m.settings ? 'Settings' : 'Keystone' }));
      expect(list.getByRole('button', { current: 'page' })).toHaveAccessibleName(`${m.title}, coming soon`);
      expect(screen.getByRole('heading', { name: m.title, level: 1 })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Coming soon', level: 2 })).toBeInTheDocument();
      // Its screen, out of reach behind the notice, never fails in its place.
      expect(screen.queryByText('This screen hit a problem')).toBeNull();

      view.unmount();
    }
  });

  it('shows Home with every tile, those coming soon marked, and every connected system', async () => {
    const store = await KeystoneStore.open(platform);
    window.location.hash = '#home';
    render(<App store={store} registry={stable} />);
    await act(async () => {});

    const main = within(screen.getByRole('main'));
    expect(main.getByRole('button', { name: /^Check Vouchers/ })).not.toHaveTextContent('Coming soon');
    expect(main.getByRole('button', { name: /^Requests for Funds/ })).not.toHaveTextContent('Coming soon');
    expect(main.getByRole('button', { name: /^Billing Statements/ })).not.toHaveTextContent('Coming soon');
    expect(main.getByRole('button', { name: /^Timekeeping/ })).not.toHaveTextContent('Coming soon');
    expect(main.getByRole('button', { name: /^Overview Coming soon/ })).toBeInTheDocument();
    expect(main.getAllByRole('listitem').length).toBeGreaterThan(stable.connectors.length + 1);
    expect(main.getByText('Connected systems')).toBeInTheDocument();
  });
});
