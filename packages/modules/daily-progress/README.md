# Daily Progress Report

**Hidden** (docs/adr/0082): installed, and opened by nobody. APG Daily Progress, in APG Intern Systems, logs the interns' work
now. The days this module kept are still read, saved and backed up; what it contributes below shows again once it is
opened, by deleting its id from `HIDDEN` in `apps/keystone/src/modules.ts`.

What each intern did each day: who was present, the listings and inquiries they found, every task with its time, its
status and its checklist, and the progress report of a day, a week or a month to print or save as a PDF. From the same
logs it writes each intern's weekly school report and their turnover document (docs/adr/0067). It was the APG
Daily Progress Report app (`ishixxvi/APC-Daily-Progress-Report-System`) until it came into Keystone; its logs from March
2026 on were brought over once (docs/adr/0066).

## Owns
- `src/index.tsx`: the screen, in four tabs.
  - **Day:** the day (today, or any day, with the day before and after), the month's listings and inquiries with who
    found the most, and the tasks logged. **Interns present** offers the interns on OJT in Interns who are not on the
    day yet, to tick and add, and takes a name typed for anyone else. Each intern on the day has their tasks: the
    listing task first, with its listings and inquiries stepped up and down by one, then each task with its time, its
    status (In progress, Blocked, Completed) and its checklist to tick. **Add a task** takes several pasted lines as
    a task and its checklist; **Change** edits a task's description, time and checklist, or removes it; **Take off the
    day** removes an intern and their tasks, asking first when they had logged work.
  - **Progress report:** a day, a Monday-to-Friday week or a month beside its paper, to print or export as a PDF or a
    Word document.
  - **School report** and **Turnover** (`src/reports.tsx`), below.
- `src/reports.tsx`: the two reports for one intern with logs, each a form beside its paper.
  - **School report:** the weekdays from one date to another (this week, or last week, with a button each), written
    day by day or as the week in one paragraph. Each day reads as bullets from the logs, or as typed; **Write as
    paragraphs** writes each day's bullets as one formal paragraph, and **Back to the logs' bullets** undoes it. What
    is typed is kept as it is typed.
  - **Turnover:** the job tasks the intern hands over, worked out from their logs, each with who takes it over (the
    interns' names offered as it is typed), their name and role as they print, rows added or removed. **Save
    turnover** keeps it; **Start again from the logs** lets it go.
- `src/documents.ts`: the progress report, the school report and the turnover as Word documents (**Export Word** on
  each form), laid out as their papers are, through the kit's `saveWord` (docs/adr/0068), for whoever changes them
  after they leave Keystone.
- `src/SchoolReportPaper.tsx`: the Weekly Internship Accomplishment Report: the intern, the period, the week's listings
  and inquiries, each weekday's activities or the week's summary, and the lines the intern and the supervisor sign.
- `src/TurnoverPaper.tsx`: the Intern Turnover Document: the intern's name and role, then each job task beside who
  takes it over; words between `**double asterisks**` print in bold.
- `src/narrative.ts` and `src/turnover.ts`: the words of the two reports, as the APG Daily Progress Report app wrote
  them, kept exactly (its bullets, its formal paragraphs and week summary, its turnover job tasks and the role it reads
  from them). Only the task they read is Keystone's. `test/reports.test.ts` holds that app's own results for the same
  tasks.
- `src/ProgressPaper.tsx`: the Daily Progress Report on the letterhead: each day under its own heading, every intern
  with their tasks, the listings and inquiries found, each checklist ticked or not, the time and the status.
- `src/rules.ts`: the records and their rules, tested in `test/rules.test.ts`:
  - one record per day, each task keyed `d20261210-1` and on within its day;
  - an intern is on a day once, by their ID number or their name; adding one starts their listing task;
  - a task needs a description; listings and inquiries are whole numbers, 0 or more; completing a task ticks its
    checklist and reopening it clears the ticks; a day with nobody left on it is not kept;
  - the month's totals and its top lister and inquirer, the report's day, week and month, and the sentence under the
    title;
  - the school report's days and week, what is kept as typed (by intern and day, or by intern and week) and what is
    read from the logs; a turnover as saved or as the logs give it, which needs a name and one job task, tested in
    `test/reports.test.ts`.

## Contributes
- **Home:** a tile, with how many interns are logged today.
- **Overview:** the "Listings this month" figure, with the inquiries and who found the most.
- **Activity:** log tag `DPR`, for interns added to and taken off a day, and a turnover saved. A count stepped up, a box ticked or a task
  changed is saved without a line or a message.
- **Cloud documents:** `documents` keeps each day in `keystone/apg/dpr/{date}`, which any member reads and writes, so a
  year of logs is never one document and a save writes only its day.

## Needs
- `interns.roster` from Interns, for the interns on OJT to add to a day, the role a turnover prints, and the names a
  job task is turned over to. Without it each intern's name is typed, and the screen says so; a turnover's role is
  read from the work.

## Removing it
The screen, its tile, its figure and its log filter disappear. The days stay in `state.json` under
`ext.daily-progress`, and in the cloud in `dpr/{date}`; the school reports' words and the turnovers stay in
`ext/daily-progress`; until a build with this module opens them again.
