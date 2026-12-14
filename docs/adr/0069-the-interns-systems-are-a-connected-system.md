# 0069. The interns' systems are a connected system, opened at an address the build names

Status: Accepted · Date: 2026-12-14 · Changed by [0070](0070-the-interns-systems-are-a-desktop-app-on-keystones-firebase.md): a desktop app on Keystone's Firebase, with no address to set

## Context

- **The ask** (2026-12-14): start merging the two interns' systems, Raineer's APG Onboard
  (`Deign86/apg-onboarding-system`, with APG Certify) and Ishi's Daily Progress Report
  (`Deign86/apg-daily-progress-report`), and make them reachable from Keystone the way the other connected systems are,
  so the IT interns can test them.
- **The merge happens in Onboard's repository.** Its split plan already named the Daily Progress Report as "a third app
  on the same pattern" as Certify. It is now APG Daily Progress there: its own server on port 4330, the HR sign-in of
  Onboard, its records in one file on the office computer with a version check on every save, and its interns from
  Onboard's register over the bridge (`GET /api/bridge/roster`), as Keystone's own Daily Progress Report takes them from
  Interns through `interns.roster` (docs/adr/0066).
- **They are web apps on one office computer,** not desktop apps with releases: Onboard on 4310, Certify on 4320, Daily
  Progress on 4330, with a "Choose a system" page at `/systems` behind one HR sign-in. The computer's address is not
  decided yet (the split plan's Step 4), and differs between a test setup and the office.
- **Keystone already has screens for the same work:** Interns (docs/adr/0056, 0057, 0064) and the Daily Progress Report
  (docs/adr/0066-0068). This does not change them.

## Decision

- **One connector, `intern-systems`,** named Intern Systems on Home with APG Onboard's icon. Its shortcut opens
  `<address>/systems` in the browser, like the website's (docs/adr/0007): one shortcut, since the three share a sign-in
  and their own page to choose between them.
- **The address comes from the build,** `VITE_INTERN_SYSTEMS_URL`, read only in `apps/keystone/src/connectors.ts` and
  passed to `internSystemsConnector(address)`. Unset, it is `http://localhost:4310`, Onboard's port on the same
  computer. No computer's address is written in the code (docs/adr/0018).
- **No update and no installer:** the systems are served, so whoever opens them has the latest (docs/adr/0035), and
  nothing is added to `connected-apps.json`.
- **Keystone reads nothing from them** and keeps no password for them: they sign in with their own HR accounts.

## Consequences

- **Good:** the interns' systems are one click from Home on every Keystone, desktop and web, for testing, while they
  stay separate programs that can be removed by deleting one line (AGENTS.md › Removing a part).
- **Cost:** a build that does not set the address opens `localhost`, which works only on the computer serving the
  systems. A release for the office needs `VITE_INTERN_SYSTEMS_URL` set once the address is decided.
- **Two places for the same work while it is tested:** Keystone's Interns and Daily Progress Report screens keep the
  company's records in the cloud; the systems keep theirs on their computer. Which one HR uses from now on, and whether
  their records move, is a later decision.
