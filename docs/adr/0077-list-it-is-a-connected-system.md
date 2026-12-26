# 0077. List-It is a connected system, and Keystone installs and updates it only on a Mac

Status: Accepted · Date: 2026-12-24, amended 2026-12-26 (its Mac version, below) · Builds on [0073](0073-list-its-server-in-keystones-firebase-project.md) · An exception to [0029](0029-keystone-installs-the-connected-apps.md) and [0035](0035-home-shows-every-connected-apps-update.md)

## Context

- **The ask** (2026-12-24, List-It's owner): with List-It's server and records in Keystone's Firebase project (0073) and
  its people signing in with their Keystone accounts, put List-It inside Keystone.
- **What List-It is:** a Windows desktop app (`imainzed5/apg-list-it`), the listings app. It reads the listings' folders
  and photos on the computer, and has screens of its own.
- **Where its releases are:** `imainzed5/apg-list-it-releases`. Keystone's native side fetched installers only from
  Deign86's repositories then (`OWNER` in `apps/keystone/src-tauri/src/lib.rs`, 0029).
- **How it updates:** by itself, when it is open. A release can also name the oldest version that still opens, and an
  older copy then asks to be updated before it does anything else.

## Decision

- **One connector, `list-it`,** named APG List-It on Home, with List-It's own icon.
  - On Windows its shortcut starts the installed app, found by the Uninstall key `APG List-It` with `APGListIt.exe`.
  - Without it, and in a browser, the shortcut opens List-It's download page and says why.
- **On Windows Keystone does not fetch its installer and offers no "Update to …".**
- **Keystone reads nothing from it,** and keeps no password for it, as for the other connected systems (0007).

## Amended 2026-12-26: its Mac version

Every APG app is to have a Mac version. From its next release, List-It's Windows and Mac versions come out together in
`imainzed5/apg-list-it-releases`.

- **On a Mac it is a `desktopAppShortcut` like the others:** found by its bundle id `com.alphapremier.apglistit`,
  fetched when it is missing, and offered under its shortcut when a newer one is out. Its line in `connected-apps.json`
  is marked `macOnly`.
- **The native side allows that one repository** (`LIST_IT_RELEASES` in `lib.rs`) beside Deign86's, and no other of
  imainzed5's. Whoever can publish there can now offer a Mac an installer through Keystone. The digest check only shows
  that the file is the one published.
- **On Windows nothing changes:** it updates itself.
- **Until a release has a `.dmg`,** a Mac without List-It gets that release's page, and no update is offered.
- **Not chosen:** a second place for its Mac installers under Deign86. Someone would have to copy each version there, and
  a Mac could fall behind Windows.

## Consequences

- **Good:** List-It is one click from Home. Nothing changes in `firestore.rules`.
- **Cost and limits:**
  - On Windows, someone without List-It installs it from its page by hand, and Home does not say when it is behind.
    List-It says it itself, when it opens.
  - The shortcut is on every member's Home, also for a role List-It gives nothing to. List-It decides who gets in (0073).
- **Later, if wanted:** Keystone could install it on Windows as it does the others, now that its repository is allowed.
- **Not chosen: List-It's screens as Keystone modules.** It is a whole app with its own native side, server and design,
  and putting it inside would be building it again.
- Checked by `packages/connectors/list-it/test` and `e2e/connectors/list-it.e2e.ts`.
