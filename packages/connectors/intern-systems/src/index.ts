import { desktopAppShortcut, type AppLocator, type Connector, type DesktopApp } from '@keystone/core';
import logo from './logo.png';

// APG Intern Systems (Deign86/apg-onboarding-system): the interns' systems as one desktop app, APG Daily Progress first
// and APG Onboard and APG Certify next, signed in with a Keystone account and keeping its records in Keystone's
// Firebase project, so every computer with it opens the same ones (docs/adr/0070). Its shortcut on Home opens the app,
// as the attendance tracker's does. Keystone finds it by its bundle id com.alphapremiergroup.internsystems on macOS
// ("APG Intern Systems.app"), and on Windows by the Uninstall registry key "APG Intern Systems" that its NSIS installer
// writes, with apg-intern-systems.exe. Not installed: Keystone fetches its installer from its latest release and opens
// it. Installed and older than that release: "Update to …" shows under its shortcut, the only way it is updated, since
// it has no updater of its own (docs/adr/0029, 0035).

export const INTERN_SYSTEMS_APP: AppLocator = {
  macBundleId: 'com.alphapremiergroup.internsystems',
  macAppName: 'APG Intern Systems',
  windowsUninstallKey: 'APG Intern Systems',
  windowsExe: 'apg-intern-systems.exe',
};

const INTERN_SYSTEMS: DesktopApp = {
  name: 'APG Intern Systems',
  locator: INTERN_SYSTEMS_APP,
  repo: 'Deign86/apg-onboarding-system',
  installers: { windows: /_x64-setup\.exe$/, macArm: /_aarch64\.dmg$/, macIntel: /_x64\.dmg$/ },
};

export const internSystemsConnector: Connector = {
  id: 'intern-systems',
  name: 'Intern Systems',
  logo,
  ...desktopAppShortcut(INTERN_SYSTEMS),
};
