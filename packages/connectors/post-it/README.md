# APG Post-It

APG Post-It (`azure-cj/apr-post-it`): the posting app, a desktop app for Windows and Mac where the team posts the property
listings to Facebook and logs each post.

## Owns
- `src/index.ts`: the connector. Its shortcut starts the app, found by the Uninstall key `APG Post-It` (with
  `apg-post-it.exe`) on Windows, and by its bundle id `com.alphapremier.apgpostit` on macOS. Without it, and in a
  browser, the shortcut opens the app's download page and says why. It updates itself (docs/adr/0091).
- `src/logo.png`: Post-It's own icon (from its `src-tauri/icons/icon.png`).
- `test/post-it.test.ts`: against a fake computer, which app it looks for, that it starts it, the download page and what
  it says on each kind of computer, and that it never asks for an installer or an update.

## Contributes
Its shortcut on Home: Post-It's icon, named APG Post-It.

## Needs
Nothing from Keystone at run time. The app signs in by itself; Keystone keeps no password for it and reads nothing from
it.

## Removing it
Delete its line in `apps/keystone/src/connectors.ts`, its entry in `apps/keystone/package.json` and
`e2e/connectors/post-it.e2e.ts`, then run `npm install`. The shortcut goes; nothing else changes. Post-It keeps working
on the computers that have it.
