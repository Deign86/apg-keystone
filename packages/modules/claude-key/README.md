# Claude API Key

Where the CEO or IT puts in the key Keystone asks Claude with, when it drafts a text for somebody to send (docs/adr/0101). A page of
Settings, under Admin (docs/adr/0081), which opens for nobody else.

## Owns
- `src/index.tsx`: the screen. Which key is in place (its last four characters, who put it in and when), a box to paste another,
  **Remove…**, and a link to where keys are made.
  - A key is tried with Claude before it is kept, so one that does not work is refused here with the reason.
  - A key is never shown again: the box empties, and nobody can read it back.
  - **Records kept on this computer:** nobody signs in, so it says there is no key.
- `src/rules.ts`: its sentences and its log lines, tested in `test/rules.test.ts`.

The key is not in the saved state, in a backup, or on any computer. Keystone's server keeps it (`apps/server`), behind core's
`claudeKey` service (`SERVICES.claudeKey`), which the app's `platform/claude.ts` provides.

## Contributes
- **Activity:** log tag `AI` (filter "Claude"): a key put in or removed, and by whom. Never any of the key.

## Needs
The `claudeKey` service, which only the platform of a cloud build provides, with Keystone's functions deployed (docs/FIREBASE.md, step 7).

## Removing it
The page and its log filter disappear. A key already put in stays on the server, and texts are still drafted with it.
