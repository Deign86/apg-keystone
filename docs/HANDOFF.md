# Handoff: connecting the systems an intern passes through

As of Dec 25, 2026. For whoever picks this up next, person or agent. Update or delete this file when the work lands.

**In one line:** Keystone's and APG Onboard's sides are built and tested with made-up interns. The attendance tracker's
side is not started, and nothing works end to end until it is. Nothing is released and no pull request is open.

## Where the work is

| Repository | Branch | What is on it |
|---|---|---|
| `Deign86/apg-keystone` | `feat/connected-interns` | Interns and the Daily Progress Report hidden (docs/adr/0082). Rules for the two shared lists, an account's ID card, and the CEO's reminder (docs/adr/0083) |
| `Deign86/apg-onboarding-system` | `feat/interns-from-id-cards` | Add intern starts from an ID card, and needs an email. Hours from the INTERN DTR sheet. Completed apart from the last day |
| `Deign86/alpha-premier-attendance` | none yet | Needs access first. What to build: [attendance-tracker-intern-lists.md](references/attendance-tracker-intern-lists.md) |

Each repository gets one pull request, opened only when the owner of this work says so.

## What was decided

- **The INTERN DTR sheet is the official record of hours.** Its total is used even when it is lower than Onboard's.
  Hours HR types into Onboard stay until HR lets that intern follow the sheet again.
- **Required hours are a minimum.** Interns stay on after them, for a co-intern or until their semester ends. Reaching
  the hours, or being marked Completed, stops nothing.
- **Only a last day HR sets stops an attendance card,** and only after that day has passed.
- **Keystone never removes an account by itself.** It reminds the CEO.
- **No screen for interns or IDs in Keystone.** Onboard and the ID Maker have them.

## What is left, in order

1. **Ask HR whether they still use the cleaning schedule** on Keystone's Interns screen. The Keystone branch hides that
   screen, so this has to be answered before its pull request.
2. **Get access to the attendance tracker,** then build its two parts: sending hours, and turning a card off after the
   last day. They ship together, because Onboard takes hours arriving as the sign that last days are read too.
3. **Try all three together** with a test kiosk and made-up interns.
4. **Release in this order.** Each step is harmless without the next.
   1. Keystone, then publish `firestore.rules` by hand (docs/FIREBASE.md) and compare the live rules with `main`.
   2. The attendance tracker.
   3. APG Intern Systems.
5. **The CEO picks an ID card once** for each intern account made before this. Until then those accounts have no reminder.
6. **Last, if still wanted:** a new hire's name carried from the website to the ID Maker. Not designed in detail.

An idea nobody has decided on: setting one last day for a whole group at once.

## How it was checked

- **Keystone:** the cloud suite (72 tests, `e2e/cloud/interns.e2e.ts` among them) and the accounts end-to-end test pass.
  Unit tests: 1072 pass and 1 fails, `desktop.test.ts` › the native commands. It fails on the Windows checkout used here
  without this work too, as does `npm run check:skills`.
- **Onboard:** typecheck, tests and build pass. Add intern, hours and last day were walked in a browser against the
  Firebase emulators, under Keystone's new rules. Those walks were throwaway scripts and are not in the repository, so
  only the rules and the server side have lasting tests.
- **Not tried:** the packaged desktop app, a real tracker, and the live rules.

## Before you run anything

- **A dev server with a real `.env.local` opens the company's live records.** Use the emulators and the project
  `demo-keystone` for anything that saves.
- **Onboard's branch adds database migration 022,** which only adds columns. The first save from this branch brings the
  shared records to version 22. The code on `main` was checked to open and save such a database. A different migration
  022 merged to `main` first would be skipped there, so renumber if that happens.
- **On Windows, a run of Keystone's unit tests rewrites snapshot line endings.** Undo it with
  `git checkout -- packages/modules/*/test/__snapshots__`.
