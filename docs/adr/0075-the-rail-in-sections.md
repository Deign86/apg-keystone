# 0075. The rail in sections, each screen saying where it sits, with keys shown while Ctrl is held

Status: Accepted · Date: 2026-12-21 · Changes the rail that 0046 renumbered · Settings changed by 0079

## Context

- **The rail had grown to twenty screens in one list,** ordered by each module's `order` alone. Finance, people and
  settings screens sat side by side, and every entry carried its ⌘/Ctrl key beside its title. Keys past 9 had none, so
  the badges promised a shortcut on half the rail and not the other half.
- **The foot was crowded.** Who was signed in, where the records are kept, live updates paused, Keystone's version, an
  update, installing the web app and Sign out were stacked under the list, and Profile sat in Settings although it is
  about the person, not the company.
- **Keystone is keyboard first, and stays so.** People open screens by ⌘/Ctrl+number all day; whatever changes in the
  rail must not take that away.
- **Modules may not know each other** (AGENTS.md, rule 3). A grouping the shell decided by listing module ids would
  break that, and a module removed would leave a hole in a list the shell holds.

## Decision

- **A module says where it sits,** on its `ModuleDef`, beside `order`:
  - `section`: `finance`, `people` or `settings` (`RAIL_SECTIONS` in kit), or `account` for a screen of the person's
    own. With none, the screen sits at the top, above the sections (Home, Overview, Activity Log).
  - `icon`: a Lucide icon component, drawn at 16px, stroke 1.75. Modules depend on `lucide-react` themselves.
  - `short`: a shorter title where its own does not fit the rail (Acknowledgement Receipts is "Receipts"). Screen
    readers still hear the full title.
- **Kit lays the rail out** (`railOf` in `packages/kit/src/rail-layout.ts`): the top group, then each section in
  `RAIL_SECTIONS` order, each sorted by `order`. It names no module. A section with nothing installed in it is not shown.
- **The keys follow the rail:** ⌘/Ctrl+0 to 9 open the first ten screens in the order the rail shows them
  (`RAIL_KEYS`), as before, and Home's tiles carry the same numbers. A screen of the person's own takes no key.
- **The keys show only while asked for.** Holding ⌘/Ctrl for a quarter of a second swaps each of those ten icons for its
  key; letting go puts the icons back. The foot shows the key with "Hold to show screen keys", and "+ a number to open"
  while it is held (not on a phone, which has no such key). Nothing else in the rail shows a key.
- **Go to a screen** (⌘/Ctrl+K, and the button under the brand) opens a list of every screen the person may open,
  filtered as they type, with each one's section and key. It reaches screens past the tenth by keyboard too.
- **Sections fold** under their headings. **The rail narrows** to its icons (72px) with ⌘/Ctrl+B or its button; each
  entry is still named for screen readers and in its tooltip. Both are kept on that computer (`localStorage`,
  `keystone.rail`), not in the records.
- **The foot is the person:** their name and role, and the line under it (where the records are kept, or whether live
  updates run). It opens a menu beside it with the screens of their own (Profile), the keyboard shortcuts (⌘/Ctrl+/),
  where the records are kept, Keystone's version, and Sign out. A notice that needs them (an update, installing the web
  app, live updates paused, a save that failed) sits above it.
- **On a phone** the same list and foot are in the drawer the Menu button opens. **On a short window** (under 600px, a
  phone or a tablet on its side) the whole rail scrolls as one column, so the list never shrinks below a few rows.

## Consequences

- **Good:**
  - Twenty screens read as four short groups, and the rail no longer promises a key it does not have.
  - A module added or removed takes its place in the rail, its key and Home's numbering with it; no list in the shell
    changes. `apps/keystone/src/test/removal.test.tsx` already renders every screen with each part removed.
  - Every screen can be reached by keyboard, the eleventh and later through Go to a screen.
- **Cost and limits:**
  - Every module depends on `lucide-react` for its icon. A module without an `icon` shows a plain square.
  - The keys moved: Activity Log is ⌘/Ctrl+2, Check Vouchers 3, Requests for Funds 4, Budget Proposals 5, Billing
    Statements 6, Statements of Account 7, Acknowledgement Receipts 8, Directory 9. Timekeeping and the screens after it
    have none, and open through Go to a screen.
  - Profile is no longer on the rail but in the menu under the person's name. Its own screen says "Your account".
  - The account button's name is the person's name; their role and where the records are kept are its description.
    Tests look for the name, and for the role as text beside it (`e2e/support/rail.ts`).
- **Checked by** `packages/kit/test/rail.test.tsx` (the layout, the keys held and pressed, folding, narrowing, the
  shortcuts), `packages/ui/test/palette.test.tsx`, `e2e/screens.e2e.ts` (holding Ctrl, ⌘/Ctrl+K, narrowing and folding
  kept after a reload, the account menu) and `e2e/mobile/` (every entry takes a finger at every phone and tablet size).
