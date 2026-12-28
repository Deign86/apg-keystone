# 0094. Six text sizes and one set of icons

Status: Accepted · Date: 2026-12-28 · Adds to 0093

## Context

- 0093 left letters and icons alone, since the owner had asked to be consulted on them.
- The screens had some twenty text sizes, 11, 11.5, 12, 12.5, 13 and 13.5px among them, and icons in seven sizes and five
  line weights. Search boxes looked like any other field.
- Shown both ways on Dec 28, 2026, the owner chose "Poppins everywhere, six sizes" and "One set, and mark search boxes",
  for every APG app.

## Decision

- **Six sizes:** 12, 13, 14, 16, 20 and 28px, each times the text size chosen on the device. A figure that must fit its card
  shrinks between two of them.
- **Poppins for everything but the logo, the greeting and the clock,** which keep Orbitron.
- **Icons are 16px beside words and 20 on their own, at one line weight, 1.75,** set once in `styles.css`. A tick in its box
  and the picked screen's icon in the keystone are marks and keep their own size.
- **A box that finds things has a magnifier** (`TextInput search`).
- `npm run check:spacing` refuses a size or a weight outside these.
- The papers keep the sizes they have always been printed at.

## Consequences

- A screen's title is 20px where it was 26, so more of its work shows.
- Nothing is set at 11px. A device set to smaller text may still go down to 11.
