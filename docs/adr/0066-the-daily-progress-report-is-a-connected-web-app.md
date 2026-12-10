# 0066. The Daily Progress Report is a connected web app

Status: Accepted · Date: 2026-12-10

## Context

- **The owner asked** (2026-12-10) to add the APG Daily Progress Report to Keystone. It began as
  `ishixxvi/APC-Daily-Progress-Report-System` and is now the company's private copy,
  `Deign86/apg-daily-progress-report`, with its full history.
- **What it is:** a React and Vite web app for the interns' daily tasks, listings and inquiries, with weekly school
  reports and turnover documents. It kept its records in the browser and carried about 8,000 task logs and the intern
  lists in its code.
- **Where the company keeps things:** Google Drive. The owner chose to keep the app's records there, signed in with the
  company Google account only, with a Google Doc written for each month, and the records taken out of the code
  (`Deign86/apg-daily-progress-report` pull request 1).
- **How Keystone connects to the other systems:** a shortcut that opens the app (docs/adr/0007). Keystone reads nothing
  from them and keeps no password for them.

## Decision

- **A connector, not a module.** `packages/connectors/daily-progress` is a shortcut on Home, the app's own logo, named
  Daily Progress Report, tagged `DPR`. It opens the web app, `https://apg-daily-progress-report.vercel.app`, in the
  default browser, the same on the desktop and in the browser build, as the website's shortcut does.
- **No update offer.** The app is served, so whoever opens it has the latest (docs/adr/0035).
- **Nothing shared.** Keystone does not read the app's Drive records, and the app does not read Keystone's. The app
  signs in with Google itself; Keystone holds no Google token.

## Consequences

- **Good:**
  - Home opens the Daily Progress Report next to the other APG apps.
  - The connector is a few lines; removing it is deleting its line in `apps/keystone/src/connectors.ts`.
- **Cost:**
  - Interns in the Daily Progress Report and employees in Keystone's Directory are kept apart, as for the other
    connected apps.
  - The shortcut needs the app's address; if the app moves, the connector changes with it.
