# 0111. The kind of reason follows the reason

Status: Accepted · Date: 2027-01-02 · Extends [0084](0084-excuse-letters.md)

## Context

- **The ask** (2027-01-02): Kind of reason stayed on Academic when the reason was a fever. It should adapt to the reason.
- HR reads the kind in their lists. It started as Academic on every letter, so one nobody changed was often wrong.

## Decision

- **The form guesses the kind from what is typed,** in English or Filipino, by a list of words (`src/reason-kind.ts`). When the reason says none, it looks at the letter's own words
  (docs/adr/0109). When neither does, it is Other.
- **A kind someone picks stays,** whatever they type after. A letter opened again keeps its kind as picked unless the guess agrees with it.
- **No Claude in it.** It changes as they type, costs nothing, works where nobody signs in, and needs no new function.

## Consequences

- A reason in other words is Other until someone picks. A word is added to the list, with its case in `test/reason-kind.test.ts`.
- A letter saved before this with the wrong kind keeps it until someone changes it.
