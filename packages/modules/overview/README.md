# Overview

## Owns
Two questions, on one screen without scrolling: what needs the CEO, and how is the money.

## Contributes
Its Home tile's figure, `stat`: Waiting on you, the number of items its own card lists, counted from the installed
modules Home hands it (docs/adr/0021).

It collects, from whatever modules are installed:
- **`waiting`:** the main panel, the five most urgent first, See all for the rest in place; each opens with its module's
  `openWaiting`.
- **`figure`:** the one marked `lead` (what is owed, from Billing) has the panel beside it, with a bar split as its
  `parts` are; the others share one quiet row underneath. Each opens its module's screen.
- **`finding`:** the sentence under the title.
- **`create`:** what the one New button's menu lists.

## Needs
Nothing. Without a lead figure, Waiting on you takes the whole width.

## Removing it
Home shows everything that waits in place, with See all, instead of leading here.
