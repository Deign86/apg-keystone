# 0093. One scale of space and corners

Status: Accepted · Date: 2026-12-28 · Adds to the look in 0080

## Context

- The owner asked for every design element to be checked for consistency, margins, padding and borders above all, with Don
  Norman's *The Design of Everyday Things* and Steve Krug's *Don't Make Me Think* in mind.
- Measured in the browser, 29 views had ten sizes of corner (2, 3, 4, 5, 6, 7, 8, 10 and 12px, and capsules) and seven insets
  for a card. A box to type in had 7px corners and the button beside it 8.
- A register's words started 22px into a card, or 28 where the card had a heading, whose own words started at 18. Every screen with a register changed its
  card's inset by hand to make up for it.
- The picked one of a few choices was filled with gold, as the screen's main button is. The picked tab was raised with gold words.

## Decision

- **A card has one inset**, `space.card` in `tokens.json`: 20px, 16 on a phone. `p-card`, `px-card` and `-mx-card` follow it.
- **`Register` lines its words up with the card it is in.** Its rows reach 10px further out, for their tint.
- **Three corners, 12, 8 and 4**, each held 4px inside the one before, so nested corners stay parallel. `input`, `tile`,
  `pill` and `idCard` are gone.
- **What is chosen looks chosen the same way everywhere:** raised, with gold words. A gold fill is left for the button that acts.
- **`npm run check:spacing`** (part of `npm run check`) refuses a corner by number, a space in odd pixels, and the
  half steps between the scale's.
- The papers keep the measures they have always been printed at.

## Consequences

- A form is a little taller: 16px from field to field where it was 14.
- No letter and no icon changed. Those were put to the owner on their own.
