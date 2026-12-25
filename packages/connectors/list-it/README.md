# APG List-It

APG List-It (`imainzed5/apg-list-it`): the listings app, a desktop app for Windows and Mac where the team adds, checks and looks
after the property listings. It signs in with a Keystone account, takes each member's role from Keystone, and keeps its
records in its own database and bucket in Keystone's Firebase project (docs/adr/0073).

## Owns
- `src/index.ts`: the connector. Its shortcut starts the app, found by its bundle id `com.alphapremier.apglistit` on
  macOS, and by the Uninstall key `APG List-It` (with `APGListIt.exe`) on Windows. A Mac without it gets its installer
  from `Deign86/apg-list-it-releases`, and is offered its newer versions. On Windows without it, and in a browser, the
  shortcut opens the app's download page and says why: the Windows version updates itself, and its releases are not in a
  repository Keystone's native side fetches from (docs/adr/0077).
- `src/logo.png`: List-It's own icon (from its `app/src-tauri/icons/icon.png`).
- `test/list-it.test.ts`: against a fake computer, which app it looks for, that it starts it, the download page and what
  it says on each kind of computer, that a Mac gets its installer and its updates, and that Windows never asks for either.

## Contributes
Its shortcut on Home: List-It's icon, named APG List-It.

## Needs
Nothing from Keystone at run time. The app signs in by itself, with a Keystone account; Keystone keeps no password for
it and reads nothing from it.

## Removing it
Delete its line in `apps/keystone/src/connectors.ts`, its entry in `apps/keystone/package.json` and
`e2e/connectors/list-it.e2e.ts`, then run `npm install`. The shortcut goes; nothing else changes. List-It keeps working
on the computers that have it.
