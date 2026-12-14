# 0069. APG Onboard and the Daily Progress Report as connected systems on Home, at an address each build is given

Status: Accepted · Date: 2026-12-14

## Context

- **The owner asked** (2026-12-14) to keep merging Rainier's APG Onboard (`Deign86/apg-onboarding-system`) and Ishii's
  Daily Progress Report (`Deign86/apg-daily-progress-report`), both forked, and to make them reachable through Keystone
  the way the other connected systems are, so that the owner's interns can test them.
- **What is already in Keystone:** Onboard's intern records are the Interns screen (0064), and the Daily Progress
  Report is the Daily Progress screen (0066, 0067, 0068). Both bring the apps' work in; neither replaces the apps yet.
- **The apps have their own accounts and roles.** Onboard signs HR in as an admin or staff member; the Daily Progress
  Report keeps its own records. Interns testing them use those accounts, not Keystone's.
- **Neither is a desktop app,** so `desktopAppShortcut` (0029, 0035) does not fit. Onboard is a Node server run on an
  office PC (port 4310); the Daily Progress Report is a Vite web app. Neither has a fixed public address yet: draft pull
  request #128 waited on one for the Daily Progress Report.

## Decision

- **Two connectors,** `onboard-app` and `daily-progress-app`: shortcuts on Home under Connected systems, each the app's
  own logo, opening the app in the browser on a computer and in the web app alike, like the website's (0007). The `-app`
  ids keep them apart from the `interns` and `daily-progress` screens, as `id-maker-app` is from `id-maker`.
- **Each address is a build variable,** `VITE_ONBOARD_APP_URL` and `VITE_DAILY_PROGRESS_APP_URL`, set where Keystone is
  built: Vercel for the web app, the repository's Actions variables for the installers. The composition root
  (`apps/keystone/src/connectors.ts`) reads them and hands each connector its address; the connector packages read no
  build variable themselves.
- **One shortcut for a served app,** core's `webAppShortcut({ name, address })`: opens the address when it is `http` or
  `https` with a host (`webAppAddress`), and otherwise opens nothing and says the app has no address in this version of
  Keystone yet. It offers no update: a served app is always its latest.
- **Keystone hands the apps nothing and reads nothing from them.** Their sign-ins and roles stay theirs (AGENTS.md: no
  secrets in Keystone).

## Consequences

- **Good:** the interns reach both apps from Home, and the owner can move an app (another PC, a host) by changing one
  variable and rebuilding, with no code change.
- **An address on the office network opens only there.** `http://<pc>:4310` reaches Onboard from a computer on that
  network; from a phone outside it, the browser cannot reach it. Hosting Onboard on a public HTTPS address is IT's
  decision, made in Onboard's repository (its README, "Install and run").
- **Until an address is set, each shortcut is on Home and says it has none.** Nothing else depends on it.
- **The website's shortcut keeps its fixed address,** the company's own domain, which does not move.
- **Not yet:** the rest of the merge (Onboard's intern links and Certify, the Daily Progress Report's Drive sync) are
  later decisions, each in the screen that brings it in.
