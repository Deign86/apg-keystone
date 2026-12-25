import { describe, expect, it } from 'vitest';
import type { AppLocator, InstalledApp, SystemBridge } from '@keystone/core';
import { LIST_IT_APP, LIST_IT_DOWNLOADS, listItConnector } from '../src';

/** What the shortcut asked the computer to do. */
interface Calls {
  located: AppLocator[];
  launched: InstalledApp[];
  opened: string[];
  asked: string[];
}

function computer(installed: InstalledApp | null, platform: SystemBridge['platform'] = 'windows') {
  const did: Calls = { located: [], launched: [], opened: [], asked: [] };

  const system: SystemBridge = {
    platform,
    locateApp: async (l) => { did.located.push(l);

 return installed; },
    launchApp: async (a) => { did.launched.push(a); },
    openUrl: async (u) => { did.opened.push(u); },
    latestRelease: async (repo) => { did.asked.push(repo);

 return { version: '9.9.9', assets: [{ name: 'APGListIt-9.9.9.dmg', url: '' }] }; },
    installFrom: async (a) => { did.asked.push(a.name); },
  };

  return { system, did };
}

describe('the APG List-It shortcut', () => {
  it('finds the app by the Windows uninstall key its installer writes, and starts it', async () => {
    const app = { path: 'C:\\Users\\agent\\AppData\\Local\\APG List-It\\APGListIt.exe', version: '3.0.0-beta.37' };
    const { system, did } = computer(app);

    expect(await listItConnector.open({ system })).toBeUndefined();

    expect(did.located).toEqual([{ macBundleId: 'com.alphapremier.apglistit', macAppName: 'APG List-It', windowsUninstallKey: 'APG List-It', windowsExe: 'APGListIt.exe' }]);
    expect(did.located[0]).toBe(LIST_IT_APP);
    expect(did.launched).toEqual([app]);
    expect(did.opened).toEqual([]);
  });

  it('starts it on a Mac too', async () => {
    const app = { path: '/Applications/APG List-It.app', version: '3.0.0-beta.38' };
    const { system, did } = computer(app, 'macos');

    expect(await listItConnector.open({ system })).toBeUndefined();

    expect(did.launched).toEqual([app]);
    expect(did.opened).toEqual([]);
  });

  it('fetches its installer on a Mac without it, Apple silicon or Intel', async () => {
    for (const arch of ['arm64', 'x64'] as const) {
      const { system, did } = computer(null, 'macos');

      const said = await listItConnector.open({ system: { ...system, arch } });

      expect(did.asked, arch).toEqual(['Deign86/apg-list-it-releases', 'APGListIt-9.9.9.dmg']);
      expect(did.opened, arch).toEqual([]);
      expect(said, arch).toBe('APG List-It 9.9.9 was not on this computer. Its installer is open: finish it, then open APG List-It here again.');
    }
  });

  it('offers a Mac the newer version, from one beta to the next', async () => {
    const { system } = computer({ path: '/Applications/APG List-It.app', version: '3.0.0-beta.37' }, 'macos');
    const at = (version: string) => ({ system: { ...system, latestRelease: async () => ({ version, assets: [{ name: `APGListIt-${version}.dmg`, url: '' }] }) } });

    expect((await listItConnector.update?.(at('3.0.0-beta.38')))?.version).toBe('3.0.0-beta.38');
    expect(await listItConnector.update?.(at('3.0.0-beta.37'))).toBeNull();
  });

  it('opens its download page on a Windows computer without it, and says so', async () => {
    const { system, did } = computer(null);

    const said = await listItConnector.open({ system });

    expect(did.opened).toEqual([LIST_IT_DOWNLOADS]);
    expect(did.launched).toEqual([]);
    expect(said).toBe('APG List-It is not on this computer, so its download page is open. Install it, then open it here again.');
  });

  it('says it runs on a computer in a browser, where it cannot be started', async () => {
    const { system, did } = computer(null, 'web');

    const said = await listItConnector.open({ system });

    expect(did.located).toEqual([]);
    expect(did.opened).toEqual([LIST_IT_DOWNLOADS]);
    expect(said).toBe('APG List-It runs on a computer, so its download page is open. Install it there, or open it from Keystone’s desktop app.');
  });

  // docs/adr/0077: its Windows releases are not Deign86's, and the native side would refuse them. It updates itself.
  it('never asks Keystone to fetch its installer on Windows, and offers no update there', async () => {
    const missing = computer(null);
    const old = computer({ path: 'C:\\APGListIt.exe', version: '0.0.1' });

    await listItConnector.open({ system: missing.system });

    expect(await listItConnector.update?.({ system: old.system })).toBeNull();
    expect([...missing.did.asked, ...old.did.asked]).toEqual([]);
  });

  it('shows its own logo', () => {
    expect(listItConnector.logo).toMatch(/logo\.png$/);
  });
});
