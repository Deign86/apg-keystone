# Interns

**Hidden** (docs/adr/0082): installed, and opened by nobody. APG Onboard, in APG Intern Systems, keeps HR's interns now. What
this module kept is still read, saved and backed up; what it contributes below shows again once it is opened, by deleting
its id from `HIDDEN` in `apps/keystone/src/modules.ts`.

HR's register of OJT interns, batch by batch, each intern's record (what APG Onboard kept: their papers, scanned and
physical, their hours and pace, and their Google reviews), and the weekly cleaning schedule. Ma'am Jean kept the
register in a spreadsheet ("INTERNS ALPHA PREMIER GROUP", one tab per batch and one for the cleaners) and keeps it here
now. The batches in the spreadsheet were brought over once, each record with the row it came from; there is no
importer (docs/adr/0056, 0057, 0064).

## Owns
- `src/index.tsx`: the screen, in four tabs.
  - **Register:** every intern, the newest batch first, a page at a time, with the percentage of hours done once any
    are recorded. Filters for status (Ongoing, Completed, Incomplete requirements, Terminated, and Dates to check
    while any record has one), for the batch, and a search by name, school or ID number. A row opens the intern's
    record; its menu opens it, edits the details, marks a requirement handed in today, or removes the intern.
  - **Requirements:** who still owes the endorsement letter, medical certificate, NBI or police clearance, MOA or CV,
    each dated or "Not yet".
  - **Google reviews:** the places (at most five) each intern on OJT reviews on Google Maps before their certificate,
    and the reviews waiting to be checked.
  - **Cleaning schedule:** who cleans on each day of the week, with a field to add someone (it offers the interns on
    OJT) and Remove beside each name.
  - **Add intern** opens the form: name, school, course, role, batch, ID number (the next one), dates, schedule, OJT
    hours, contact details and emergency contact, gender, the five requirements (a date, or not needed) and which
    clearance, status, proof of completion, volunteer, and notes. A record brought over from the spreadsheet also
    shows the row it came from, every cell as written, and a date the sheet wrote that is not a date is kept, and
    said, until a date is typed over it.
- `src/record.tsx`: one intern's record, in four tabs, with **Copy reminder** (the message HR sends them) and
  **Edit details**.
  - **Requirements:** each paper's scanned copy (a PDF or picture; the CV may be a Word file) and the day its physical
    copy reached the HR cabinet; "Not needed" for one they are spared.
  - **OJT:** hours rendered as of a day, the percentage, what is left, the pace and the end date; then the Google
    reviews, each recorded, verified, not found (with a note for the intern) or waived by the CEO.
  - **Documents:** the internship work plan and the signed Certificate of Completion.
  - **Details:** everything else on the record.
- `src/onboard.ts`: Onboard's arithmetic, pure: work days from a schedule, hours and pace, scanned and physical copies,
  Google Maps links, the reviews and when they open (90% of the hours, or early), and the reminder. Tested in
  `test/onboard.test.ts`.
- `src/rules.ts`: the records and their rules, tested in `test/rules.test.ts` and `test/onboard.test.ts`:
  - `IN-0001` and on is Keystone's own key; the intern's ID number (`APG-2026-127`) is the next after the highest
    given, in whatever way it was written;
  - saving needs a name and a batch; hours are a number; dates are dates; the end is not before the start; an ID
    number is not someone else's; an email and mobile numbers are well formed. A refusal names its field;
  - Completed, a proof of completion or the signed certificate waits until every Google review is verified or waived;
  - each kept file's path (`interns/<no>/<key>-<nonce>.<ext>`), type and size (at most 15 MB);
  - which requirements are owed, which scans, which dates to check (not a date, or a requirement dated after today);
  - the cleaning schedule;
  - the sentence under the title, the finding and the Overview figure.

## Contributes
- **Home:** a tile, with the number on OJT.
- **Overview:** the "Interns on OJT" figure, with how many owe requirements and the certificates to issue; the
  "Add an intern" button.
- **Finding:** an intern past their end date and still on OJT; else who owes papers; else Google reviews to check;
  else someone behind on their hours; else scanned copies owed; else a completed intern with no certificate issued.
- **Activity:** log tag `INT`.

## Provides
`interns.roster` (`SERVICES.internRoster`, typed `InternRoster` in core, docs/adr/0066): the interns on OJT, each one's
name, ID number and role, by name. The Daily Progress Report adds them to a day with it, and prints the role on a
turnover.

## Needs
- The kernel, and its kept files (`useKeystone().stored`, docs/adr/0064): Firebase Storage in the cloud, a folder
  beside `state.json` on a computer, the browser's storage otherwise. Without them the record says so, and everything
  but the files still works.

## Removing it
The screen, its tile, its figure, its finding, its button and its log filter disappear, and so does the roster
service: the Daily Progress Report then takes each intern's name typed. The interns, the review
places and the cleaning schedule stay in `state.json` under `ext.interns`, and in the cloud in `ext/interns`, and the
kept files under `files/interns/`, until a build with this module opens them again.
