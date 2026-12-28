import { openOrDownloadPage, type AppLocator, type Connector } from '@keystone/core';
import logo from './logo.png';

// APG Post-It (azure-cj/apr-post-it): where interns copy a listing's public text and photos, post it to Facebook and log
// the link. A desktop app for Windows and Mac. Its shortcut on Home starts it, found by its bundle id
// com.alphapremier.apgpostit on macOS ("APG Post-It.app"), and on Windows by the Uninstall registry key "APG Post-It"
// that its NSIS installer writes, with apg-post-it.exe. A computer without it gets its download page: Keystone fetches
// no installer from its repository and offers no update (docs/adr/0091).

export const POST_IT_APP: AppLocator = {
  macBundleId: 'com.alphapremier.apgpostit',
  macAppName: 'APG Post-It',
  windowsUninstallKey: 'APG Post-It',
  windowsExe: 'apg-post-it.exe',
};

/** Its own page, with the latest installer for Windows and Mac. */
export const POST_IT_DOWNLOADS = 'https://azure-cj.github.io/apr-post-it/';

export const postItConnector: Connector = {
  id: 'post-it',
  name: 'APG Post-It',
  logo,
  open: (env) => openOrDownloadPage(env, { name: 'APG Post-It', locator: POST_IT_APP, downloads: POST_IT_DOWNLOADS }),
};
