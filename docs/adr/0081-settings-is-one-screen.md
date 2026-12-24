# 0081. Settings is one screen, and each of its pages says it is one

Status: Proposed · Date: 2026-12-24 · Changes where 0075 put the Settings screens, the profile and the foot's notices

## Context

- **Settings was four rail entries** (User Accounts, Data, Bank Accounts, Company Details) at the end of a long list,
  opened a few times a month and scrolled past every day.
- **A person's own settings were in three places:** the name on Profile, in the menu under the name; the password on
  User Accounts, which is about everyone; installing Keystone, in the rail's foot, over the name.
- **Modules may not know each other** (AGENTS.md, rule 3). A Settings screen that imported or listed its pages would
  break when one is removed.

## Decision

- **A module says it is a page of Settings** on its `ModuleDef`: `settings: 'you' | 'company' | 'admin'`, the group it
  is in, placed there by its `order`. The groups are kit's (`SETTINGS_GROUPS`), and `settingsOf` reads the pages from
  the registry. A page keeps everything else a module has: its id and address, its log tag, its services.
- **One module shows them** and says so with `collectsSettings`. It is `packages/modules/settings`: the list on the left,
  the page on the right. It names no page. The registry refuses a second such module.
- **The shell draws that module whenever a page of it is open.** `#company`, `#banks`, `#accounts`, `#data` and
  `#profile` open as before, inside Settings; the rail marks Settings, and the window is titled with the page.
  `#settings` opens the first page.
- **Settings is pinned under the rail's list** (`section: 'foot'`), so it never scrolls away. It takes a key only when
  it is among the first ten.
- **With no room for the list and a page side by side** (a phone, a tablet held upright), `#settings` is the list, and
  a page has a way back to it.
- **What each role opens is unchanged** (docs/adr/0072): Settings lists the pages the registry holds for whoever is
  signed in. Every role opens Settings and This Device, since installing and the version were on everyone's rail.
- **This Device is a small module of its own** (`packages/modules/device`): installing, the version, updates. The update
  check moved up to the shell (`UpdateCheck`), so the rail's notice and that page show one check. The rail still says
  when a newer version is ready; only installing left it.
- **Changing your password moved to My Profile,** with its rules. It is logged under `PROF` from now on; earlier changes
  keep `ACCT`. The shortest password, which User Accounts also holds to, is core's `MIN_PASSWORD`.
- **Two pages have clearer names:** Profile is My Profile, Data is Backup and Data.
- **The pages share one row** (`SettingRow` in ui): what a thing is on the left, its fields or its button on the right.
  A form may put its fields in cards of their own (`FormCard`'s `panels`), and a register may keep its boxes behind
  Select on a wide screen too (`selectFirst`).

## Consequences

- **Good:**
  - The rail is four entries shorter, and removing a module removes its page with nothing else to change.
  - Without the settings module no page is lost: the rail lists them under a Settings heading, as before.
- **Cost and limits:**
  - A page of Settings is one press further away. Go to a screen (⌘/Ctrl+K) opens each by its name, or by "settings".
  - A role added in `apps/keystone/src/roles.ts` names `settings` beside the pages it opens; without it, those pages are
    listed in the rail.
- **Checked by** `packages/modules/settings/test`, `packages/kit/test/rail.test.tsx`, the removal and roles suites,
  `e2e/modules/settings.e2e.ts`, `e2e/mobile/shell.e2e.ts` and `e2e/cloud/accounts.e2e.ts`.
