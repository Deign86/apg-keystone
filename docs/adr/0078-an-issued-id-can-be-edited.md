# 0078. An issued ID can be edited and removed

Status: Accepted · Date: 2026-12-24 · Changes [0025](0025-the-id-register-is-kept-in-keystones-project.md)

## Context

- **A card in the ID register could never be changed or removed**, by anyone (0025). A misspelt name stayed until the
  project's owner edited it in the Firebase console.
- The owner asked for ID records to be editable, and not final, in the Alpha Premier ID Maker. Keystone stays a
  shortcut to that app (0007, 0046): it neither reads nor writes the register.

## Decision

- **firestore.rules let a member edit and remove a card.** An edit keeps the number, and who issued it (`by`,
  `byEmail`), and adds who edited it and when (`editedBy`, `editedAt`).
- **Another number is another document:** the card is issued again under it and the old one removed, in one commit.
- **A number is still given once.** The ID Maker issues by asking Firestore to create the number's document, which is
  refused when there is one.

## Consequences

- **Good:** a mistake on a card can be put right where cards are made.
- **Cost and limits:**
  - `firestore.rules` must be deployed before an ID Maker that edits is released.
  - Any member can remove a card, as they can other records, and its number can then be given again.
  - The attendance kiosk reads the interns' cards only when their count changes, and never changes a person it has: an
    edited name does not reach it, and one card removed as another is added goes unseen until the next is added.
