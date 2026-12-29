# Intern Systems

APG Intern Systems (`Deign86/apg-onboarding-system`): the interns' systems as one desktop app. **APG Daily Progress**
(their daily work, the progress report, the weekly school report and the turnover), **APG Onboard** (each intern's
onboarding record) and **APG Certify** (their certificates). Keystone's own screens for that work are hidden
(docs/adr/0082). It signs in with a Keystone account and
keeps its records in Keystone's Firebase project, so every computer with it opens the same ones (docs/adr/0070).

A Keystone built with the interns' apps has them in its own menu too (`packages/modules/intern-apps`, docs/adr/0088). This
shortcut stays there, since people still use the desktop app and nothing else updates it (docs/adr/0099).

## Owns
- `src/index.ts`: the connector. Its shortcut opens the app, as the attendance tracker's does (`desktopAppShortcut`):
  found by its bundle id `com.alphapremiergroup.internsystems` on a Mac and by the Uninstall key `APG Intern Systems`
  (with `apg-intern-systems.exe`) on Windows; not installed, its installer is fetched from the latest release; installed
  and older than that release, "Update to …" shows under the shortcut, the only way it is updated (docs/adr/0029, 0035).
- `src/logo.png`: APG Onboard's icon (from the systems' `client/src/assets/onboard-icon.png`), also the app's own icon.
- `test/intern-systems.test.ts`: against a fake computer, which app it looks for, that it starts it, the installer for
  each kind of computer from the real file names of a release, the download page in a browser, and the update offer.

## Contributes
Its shortcut on Home: APG Onboard's icon, named Intern Systems.

## Needs
Nothing from Keystone at run time. The app signs in by itself, with a Keystone account; Keystone keeps no password for
it. Its records are guarded by Keystone's `firestore.rules` (`isys_progress` and each Daily Progress task under
`isys_progress_tasks`, `isys_onboard`, `isys_certify`, and the interns' links under `isys_links`) and `storage.rules`,
checked by `e2e/cloud/intern-systems.e2e.ts` and `e2e/cloud/intern-links.e2e.ts` (docs/adr/0070, 0071, 0074). Its
repository and the installers of one real release are in `apps/keystone/src-tauri/src/connected-apps.json`.

## Removing it
Delete its line in `apps/keystone/src/connectors.ts`, its entry in `apps/keystone/package.json`, its entry in
`apps/keystone/src-tauri/src/connected-apps.json` and `e2e/connectors/intern-systems.e2e.ts`. The shortcut goes;
nothing else changes. The app keeps working on the computers that have it, as long as `firestore.rules` keep its records.
