# 0097. Property Leads is a board

Status: Accepted · Date: 2026-12-29 · Extends [0096](0096-tarps-the-callers-turn-into-listings.md)

## Context

- With its first 169 leads in, the register was ten rows of text a page, one status at a time. The owner asked for something
  "more like a kanban board so its interactive and not an eyesore".
- Where a lead stands is worked out from its calls and its listing, never typed (0096). A card dropped in a column must not
  become a second, typed status that disagrees with them.
- A caller often has the board on the phone they call from, where six columns do not fit.

## Decision

- **A column for each place a lead can stand,** in the order the work goes: To call, Call back, In talks, Listed, Closed, No number.
  A lead is a card with its photo, place, property, last call and a button that calls its first number.
- **Moving a card says what happened.** `moveOf` in `rules.ts` works out what a move takes: a call, with only the outcomes that lead to
  that column; the listing it became; the number that is missing; or taking back the last call or the listing, which is done at once. Where a card
  cannot go, the board says why. So the calls are still the only record of where a lead stands.
- **A card is dragged with the browser's own drag and drop,** and its menu has the same moves for the keyboard and a finger. No library.
- **Where there is less than 900px,** the board shows one column at a time, picked from chips above it.
- **A column shows 30 cards at first,** and a photo is opened only when its card is nearly in view, then kept small until the page closes.
- The register, and its "All" list, are gone. The search looks through every column at once.

## Consequences

- **Good:** the whole pipeline is on view, and a call is logged in a drag and a press.
- **Cost:** a lead called more than once cannot be dragged back to To call; its calls are taken back one at a time from the
  open lead. The first look at a column downloads its photos, about 250 KB each. Nothing in the records or `firestore.rules` changes.
