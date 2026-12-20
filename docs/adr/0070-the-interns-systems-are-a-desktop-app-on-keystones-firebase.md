# 0070. The interns' systems are a desktop app on Keystone's Firebase, like the other connected apps

Status: Accepted · Date: 2026-12-14 · Changes [0069](0069-the-interns-systems-are-a-connected-system.md) · Changed by [0074](0074-daily-progress-saves-each-task-on-its-own.md): each Daily Progress task is also saved on its own, under `isys_progress_tasks`

## Context

- **Under 0069** the Intern Systems shortcut opened a web address the build named (`VITE_INTERN_SYSTEMS_URL`). The
  systems were three web servers on one office computer with their records in SQLite files there. A Keystone built
  without the address opened `localhost`, which worked only on that computer, and changing the computer meant a new
  Keystone build.
- **The ask** (2026-12-14): it has to work differently and across different computers, modelled like the other APG
  systems. Those are desktop programs: the attendance tracker, the ID Maker and Alpha Branding Studio.
  - Keystone installs them from their GitHub releases, opens them, and offers their newer versions (0029, 0035).
  - The attendance tracker and the ID Maker sign in with a Keystone account and keep their records in Keystone's
    Firebase project (0025, 0028, 0030).
  - Asked where the interns' records should live, the owner chose Keystone's Firebase over a host computer on the
    office network.

## Decision

- **APG Intern Systems, one desktop app** in `Deign86/apg-onboarding-system` (`src-tauri/`).
  - It is a Tauri app, `com.alphapremiergroup.internsystems`, with a per-user NSIS installer on Windows (Uninstall key
    `APG Intern Systems`, `apg-intern-systems.exe`) and a dmg for each Mac chip.
  - Its releases are made by its own `release.yml` on a `v*` tag.
  - It has no updater of its own.
- **The shortcut is `desktopAppShortcut`,** as the attendance tracker's is. Its id, name and icon stay the same.
  - It finds the app and starts it.
  - When the app is missing, it fetches the installer for the computer from the latest release.
  - When the installed copy is older than that release, "Update to …" shows under the shortcut. This is the only way
    the app is updated.
  - Its repository and first release are in `connected-apps.json`.
  - `VITE_INTERN_SYSTEMS_URL` is gone.
- **It signs in with a Keystone account,** and only a member of `keystone/apg` opens anything, as in Keystone. Keystone
  keeps no password for it, and reads nothing from it.
- **Its records are under `isys_…`,** as the attendance kiosk's are under `att_…`. APG Daily Progress comes first:
  - Its records file is kept as `isys_progress/head` (version, who saved it and when, their uid, how many parts) plus
    `isys_progress/v{n}p{i}` (the text in parts), since one document holds at most 1 MiB.
  - Any member reads and saves them. A head names its own member and holds exactly those fields.
  - A part holds only `text`. The head is never removed; a version's parts are removed once a newer one replaces them.
  - Someone who is not a member sees nothing.
  - These rules sit outside `cloud-layout.json`, as `att_…`'s do, because Keystone never writes these documents.
- **Its interns come from the ID register,** read as the attendance tracker reads it (0026): each intern card issued in
  the last six months.
- **APG Onboard and APG Certify move into the app next,** each in a change of its own, with its own collections and
  rules here. Until then their cards in the app say so, and their web version still runs on the office computer.

## Consequences

- **Good:**
  - The shortcut works on every computer, with no address to set and no office computer to keep on.
  - A new computer needs Keystone and a member account, and nothing else.
  - Removing a member closes the app too.
- **Cost and limits:**
  - Anyone who uses the app needs a Keystone member account, which also opens Keystone's records. A narrower kind of
    account, or a grant like `attendanceAdmin` (0030) for the app's screens, is a later decision.
  - The rules must be published (`firebase deploy --only firestore:rules`) before the app can save.
  - Each save writes the whole Daily Progress records file: about 1 MB a year of logs, a few seconds after each
    change. Firestore's free plan allows 20,000 writes a day. Per-day documents, as Keystone's own Daily Progress
    Report keeps (0066), would write less, but would change the app's screens.
  - The app is not code-signed, so Windows SmartScreen and macOS ask on first open, as for the other apps (0029).
  - Two places hold the same work while the app is tested: Keystone's Interns and Daily Progress Report screens, and
    the app. Which one HR uses, and whether their records move, is still a later decision (0069).
  - Checked by `packages/connectors/intern-systems/test`, `e2e/connectors/intern-systems.e2e.ts`,
    `e2e/cloud/intern-systems.e2e.ts` and `connected-apps.test.ts`.
