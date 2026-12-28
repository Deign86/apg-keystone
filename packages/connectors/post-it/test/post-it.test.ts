import { describe, expect, it } from 'vitest';
import type { InstalledApp, PlatformName, SystemBridge } from '@keystone/core';
import { POST_IT_APP, postItConnector } from '../src';

function computer(platform: PlatformName, installed: InstalledApp | null) {
  const did: string[] = [];

  const system: SystemBridge = {
    platform,
    locateApp: async (l) => { expect(l).toBe(POST_IT_APP);

 return installed; },
    launchApp: async (a) => { did.push(`launch ${a.path}`); },
    openUrl: async (u) => { did.push(`open ${u}`); },
    latestRelease: async (repo) => { did.push(`ask ${repo}`);

 return { version: '9.9.9', assets: [] }; },
    installFrom: async (a) => { did.push(`install ${a.name}`); },
  };

  return { env: { system }, did };
}

describe('the APG Post-It shortcut', () => {
  it('looks for the names its installers write', () => {
    expect(POST_IT_APP).toEqual({ macBundleId: 'com.alphapremier.apgpostit', macAppName: 'APG Post-It', windowsUninstallKey: 'APG Post-It', windowsExe: 'apg-post-it.exe' });
  });

  it.each([
    ['windows', 'C:\\Program Files\\APG Post-It\\apg-post-it.exe'],
    ['macos', '/Applications/APG Post-It.app'],
  ] as const)('starts the installed app on %s, and asks GitHub nothing', async (platform, path) => {
    const { env, did } = computer(platform, { path, version: '1.1.10' });

    expect(await postItConnector.open(env)).toBeUndefined();
    expect(did).toEqual([`launch ${path}`]);
  });

  it.each(['windows', 'macos'] as const)('not installed on %s: opens its download page, and fetches nothing', async (platform) => {
    const { env, did } = computer(platform, null);

    expect(await postItConnector.open(env)).toBe('APG Post-It is not on this computer, so its download page is open. Install it, then open it here again.');
    expect(did).toEqual(['open https://azure-cj.github.io/apr-post-it/']);
  });

  it('in a browser: opens its download page, and says it runs on a computer', async () => {
    const { env, did } = computer('web', null);

    expect(await postItConnector.open(env)).toBe('APG Post-It runs on a computer, so its download page is open. Install it there, or open it from Keystone’s desktop app.');
    expect(did).toEqual(['open https://azure-cj.github.io/apr-post-it/']);
  });

  it('offers no update', () => {
    expect(postItConnector.update).toBeUndefined();
  });

  it('shows the app’s own logo', () => {
    expect(postItConnector.logo).toMatch(/logo\.png$/);
  });
});
