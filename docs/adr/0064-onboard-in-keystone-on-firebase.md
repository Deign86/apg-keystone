# 0064. APG Onboard's intern records live in Keystone's Interns module, with their files in Firebase Storage

Status: Accepted · Date: 2026-12-09

## Context

- **The ask:** bring APG Onboard (`Deign86/apg-onboarding-system`) into Keystone, with its backend on Firebase. HR's intern
  records should be real: the latest sheets on Drive, kept in Keystone's records.
- **What Onboard was:** its own app, an Express server and a database, for HR's work on each OJT intern: their
  profile, five requirements each with a scanned copy and a physical copy, their hours and pace, Google reviews before
  the certificate, and a link each intern opened. A second app, Certify, made the certificates.
- **What Keystone had:** the Interns module (0056, 0057), HR's register brought over from the spreadsheet, with four
  requirements as dates and no files. Keystone kept no files at all: its records are JSON (0009).

## Decision

- **One module, grown:** Onboard becomes the Interns module's record of each intern, not a module of its own. They
  are the same people and the same register, so the id `interns`, the log tag `INT` and the saved key
  `ext.interns` stay. A row opens the record, in four tabs:
  - **Requirements:** endorsement letter, medical certificate, NBI or police clearance, MOA and, new, the CV. Each has
    a scanned copy (a file) and a physical copy (the day it reached the HR cabinet, the date the register always kept).
  - **OJT:** hours rendered as of a day, the percentage, what is left, the pace over the work days so far and the
    projected end, behind schedule when the days left need more than 8 hours each. Then the Google reviews.
  - **Documents:** the internship work plan and the signed Certificate of Completion.
  - **Details:** course, role, gender, email, mobile number, address and emergency contact.
- **Google reviews before the certificate:** HR lists up to five places on the Google reviews tab. An intern on OJT
  sends a link for each, once 90% of their hours are in or HR opens it early; HR verifies each, says it was not found,
  or the CEO waives it. Completed, a proof of completion or the signed certificate waits until every review is
  verified or waived. With no places listed nothing is asked, and an intern already done is never held.
- **Copy reminder:** the record writes the message HR sends an intern (what is still owed, the hours and the reviews)
  and copies it, for HR to paste into Messenger or email. Keystone sends nothing itself.
- **Files are a kernel capability:** `Platform.storedFiles` (`put`, `read`, `remove` by path), given to a screen as
  `useKeystone().stored`. A module keeps files only under its own id (`interns/IN-0001/medical-k3x9.pdf`) and saves
  the path, name, type, size, when and by whom in its record. Each path is new, so a replacement never overwrites
  the file it replaces before the record moves to it.
  - **In the cloud:** Firebase Storage, under `keystone/apg/files/<module>/…`. `storage.rules` lets only a member
    (the same member document `firestore.rules` reads) open, keep or delete a file: a PDF, Word file or picture of at
    most 15 MB. Keystone reads bytes through the SDK, so no link to a file is ever handed out.
  - **On a computer:** beside `state.json`, under `files/`. **In a browser without the cloud:** in IndexedDB.
- **The rules stay pure:** `src/onboard.ts` holds Onboard's arithmetic (work days, pace, copies, reviews, the
  reminder); `src/rules.ts` the changes, each logged. A file is uploaded by the screen, then the rule records it; if
  the rule refuses, the screen removes the file again.
- **No Express server:** what Onboard's server did is a rule here, saved as every record is.

## Consequences

- **Good:** HR has one register and one record per intern, with the papers themselves, in the records every member
  signs in to. Removing a member closes the files too.
- **Firebase Storage needs the Blaze plan.** The bucket's CORS must allow GET (`storage.cors.json`), since the browser
  reads bytes. docs/FIREBASE.md says how.
- **The saved state only grows:** every Onboard field is optional and left out while empty, so a record from before
  is saved exactly as it was. `places` is written only once there is one.
- **Medical certificates and clearances are sensitive personal information (RA 10173).** They are kept only in
  Storage, behind the members-only rules, never in the repository, never by a public link.
- **Not yet:** Onboard's link each intern opened (it needs a page outside the sign-in, and rules for it), Certify's
  certificates, and suspensions. Each is a later decision.
