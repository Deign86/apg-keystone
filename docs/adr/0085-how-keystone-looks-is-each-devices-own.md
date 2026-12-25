# 0085. How Keystone looks and works is each device's own

Status: Proposed · Date: 2026-12-25 · Adds a light theme to 0080, and two pages to Settings (0081)

## Context

- Keystone had one look: dark, at one size. A bright office, tired eyes or a small screen had nothing to change.
- The owner asked for light mode, text size and the size of everything, and for preferences besides, and approved a
  mock-up of both pages.
- The browser's own zoom is per site and not in the desktop app, and it does not make only the words larger.

## Decision

- **Kept on the device, never in the records.** A person may want light on the office computer and dark on their phone. Nothing is
  written to the cloud, `firestore.rules` are unchanged, and a backup holds none of it. `kept` (ui) keeps one text under
  a name; where the browser refuses, it lasts until Keystone closes. Another tab follows at once.
- **The design system owns the look** (`packages/ui/src/look.ts`): theme, text size, display size, contrast, motion, rows
  a page and how long a message stays. Its own controls read them, so no screen knows of any. A register says it is
  `paged`, not how many rows.
- **The app runtime owns what is Keystone's:** the first screen (`useStartScreen`) and the rail (`useRailPrefs`, which its
  button, ⌘/Ctrl+B and Preferences all change).
- **Dark stays the first look.** Light is chosen, or follows the device when a person asks it to.
- **Light is a second set of the same colour names** in `shared/design/tokens.json` (`light`, and `contrast` for each
  theme). A screen that uses the names is light with no change. `packages/ui/test/look.test.tsx` holds every word on every
  surface to 4.5:1 in all four.
- **Papers never change.** Their colours are in neither set, their text ignores the text size, and printing is at 100%.
- **Text size multiplies every text class,** `text-[13px]` too, in one utility; nothing goes under 11px. A register
  widens its columns with it, so a number is never cut short.
- **Display size zooms the page and each thing that opens over it, one by one** (`ui-scaled`). Zooming them together opened
  menus away from their buttons. A length in the window's size is `--window-w` or `--window-h`, never `vw` or `dvh`.
- **What sits side by side goes by the room it has,** not the window's width: a form and its paper, Home, Overview.
- **The gold logos are deepened by a filter** in light, and a connected system's logo keeps a dark tile.
- **The light theme is on before the first paint** (`apps/keystone/public/first-look.js`), so Keystone does not open black.
- **Two pages under You,** each a module of its own that can be removed: Appearance and Preferences. Every role opens both.
- **User Accounts** changed with them: a person is one cell (initials, name, email), roles filter the list, and what the CEO gave someone besides
  their role is no longer listed. The CEO sees it in that person's menu, which offers to take it back.

## Consequences

- A new colour needs a light one too, or it stays as it is in dark; the test above fails when it cannot be read.
- `min-[…px]` goes by the window, so at 125% it acts late. Use a container (`@min-[…px]`) for anything new.
- Two people sharing one computer share its look.
- **Not checked:** the desktop app on a Mac, and Safari on an iPhone, whose zoom is not Chromium's.
