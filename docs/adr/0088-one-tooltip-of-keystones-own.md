# 0088. One tooltip of Keystone's own

Status: Proposed · Date: 2026-12-25 · Adds to the look in 0080

## Context

- Hovering showed the browser's own tooltip (`title`): small, grey, late, in the system's font, the same in light and
  dark, and never for someone on a keyboard.
- Most of them repeated a name already in full view, because a table's name had one whether or not it was cut short.
- The owner asked for a tooltip of Keystone's own.

## Decision

- **`Tip` in `@keystone/ui`** goes round one element and says a few words on it. It is Base UI's `Tooltip`, as every
  control with focus behaviour is, so it opens for the pointer and the keyboard, and Escape or a press closes it.
- **One tooltip on screen, held by `FeedbackProvider`.** Every `Tip` opens the same one, so moving along the rail shows each
  name at once, and a table of names costs no more than its rows.
- **A tip says what its words are.** `more` adds something, and is read aloud as the control's description. `name` is the
  name of a control that shows only an icon. `cut` is the words it is on, shown only while they are cut short.
- **Keys are set apart from words** ("Check Vouchers", then "Ctrl+3").
- **Nothing is only in a tooltip.** It never opens by touch, so a phone loses nothing a person must know.
- **Lint refuses an HTML element's `title`** (`keystone/no-browser-tooltip`), and `Button` takes none.

## Consequences

- The interns' apps keep their own look (docs/adr/0087), and their own tooltips.
- A `Tip` drawn outside `FeedbackProvider`, as in one part's test, is only the element inside it.
