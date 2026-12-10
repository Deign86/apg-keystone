# Daily Progress Report

The APG Daily Progress Report (`Deign86/apg-daily-progress-report`): the interns' daily tasks, listings and inquiries,
their weekly school reports and turnover documents. It is a web app (React, Vite) that keeps its records in the
company's Google Drive and writes a Google Doc for each month there.

## Owns
- `src/index.ts`: the connector. Its shortcut opens the web app, `https://apg-daily-progress-report.vercel.app`, in the
  browser.
- `src/logo.png`: the app's own icon (from its `public/daily.png`).
- `test/daily-progress.test.ts`: it opens the web app on the desktop and in the browser preview alike, starts nothing
  on the computer, and offers no update: the app is served, so whoever opens it has the latest (docs/adr/0035).

## Contributes
Its shortcut on Home: the Daily Progress Report's logo, named Daily Progress Report. Directory records linked to it
carry the tag `DPR`.

## Needs
Nothing. The app signs in with the company Google account itself; Keystone keeps no Google password or token and
reads none of its records (docs/adr/0007, docs/adr/0066).

## Removing it
Delete its line in `apps/keystone/src/connectors.ts`, its entry in `apps/keystone/package.json` and
`e2e/connectors/daily-progress.e2e.ts`. The shortcut goes; nothing else changes.
