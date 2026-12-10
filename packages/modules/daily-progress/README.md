# Daily Progress Report

What each intern did each day: who was present, the listings and inquiries they found, every task with its time, its
status and its checklist, and the progress report of a day, a week or a month to print or save as a PDF. It was the APG
Daily Progress Report app (`ishixxvi/APC-Daily-Progress-Report-System`) until it came into Keystone; its logs from March
2026 on were brought over once (docs/adr/0066).

## Owns
- `src/index.tsx`: the screen, in two tabs.
  - **Day:** the day (today, or any day, with the day before and after), the month's listings and inquiries with who
    found the most, and the tasks logged. **Interns present** offers the interns on OJT in Interns who are not on the
    day yet, to tick and add, and takes a name typed for anyone else. Each intern on the day has their tasks: the
    listing task first, with its listings and inquiries stepped up and down by one, then each task with its time, its
    status (In progress, Blocked, Completed) and its checklist to tick. **Add a task** takes several pasted lines as
    a task and its checklist; **Change** edits a task's description, time and checklist, or removes it; **Take off the
    day** removes an intern and their tasks, asking first when they had logged work.
  - **Progress report:** a day, a Monday-to-Friday week or a month beside its paper, to print or export as a PDF.
- `src/ProgressPaper.tsx`: the Daily Progress Report on the letterhead: each day under its own heading, every intern
  with their tasks, the listings and inquiries found, each checklist ticked or not, the time and the status.
- `src/rules.ts`: the records and their rules, tested in `test/rules.test.ts`:
  - one record per day, each task keyed `d20261210-1` and on within its day;
  - an intern is on a day once, by their ID number or their name; adding one starts their listing task;
  - a task needs a description; listings and inquiries are whole numbers, 0 or more; completing a task ticks its
    checklist and reopening it clears the ticks; a day with nobody left on it is not kept;
  - the month's totals and its top lister and inquirer, the report's day, week and month, and the sentence under the
    title.

## Contributes
- **Home:** a tile, with how many interns are logged today.
- **Overview:** the "Listings this month" figure, with the inquiries and who found the most.
- **Activity:** log tag `DPR`, for interns added to and taken off a day. A count stepped up, a box ticked or a task
  changed is saved without a line or a message.
- **Cloud documents:** `documents` keeps each day in `keystone/apg/dpr/{date}`, which any member reads and writes, so a
  year of logs is never one document and a save writes only its day.

## Needs
- `interns.roster` from Interns, for the interns on OJT to add to a day. Without it each intern's name is typed, and the
  screen says so.

## Removing it
The screen, its tile, its figure and its log filter disappear. The days stay in `state.json` under
`ext.daily-progress`, and in the cloud in `dpr/{date}`, until a build with this module opens them again.
