# 0066. The Daily Progress Report comes into Keystone

Status: Accepted · Date: 2026-12-10

## Context

- **The owner asked** (2026-12-10) to bring the APG Daily Progress Report into Keystone rather than keep it as an app of
  its own. It was `ishixxvi/APC-Daily-Progress-Report-System`: a React and Vite web app where whoever kept it logged the
  interns present each day, the listings and inquiries each one found, their tasks with a time, a status and a
  checklist, and printed a day, a week or a month as the progress report. It also wrote weekly school reports and
  turnover documents.
- **Its records lived in the browser,** in localStorage, and about 8,000 task logs from March 2026 on, with the intern
  lists, were built into its code.
- **Keystone already keeps the interns.** HR's register (docs/adr/0056, 0057, 0064) has every intern on OJT and their
  ID number, the same `APG-2026-###` the report's interns were logged under.
- **Keystone has one sign-in, to its cloud records** (docs/adr/0009). A second sign-in, to Google Drive, would be a
  second place for the same records and a token Keystone keeps (AGENTS.md: no secrets in Keystone).
- **A module's data is one `ext` document in the cloud,** under Firestore's 1 MiB limit (`maxBody`). A year of logs is
  more than that: the logs built into the app were 2.2 MB as JSON.

## Decision

- **A module, `daily-progress`.** The Day tab logs a day; the Progress report tab prints a day, a Monday-to-Friday week
  or a month. Released with the other screens HR uses.
- **One record per day,** under `state.ext['daily-progress'].days`, each with its tasks: who (and their ID number), the
  task, its time, listings, inquiries, status and checklist. In the cloud each day is its own document,
  `keystone/apg/dpr/{date}` (`documents`, docs/adr/0011), which any member reads, writes and removes, as the lists every
  member shares. `cloud-layout.json` and `firestore.rules` name the `dpr` collection together.
- **Interns come from Interns, through a service.** Interns provides `interns.roster` (`SERVICES.internRoster`): the
  interns on OJT, each one's name and ID number, and nothing else of their record. The Daily Progress Report offers
  them to add to a day, and works without it: each name is typed.
- **A rule may say nothing.** Stepping a count, ticking a box or changing a task's status happens many times a day; the
  rule returns an empty message, and `run` (kit) then shows no toast. Every other rule still says what it did.
- **The old logs are brought over once,** outside the screen, as HR's batches were (docs/adr/0057): each task as it was
  logged, its intern named as the register names them where their employee number matched, written once to the
  cloud's `dpr` documents. The screen has no importer, and the code holds no records (docs/adr/0018).
- **Not yet:** the weekly school report and the turnover document. They come next, each a tab of this module, written
  from the same days.

## Consequences

- **Good:**
  - One place for the interns and their daily work; the report's interns are HR's, with their ID numbers.
  - A save writes one day's document, so two people logging different days never save over each other.
  - The Home tile and the Overview figure show today's log and the month's listings.
- **Cost:**
  - Two people changing the same day at once: the later save wins for that day, as for any record every member writes.
    Live updates (docs/adr/0049) show the other's save as it arrives.
  - Opening Keystone in the cloud reads every day's document: about 200 a year.
  - Until the school report and turnover come in, those are written by hand.
