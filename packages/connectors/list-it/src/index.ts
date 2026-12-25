import { desktopAppShortcut, type AppLocator, type Connector, type DesktopApp } from '@keystone/core';
import logo from './logo.png';

// APG List-It (imainzed5/apg-list-it): the listings app, where the team adds, checks and looks after the property
// listings. A desktop app for Windows and Mac that signs in with a Keystone account and keeps its records in its own
// database in Keystone's Firebase project (docs/adr/0073). Its shortcut on Home starts it, found by its bundle id
// com.alphapremier.apglistit on macOS ("APG List-It.app"), and on Windows by the Uninstall registry key "APG List-It"
// that its NSIS installer writes, with APGListIt.exe.
//
// Its two versions come from two places (docs/adr/0077). The Mac's is released in Deign86's repository, so on a Mac it
// is a `desktopAppShortcut` like the others: Keystone fetches it and offers its newer versions. The Windows one is in
// imainzed5's, which the native side does not fetch from: a computer without it gets its download page, and it updates
// itself.

export const LIST_IT_APP: AppLocator = {
  macBundleId: 'com.alphapremier.apglistit',
  macAppName: 'APG List-It',
  windowsUninstallKey: 'APG List-It',
  windowsExe: 'APGListIt.exe',
};

/** Where the Windows installer is, for whoever does not have it: always the latest release. */
export const LIST_IT_DOWNLOADS = 'https://imainzed5.github.io/apg-list-it-releases/';

/** One .dmg for Apple silicon and Intel. */
const ON_A_MAC = desktopAppShortcut({
  name: 'APG List-It',
  locator: LIST_IT_APP,
  repo: 'Deign86/apg-list-it-releases',
  installers: { macArm: /^APGListIt-.+\.dmg$/, macIntel: /^APGListIt-.+\.dmg$/ },
} satisfies DesktopApp);

export const listItConnector: Connector = {
  id: 'list-it',
  name: 'APG List-It',
  logo,
  open: async (env) => {
    const { system } = env;

    if (system.platform === 'macos') return ON_A_MAC.open(env);

    if (system.platform === 'windows') {
      const installed = await system.locateApp(LIST_IT_APP);

      if (installed) return system.launchApp(installed);
    }

    await system.openUrl(LIST_IT_DOWNLOADS);

    return system.platform === 'windows'
      ? 'APG List-It is not on this computer, so its download page is open. Install it, then open it here again.'
      : 'APG List-It runs on a computer, so its download page is open. Install it there, or open it from Keystone’s desktop app.';
  },
  update: async (env) => (env.system.platform === 'macos' ? ON_A_MAC.update?.(env) ?? null : null),
};
