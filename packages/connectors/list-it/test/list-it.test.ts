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

 return { version: '9.9.9', assets: [] }; },
    installFrom: async (a) => { did.asked.push(a.name); },
  };

  return { system, did };
}

describe('the APG List-It shortcut', () => {
  it('finds the app by the Windows uninstall key its installer writes, and starts it', async () => {
    const app = { path: 'C:\\Users\\agent\\AppData\\Local\\APG List-It\\APGListIt.exe', version: '3.0.0-beta.37' };
    const { system, did } = computer(app);

    expect(await listItConnector.open({ system })).toBeUndefined();

    expect(did.located).toEqual([{ windowsUninstallKey: 'APG List-It', windowsExe: 'APGListIt.exe' }]);
    expect(did.located[0]).toBe(LIST_IT_APP);
    expect(did.launched).toEqual([app]);
    expect(did.opened).toEqual([]);
  });

  it('opens its download page on a Windows computer without it, and says so', async () => {
    const { system, did } = computer(null);

    const said = await listItConnector.open({ system });

    expect(did.opened).toEqual([LIST_IT_DOWNLOADS]);
    expect(did.launched).toEqual([]);
    expect(said).toBe('APG List-It is not on this computer, so its download page is open. Install it, then open it here again.');
  });

  it('says it runs on Windows, on a Mac and in a browser, where it cannot be started', async () => {
    for (const platform of ['macos', 'web'] as const) {
      const { system, did } = computer(null, platform);

      const said = await listItConnector.open({ system });

      expect(did.located, platform).toEqual([]);
      expect(did.opened, platform).toEqual([LIST_IT_DOWNLOADS]);
      expect(said, platform).toBe('APG List-It runs on a Windows computer, so its download page is open. Install it there.');
    }
  });

  // docs/adr/0077: its releases are not Deign86's, and the native side would refuse them. It updates itself.
  it('never asks Keystone to fetch its installer, and offers no update', async () => {
    const { system, did } = computer(null);

    await listItConnector.open({ system });

    expect(did.asked).toEqual([]);
    expect(listItConnector.update).toBeUndefined();
  });

  it('shows its own logo', () => {
    expect(listItConnector.logo).toMatch(/logo\.png$/);
  });
});
