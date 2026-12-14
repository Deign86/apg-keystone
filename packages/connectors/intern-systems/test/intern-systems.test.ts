import { describe, expect, it } from 'vitest';
import type { SystemBridge } from '@keystone/core';
import { DEFAULT_ADDRESS, internSystemsConnector, systemsPage } from '../src';

function fakeComputer(platform: SystemBridge['platform']) {
  const opened: string[] = [];
  const started: string[] = [];

  const system: SystemBridge = {
    platform,
    locateApp: async () => null,
    launchApp: async (app) => { started.push(app.path); },
    openUrl: async (u) => { opened.push(u); },
  };

  return { system, opened, started };
}

describe('the interns’ systems shortcut', () => {
  it('opens their Choose a system page in the browser, on the desktop and in the browser alike', async () => {
    for (const platform of ['macos', 'windows', 'web'] as const) {
      const computer = fakeComputer(platform);

      await internSystemsConnector('http://apg-office:4310').open({ system: computer.system });

      expect(computer.opened).toEqual(['http://apg-office:4310/systems']);
      expect(computer.started).toEqual([]);
    }
  });

  it('opens Onboard’s port on this computer when the build names no address', async () => {
    const computer = fakeComputer('windows');

    await internSystemsConnector().open({ system: computer.system });

    expect(DEFAULT_ADDRESS).toBe('http://localhost:4310');
    expect(computer.opened).toEqual(['http://localhost:4310/systems']);
  });

  it('takes the address however it is written: a trailing slash, a page, spaces, or nothing', () => {
    expect(systemsPage('http://192.168.1.20:4310/')).toBe('http://192.168.1.20:4310/systems');
    expect(systemsPage(' https://interns.example.test/interns/12 ')).toBe('https://interns.example.test/systems');
    expect(systemsPage('')).toBe('http://localhost:4310/systems');
  });

  it('refuses an address that is not one, when Keystone starts, not when someone clicks', () => {
    expect(() => internSystemsConnector('apg-office')).toThrow();
  });

  it('offers no update: the systems are served, so whoever opens them has the latest (docs/adr/0035)', () => {
    expect(internSystemsConnector().update).toBeUndefined();
  });

  it('shows APG Onboard’s own logo', () => {
    expect(internSystemsConnector().logo).toMatch(/logo\.png$/);
  });
});
