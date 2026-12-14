import { describe, expect, it } from 'vitest';
import type { AppLocator, AppRelease, InstalledApp, ReleaseAsset, SystemBridge } from '@keystone/core';
import { INTERN_SYSTEMS_APP, internSystemsConnector } from '../src';

/** What the shortcut asked the computer to do. */
interface Calls {
  located: AppLocator[];
  launched: InstalledApp[];
  opened: string[];
}

function computer(installed: InstalledApp | null, platform: SystemBridge['platform'] = 'windows') {
  const did: Calls = { located: [], launched: [], opened: [] };

  const system: SystemBridge = {
    platform,
    locateApp: async (l) => { did.located.push(l);

 return installed; },
    launchApp: async (a) => { did.launched.push(a); },
    openUrl: async (u) => { did.opened.push(u); },
  };

  return { system, did };
}

// The real file names of release v0.1.0 (Deign86/apg-onboarding-system), so a renamed asset fails here and not on
// someone's desk.
const asset = (name: string): ReleaseAsset => ({ name, url: `https://github.com/Deign86/apg-onboarding-system/releases/download/v0.1.0/${name}`, digest: 'sha256:00' });

const V010: AppRelease = {
  version: '0.1.0',
  assets: ['APG.Intern.Systems_0.1.0_aarch64.dmg', 'APG.Intern.Systems_0.1.0_x64-setup.exe', 'APG.Intern.Systems_0.1.0_x64.dmg'].map(asset),
};

describe('the Intern Systems shortcut', () => {
  it('finds the app by the bundle id and Windows uninstall key its installers write, and starts it', async () => {
    const app = { path: 'C:\\Users\\hr\\AppData\\Local\\APG Intern Systems\\apg-intern-systems.exe' };
    const { system, did } = computer(app);

    await internSystemsConnector.open({ system });

    expect(did.located).toEqual([{
      macBundleId: 'com.alphapremiergroup.internsystems', macAppName: 'APG Intern Systems',
      windowsUninstallKey: 'APG Intern Systems', windowsExe: 'apg-intern-systems.exe',
    }]);
    expect(did.located[0]).toBe(INTERN_SYSTEMS_APP);
    expect(did.launched).toEqual([app]);
    expect(did.opened).toEqual([]);
  });

  it('opens its download page when it is not installed and the computer cannot fetch installers (Keystone in a browser)', async () => {
    const { system, did } = computer(null, 'web');

    await internSystemsConnector.open({ system });

    expect(did.opened).toEqual(['https://github.com/Deign86/apg-onboarding-system/releases/latest']);
  });

  it('not installed: fetches the installer for this computer from its latest release', async () => {
    for (const [platform, arch, file] of [['windows', undefined, 'APG.Intern.Systems_0.1.0_x64-setup.exe'], ['macos', 'arm64', 'APG.Intern.Systems_0.1.0_aarch64.dmg'], ['macos', 'x64', 'APG.Intern.Systems_0.1.0_x64.dmg']] as const) {
      const { system } = computer(null);
      const fetched: string[] = [];

      const said = await internSystemsConnector.open({ system: {
        ...system, platform, arch,
        latestRelease: async (repo) => { expect(repo).toBe('Deign86/apg-onboarding-system');

 return V010; },
        installFrom: async (a) => { fetched.push(a.name); },
      } });

      expect(fetched).toEqual([file]);
      expect(said).toMatch(/Its installer is open/);
    }
  });

  it('offers the newer version of an installed copy, and nothing to one that is up to date (docs/adr/0035)', async () => {
    const installed = (version: string) => ({
      system: {
        ...computer({ path: 'apg-intern-systems.exe', version }).system,
        latestRelease: async () => V010,
        installFrom: async () => {},
      },
    });

    const update = await internSystemsConnector.update?.(installed('0.0.9'));

    expect(update?.version).toBe('0.1.0');
    expect(await update?.install(installed('0.0.9'))).toBe('The installer for APG Intern Systems 0.1.0 is open. Close APG Intern Systems first, then finish the installer.');
    expect(await internSystemsConnector.update?.(installed('0.1.0'))).toBeNull();
  });

  it('shows APG Onboard’s own logo', () => {
    expect(internSystemsConnector.logo).toMatch(/logo\.png$/);
  });
});
