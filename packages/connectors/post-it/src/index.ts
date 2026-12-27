import type { AppLocator, Connector } from '@keystone/core';
import logo from './logo.png';

// APG Post-It (azure-cj/apr-post-it): the posting app, where the team posts the property listings to Facebook and logs
// each post. A desktop app for Windows and Mac. Its shortcut on Home starts it, found on Windows by the Uninstall
// registry key "APG Post-It" that its NSIS installer writes, with apg-post-it.exe, and on macOS by its bundle id
// com.alphapremier.apgpostit ("APG Post-It.app").
//
// A computer without it gets its download page, and it updates itself: its releases are not in a repository the native
// side fetches from (docs/adr/0091).

export const POST_IT_APP: AppLocator = {
  macBundleId: 'com.alphapremier.apgpostit',
  macAppName: 'APG Post-It',
  windowsUninstallKey: 'APG Post-It',
  windowsExe: 'apg-post-it.exe',
};

/** Where its installers are, for whoever does not have it: always the latest release. */
export const POST_IT_DOWNLOADS = 'https://azure-cj.github.io/apr-post-it/';

export const postItConnector: Connector = {
  id: 'post-it',
  name: 'APG Post-It',
  logo,
  open: async ({ system }) => {
    if (system.platform === 'web') {
      await system.openUrl(POST_IT_DOWNLOADS);

      return 'APG Post-It runs on a computer, so its download page is open. Install it there, or open it from Keystone’s desktop app.';
    }

    const installed = await system.locateApp(POST_IT_APP);

    if (installed) return system.launchApp(installed);

    await system.openUrl(POST_IT_DOWNLOADS);

    return 'APG Post-It is not on this computer, so its download page is open. Install it, then open it here again.';
  },
};
