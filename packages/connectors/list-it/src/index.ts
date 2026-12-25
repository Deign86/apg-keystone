import type { AppLocator, Connector } from '@keystone/core';
import logo from './logo.png';

// APG List-It (imainzed5/apg-list-it): the listings app, where the team adds, checks and looks after the property
// listings. A desktop app for Windows and Mac that signs in with a Keystone account and keeps its records in its own database in
// Keystone's Firebase project (docs/adr/0073). Its shortcut on Home starts it, found by its bundle id
// com.alphapremier.apglistit on macOS ("APG List-It.app"), and on Windows by the Uninstall registry key "APG List-It"
// that its NSIS installer writes, with APGListIt.exe.
//
// It is not a `desktopAppShortcut` like the other desktop apps (docs/adr/0077): its releases are in imainzed5's
// repository, and the native side fetches installers only from Deign86's. So a computer without it gets its download
// page, and Home offers no update: List-It updates itself, and a copy too old to work says so when it opens.

export const LIST_IT_APP: AppLocator = {
  macBundleId: 'com.alphapremier.apglistit',
  macAppName: 'APG List-It',
  windowsUninstallKey: 'APG List-It',
  windowsExe: 'APGListIt.exe',
};

/** Where its installer is, for whoever does not have it: always the latest release. */
export const LIST_IT_DOWNLOADS = 'https://imainzed5.github.io/apg-list-it-releases/';

export const listItConnector: Connector = {
  id: 'list-it',
  name: 'APG List-It',
  logo,
  open: async ({ system }) => {
    if (system.platform !== 'web') {
      const installed = await system.locateApp(LIST_IT_APP);

      if (installed) return system.launchApp(installed);
    }

    await system.openUrl(LIST_IT_DOWNLOADS);

    return system.platform === 'web'
      ? 'APG List-It is an app for Windows and Mac, so its download page is open. Install it on your computer.'
      : 'APG List-It is not on this computer, so its download page is open. Install it, then open it here again.';
  },
};
