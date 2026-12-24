# 0082. Interns and the Daily Progress Report are hidden; APG Intern Systems does their work

Status: Accepted · Date: 2026-12-25 · Settles what [0069](0069-the-interns-systems-are-a-connected-system.md) and [0070](0070-the-interns-systems-are-a-desktop-app-on-keystones-firebase.md) left for later · Hides the screens of [0056](0056-interns.md), [0064](0064-onboard-in-keystone-on-firebase.md) and [0066](0066-the-daily-progress-report-comes-into-keystone.md)

## Context

- **The ask** (2026-12-25): hide Keystone's Interns and Daily Progress Report, since the connected intern system has its
  own.
- **The same work had two places.** APG Intern Systems (`Deign86/apg-onboarding-system`) has the interns' records,
  requirements, scans, hours and Google reviews (APG Onboard), their certificates (APG Certify), and the daily log with
  its day, week and month reports, the school report and the turnover (APG Daily Progress). 0074 records that the office
  logs its progress there.
- **Taking the two modules out would touch their records.** Each logged day is a document in `dpr`, which only an
  installed `daily-progress` reads. Without it a backup would leave the days out, and restoring an earlier backup would
  write them all into one document, past Firestore's limit, so the cloud would refuse it.

## Decision

- **A module can be hidden** (`hidden` on `ModuleDef`): installed, and opened by nobody, whoever is signed in and in
  every build. It has no rail entry, Home tile, Overview figure, finding, waiting item, "New …" button, log filter or
  place in Go to a screen, and its address opens Home. `registryFor` leaves it out, as it leaves out a screen a role
  does not open (0072).
- **What it keeps goes on.** Its records are read, saved and backed up, its cloud documents stay in the layout, and its
  services answer.
- **The composition root says which:** `HIDDEN` in `apps/keystone/src/modules.ts`, now `interns` and `daily-progress`.
  To open one again, delete its id there.
- **The way to that work is the Intern Systems shortcut on Home** (0070), unchanged.

## Consequences

- **Good:** one place for the interns' work, a shorter People section, and nothing lost or moved.
- **Cost and limits:**
  - **Nothing is copied to APG Intern Systems.** The interns, the scans and the changes made in Keystone stay in
    Keystone's records. HR's sheet can be imported there; the rest is entered there.
  - **The cleaning schedule has no other home yet.** APG Intern Systems does not have one.
  - **APG Intern Systems is a desktop app,** for Windows and Mac. The two screens also opened on a phone.
  - **An HR Intern** (0072) opens Home, the Directory, Timekeeping and their pages of Settings. The role still names the
    two screens, for the day one opens again.
  - Opening Keystone still reads every logged day, about 200 documents a year.
  - The two screens' end-to-end walks went with them, as did keeping a scan through the screen: git keeps them in the
    history of `e2e/modules/interns.e2e.ts`, `e2e/modules/daily-progress.e2e.ts`, `e2e/cloud/daily-progress.e2e.ts` and
    `e2e/cloud/files.e2e.ts`. The packages' own tests, the removal suite and the rules' tests still run.
- **Deleting the modules** is a later decision, as 0079 was for the ID Maker, once their records are no longer needed.
- **Checked by** `packages/kit/test/registry.test.ts`, `apps/keystone/src/test/released.test.tsx`, the two modules'
  files in `e2e/modules`, and `e2e/cloud/daily-progress.e2e.ts`: a day kept in the cloud stays through a save and is in
  the backup.
