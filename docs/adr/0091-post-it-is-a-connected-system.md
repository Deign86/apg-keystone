# 0091. Post-It is a connected system, and Keystone neither installs nor updates it

Status: Proposed · Date: 2026-12-27 · Builds on [0077](0077-list-it-is-a-connected-system.md) · An exception to [0029](0029-keystone-installs-the-connected-apps.md) and [0035](0035-home-shows-every-connected-apps-update.md)

## Context

- **The ask** (2026-12-27, Post-It's owner): put APG Post-It on Home with the other APG systems. Its people are moving to
  their Keystone accounts, as List-It's did (0073).
- **What Post-It is:** a desktop app for Windows and Mac (`azure-cj/apr-post-it`), where the team posts the property
  listings to Facebook and logs each post.
- **Where its releases are:** in its own repository, `azure-cj/apr-post-it`. Keystone's native side fetches installers
  only from Deign86's repositories and List-It's releases (0029, 0077).
- **How it updates:** by itself, when it is open.

## Decision

- **One connector, `post-it`,** named APG Post-It on Home, with Post-It's own icon.
  - On Windows its shortcut starts the installed app, found by the Uninstall key `APG Post-It` with `apg-post-it.exe`.
    On a Mac it is found by its bundle id `com.alphapremier.apgpostit`.
  - Without it, and in a browser, the shortcut opens Post-It's download page and says why.
- **Keystone does not fetch its installer and offers no "Update to …".** The native side's list of repositories does not
  change.
- **Keystone reads nothing from it,** and keeps no password for it, as for the other connected systems (0007).

## Consequences

- **Good:** Post-It is one click from Home. Nothing changes in `firestore.rules` or in the native side.
- **Cost and limits:**
  - Someone without Post-It installs it from its page by hand, and Home does not say when it is behind. Post-It says it
    itself, when it opens.
  - The shortcut is on every member's Home, also for someone Post-It does not let in. Post-It decides who gets in.
- **Later, if wanted:** Keystone could install and update it as it does the others. That means allowing one more
  repository in `lib.rs`, whose publisher could then offer every computer an installer through Keystone.
- **Not chosen: Post-It's screens as Keystone modules.** It is a whole app with its own native side and server, as List-It
  is (0077).
- Checked by `packages/connectors/post-it/test` and `e2e/connectors/post-it.e2e.ts`.
