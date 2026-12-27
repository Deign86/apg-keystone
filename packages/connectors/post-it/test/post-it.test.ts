import { describe, expect, it } from 'vitest';
import type { AppLocator, InstalledApp, SystemBridge } from '@keystone/core';
import { POST_IT_APP, POST_IT_DOWNLOADS, postItConnector } from '../src';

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
    locateApp: async (l) => {
      did.located.push(l);

      return installed;
    },
    launchApp: async (a) => { did.launched.push(a); },
    openUrl: async (u) => { did.opened.push(u); },
    latestRelease: async (repo) => {
      did.asked.push(repo);

      return { version: '9.9.9', assets: [] };
    },
    installFrom: async (a) => { did.asked.push(a.name); },
  };

  return { system, did };
}

describe('the APG Post-It shortcut', () => {
  it('finds the app by the Windows uninstall key its installer writes, and starts it', async () => {
    const app = { path: 'C:\\Program Files\\APG Post-It\\apg-post-it.exe', version: '1.1.10' };
    const { system, did } = computer(app);

    expect(await postItConnector.open({ system })).toBeUndefined();

    expect(did.located).toEqual([{ macBundleId: 'com.alphapremier.apgpostit', macAppName: 'APG Post-It', windowsUninstallKey: 'APG Post-It', windowsExe: 'apg-post-it.exe' }]);
    expect(did.located[0]).toBe(POST_IT_APP);
    expect(did.launched).toEqual([app]);
    expect(did.opened).toEqual([]);
  });

  it('starts it on a Mac too', async () => {
    const app = { path: '/Applications/APG Post-It.app', version: '1.1.10' };
    const { system, did } = computer(app, 'macos');

    expect(await postItConnector.open({ system })).toBeUndefined();

    expect(did.launched).toEqual([app]);
    expect(did.opened).toEqual([]);
  });

  it('opens its download page on a computer without it, Windows or Mac, and says so', async () => {
    for (const platform of ['windows', 'macos'] as const) {
      const { system, did } = computer(null, platform);

      const said = await postItConnector.open({ system });

      expect(did.opened, platform).toEqual([POST_IT_DOWNLOADS]);
      expect(did.launched, platform).toEqual([]);
      expect(said, platform).toBe('APG Post-It is not on this computer, so its download page is open. Install it, then open it here again.');
    }
  });

  it('says it runs on a computer in a browser, where it cannot be started', async () => {
    const { system, did } = computer(null, 'web');

    const said = await postItConnector.open({ system });

    expect(did.located).toEqual([]);
    expect(did.opened).toEqual([POST_IT_DOWNLOADS]);
    expect(said).toBe('APG Post-It runs on a computer, so its download page is open. Install it there, or open it from Keystone’s desktop app.');
  });

  // docs/adr/0091: it updates itself, and Keystone leaves it to that.
  it('never asks Keystone to fetch its installer, and offers no update', async () => {
    for (const platform of ['windows', 'macos', 'web'] as const) {
      const { system, did } = computer(null, platform);

      await postItConnector.open({ system });

      expect(did.asked, platform).toEqual([]);
    }

    expect(postItConnector.update).toBeUndefined();
  });

  it('shows its own logo', () => {
    expect(postItConnector.logo).toMatch(/logo\.png$/);
  });
});
