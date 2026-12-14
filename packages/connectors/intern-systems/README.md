# Intern Systems

The interns' systems (`Deign86/apg-onboarding-system`): **APG Onboard** (each intern's onboarding record), **APG
Certify** (their certificates) and **APG Daily Progress** (their daily work, the progress report, the weekly school
report and the turnover). Three web apps served from one office computer, with one HR sign-in (docs/adr/0069).

## Owns
- `src/index.ts`: the connector. Its shortcut opens the systems' **Choose a system** page, `<address>/systems`, in the
  browser, where HR signs in once and picks one. `internSystemsConnector(address)` takes the address the systems are
  served at; without one it is Onboard's port on this computer, `http://localhost:4310`.
- `src/logo.png`: APG Onboard's icon (from the systems' `client/src/assets/onboard-icon.png`).
- `test/intern-systems.test.ts`: it opens the page on the desktop and in the browser alike, at the address given or the
  default, and offers no update: the systems are served, so whoever opens them has the latest (docs/adr/0035).

## Contributes
Its shortcut on Home: APG Onboard's icon, named Intern Systems.

## Needs
The address, from the build: `VITE_INTERN_SYSTEMS_URL` (`apps/keystone/.env.example`), read in
`apps/keystone/src/connectors.ts`, for example `http://apg-office:4310`. Signing in happens on the systems themselves,
with their own HR accounts; Keystone keeps no password for them.

## Removing it
Delete its line in `apps/keystone/src/connectors.ts`, its entry in `apps/keystone/package.json` and
`e2e/connectors/intern-systems.e2e.ts`. The shortcut goes; nothing else changes.
