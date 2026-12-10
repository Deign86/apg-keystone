# 0067. The school report and the turnover keep the app's words

Status: Accepted · Date: 2026-12-10 · Follows [0066](0066-the-daily-progress-report-comes-into-keystone.md) · Word files added by [0068](0068-a-paper-as-a-word-document.md)

## Context

- **0066 brought the Daily Progress Report into Keystone** with the day's log and the progress report, and left two of
  the app's reports for later: the weekly school report an intern hands their school, and the turnover document an
  intern leaves when their OJT ends.
- **Both are written from the logs by the app's own code:** about 1,700 lines of word rules (`narrativeGenerator.ts`,
  `turnoverCompiler.ts`) that turn a day's tasks into bullets and formal paragraphs, a week into a summary, and an
  intern's months of tasks into the job tasks they hand over, with a role read from them. Interns and HR know what
  these read like; schools have received them.
- **The app also wrote them as Word files.** Keystone prints its papers and saves them as PDFs, with no Word writer.

## Decision

- **Two more tabs of `daily-progress`:** School report and Turnover, each a form beside its paper, for one intern with
  logs, to print or save as a PDF. No Word file.
- **The words are the app's, kept exactly.** Its two files come in as `src/narrative.ts` and `src/turnover.ts`,
  changed only to read Keystone's task and to pass the lint. Run on all 7,978 logs brought over (0066), they wrote the
  same text as the app for every day's bullets and paragraphs (2,017), every intern's weeks (542) and every intern's
  turnover (56). `test/reports.test.ts` keeps the app's own results for made-up tasks.
- **What is typed is kept beside the logs, not over them.** A school report's day or week as edited is kept by intern
  and date (or week), and anything not edited reads from the logs, as in the app. A turnover is worked out from the logs
  until it is saved; saving keeps it as edited, and **Start again from the logs** lets it go.
- **Kept in the module's own data** (`ext['daily-progress'].school` and `.turnovers`), which in the cloud is its one
  `ext` document; the days stay one document each (0066). The app had saved no edits to either report, so nothing else
  was brought over.
- **The role on a turnover** comes from Interns: `interns.roster` now gives each intern's role too. With no role there,
  or no Interns, it is read from the work, as the app did.

## Consequences

- **Good:**
  - The reports read as they did, from the same logs, in the same place as the rest of the interns' records.
  - The word rules are tested where they live, and a change to them shows in the tests' expected text.
- **Cost:**
  - No Word file: a school that wants one gets the PDF, or the text copied from the form.
  - The word rules are the app's, heuristics included (a task that does not read as a sentence reads oddly in a
    paragraph); they are kept as they were rather than rewritten, so an improvement is a change of its own.
