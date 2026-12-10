# 0068. A paper as a Word document

Status: Accepted · Date: 2026-12-10 · Changes [0067](0067-the-school-report-and-the-turnover-keep-the-apps-words.md)

## Context

- **0067 left out Word files:** the weekly school report and the turnover document printed and saved as PDFs only, as
  every Keystone paper does. The APG Daily Progress Report app had saved both as Word files too.
- **The owner asked for Word export** (2026-12-10), for the two reports and then for the progress report. A school can
  ask for the weekly report as a Word file, a supervisor edits a turnover before it is filed, and the daily progress
  report goes to people who mark it up.
- **A module may use only core, ui and kit** (AGENTS.md rule 1), so a Word writer a screen uses belongs in the kit, as
  the PDF writer does.

## Decision

- **The kit writes Word documents** (`packages/kit/src/word.ts`): `saveWord(doc, name, files)` asks where to save a
  `.docx`, as `savePdf` does for a PDF. The document is described as blocks (a title, a heading, a centred line,
  facts two to a row, a ruled table, a paragraph, the signature lines), never as HTML, and the kit lays them out under the company's
  name and address in the house's Word look: Calibri, the gold title, a pale gold heading band, light rules. Text
  between `**double asterisks**` is bold (`boldRuns`), as the turnover's paper prints it.
- **On the `docx` library,** loaded only when a document is written (a dynamic import), so the app opens no slower.
- **The Daily Progress Report's three papers offer Export Word** beside Export PDF, each laid out as its paper
  (`src/documents.ts`): the progress report (each day under its heading, every intern named once over their tasks,
  a checklist line as `[x]` or `[ ]`), the weekly school report and the turnover. Keystone's other papers stay PDF
  only: nobody has asked to change them in Word.
- **No native change.** The desktop app writes the file the save dialog chose, whatever its kind; the browser
  downloads it.

## Consequences

- **Good:** a Word file from the same words as the paper; any later screen gets Word export by describing its paper
  as blocks.
- **Cost:**
  - The kit depends on `docx` (about 400 KB, loaded on first use).
  - The Word file is laid out by Word, not by the paper: close to the paper, not the same to the millimetre. The PDF
    stays the paper of record.
