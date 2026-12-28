# 0091. APG Post-It is a connected system, which Keystone starts and does not install

Status: Accepted · Date: 2026-12-28 · Follows [0077](0077-list-it-is-a-connected-system.md) as first decided · An exception to [0029](0029-keystone-installs-the-connected-apps.md) and [0035](0035-home-shows-every-connected-apps-update.md)

## Context

- **The ask** (2026-12-28): every APG system on Keystone's Home. APG Post-It (`azure-cj/apr-post-it`), a desktop app for
  Windows and Mac that posts the listings to Facebook, was missing.
- **Where its releases are:** in its own repository, which another member owns. Keystone's native side fetches
  installers only from Deign86's repositories and List-It's releases (`allowed_repo` in `lib.rs`).
- **How it updates:** on Windows by itself, when it is open. On a Mac it does not yet: its repository has no updater key.

## Decision

- **One connector, `post-it`,** named APG Post-It on Home, with Post-It's own icon. It starts the installed app. Without
  it, and in a browser, it opens Post-It's download page and says why.
- **Keystone does not fetch its installer and offers no "Update to …".** Allowing its repository would let whoever can
  publish there offer an installer to every computer with Keystone. That is the owner's to decide, and a shortcut does
  not need it.
- **What List-It on Windows and Post-It do alike is written once,** in core: `openOrDownloadPage`.
- **The daily progress report gets no shortcut of its own.** Daily Progress is on Home already: a tile where the interns'
  apps are built in (0088), and inside Intern Systems where they are not.

## Consequences

- **Good:** Post-It is one click from Home, with nothing changed in the native side or `firestore.rules`.
- **Cost:** whoever lacks it installs it from its page by hand, and Home does not say when it is behind. A Mac hears of a
  new version only from that page.
- **Later, if wanted:** allow its repository in `lib.rs` and make it a `desktopAppShortcut`, as List-It is on a Mac.
- Checked by `packages/connectors/post-it/test` and `e2e/connectors/post-it.e2e.ts`.
