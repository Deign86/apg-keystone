# 0087. An edited ID keeps what it said before each edit

Status: Accepted · Date: 2026-12-25 · Changes [0078](0078-an-issued-id-can-be-edited.md)

## Context

- **An edited ID said only who edited it last and when** (`editedBy`, `editedAt`, 0078). What it said before was gone,
  so nobody could see what an edit had changed.
- The ask (2026-12-25, Keystone's owner): the edits themselves are to be seen in the ID Maker.

## Decision

- **A card in the ID register may carry `edits`,** a list with one entry for each edit, oldest first: who (`by`,
  `byEmail`), when (`at`), and the fields it changed as they were (`was`) and as they became (`now`).
- **firestore.rules let an edit add one entry, its own, and change no earlier one.** A list sent back as it was found
  is taken too, which is what the ID Maker 2.2.0 does.
- **The list goes with the card to a new number,** which is a new document (0078), and is deleted with the card.
- The ID Maker writes and shows it, from 2.3.0. Keystone reads none of it.

## Consequences

- **Good:** an edit can be checked, and put back by hand.
- **Cost and limits:**
  - `firestore.rules` must be deployed before the ID Maker 2.3.0 is released: until then its edits are refused.
  - What an ID said before an edit made with 2.2.0 was never kept.
  - The rules do not compare `was` and `now` with the card, and a card made under a new number can carry any list. The
    entries are as honest as the app that writes them.
  - Removing an ID removes its edits.
- Checked by `e2e/cloud/id-register.e2e.ts`.
