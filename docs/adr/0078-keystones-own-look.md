# 0078. Keystone's own look

Status: Proposed, on every screen · Date: 2026-12-24

## Context

- Keystone took its look from the other APG systems: flat cards in 1px outlines, gold tracked capitals over every title
  and table, statuses in outlined Orbitron capsules, figures in Orbitron. With gold on headings, labels, statuses and
  figures alike, nothing stood out, and every screen was a grid of outlined boxes.
- A first round of fixes left the look as it was, and was not different enough. The owner asked for a bolder one that
  shares the depth and readability of APG Post-It without copying it: an official ledger, with an identity of its own.
- **Amounts never lined up.** The screens asked for tabular figures, but Poppins has none: its 1 is about half as wide as
  its 0.
- Overview had one job stated and eight figures, seven buttons, a waiting list and the activity log on it.

## Decision

- **Surfaces are layered, not outlined.** Three warm tones over the ground, each lit along its top edge, with a soft
  shadow (`.plane`). Lines divide rows. Only a place to type keeps an outline.
- **Gold** is for the main action, what is selected and document numbers. A status is a coloured dot and its word. The
  amber of a warning is no longer gold.
- **Orbitron** is for the logo, the greeting and the clock; Poppins for everything else, in sentence case.
- **The keystone** from the logo is the signature, in two places: behind the selected screen's icon in the rail, and on
  empty screens.
- **Page tops are about a third shorter:** the title with what it belongs to beside it, then the finding.
- **Keystone Figures**, Poppins' digits on one width (`scripts/build-figures-font.py`), sets every figure on screen. The
  papers keep Poppins' own digits, so nothing printed changes.
- **Home is the hub:** the greeting, what waits, the screens under Finance and People, the connected systems in one row.
- **Overview answers two questions:** what needs the CEO, and how is the money. A `Figure` may carry `parts`, which split
  the lead figure's bar. A module whose records are already in the waiting list gives no figure; the Directory's count
  and Recent activity stay on their own screens.

## Consequences

- This replaces the parts of the design guide taken from the attendance tracker and the website admin; docs/DESIGN.md is
  rewritten for it. Home, Overview and Check Vouchers came first, then every other screen.
- **Statuses start on the left** after the amount in every register, so their dots line up from screen to screen.
- **On a phone a register's boxes to tick stay hidden** until Select is pressed, so a row there is only what it says.
- Payroll picks the paper it shows (the sheet, or someone's payslip) from a list: a button each did not scale past a few.
- A new digit weight means running the font script again.
