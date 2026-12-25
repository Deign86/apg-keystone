# 0077. List-It is a connected system, and Keystone neither installs nor updates it

Status: Accepted · Date: 2026-12-24, amended 2026-12-25 (List-It has a Mac version, and the shortcut starts it there too) · Builds on [0073](0073-list-its-server-in-keystones-firebase-project.md) · An exception to [0029](0029-keystone-installs-the-connected-apps.md) and [0035](0035-home-shows-every-connected-apps-update.md)

## Context

- **The ask** (2026-12-24, List-It's owner): with List-It's server and records in Keystone's Firebase project (0073) and
  its people signing in with their Keystone accounts, put List-It inside Keystone.
- **What List-It is:** a Windows desktop app (`imainzed5/apg-list-it`), the listings app. It reads the listings' folders
  and photos on the computer, and has screens of its own.
- **Where its releases are:** `imainzed5/apg-list-it-releases`. Keystone's native side fetches installers only from
  Deign86's repositories (`OWNER` in `apps/keystone/src-tauri/src/lib.rs`, 0029).
- **How it updates:** by itself, when it is open. A release can also name the oldest version that still opens, and an
  older copy then asks to be updated before it does anything else.

## Decision

- **One connector, `list-it`,** named APG List-It on Home, with List-It's own icon.
  - Its shortcut starts the installed app, found on Windows by the Uninstall key `APG List-It` with `APGListIt.exe`, and
    on a Mac by its bundle id `com.alphapremier.apglistit`.
  - Without it, and in a browser, the shortcut opens List-It's download page and says why.
- **Keystone does not fetch its installer and offers no "Update to …".** So it is not a `desktopAppShortcut`, and it has
  no entry in `connected-apps.json`. The list of who Keystone installs from is not widened for a shortcut.
- **Keystone reads nothing from it,** and keeps no password for it, as for the other connected systems (0007).

## Consequences

- **Good:** List-It is one click from Home. Nothing changes in the native side, in `firestore.rules` or in what Keystone
  may download.
- **Cost and limits:**
  - Someone without List-It installs it from its page by hand.
  - Home does not say when List-It is behind. List-It says it itself, when it opens.
  - The shortcut is on every member's Home, also for a role List-It gives nothing to. List-It decides who gets in (0073).
- **Later, if wanted:** Keystone could install it as it does the others, by allowing that one repository in
  `allowed_repo` and `allowed_installer`, or by publishing List-It's releases in one of Deign86's. Either is the
  repository owner's decision.
- **Not chosen: List-It's screens as Keystone modules.** It is a whole app with its own native side, server and design,
  and putting it inside would be building it again.
- Checked by `packages/connectors/list-it/test` and `e2e/connectors/list-it.e2e.ts`.
