# 0076. Toasts keep off what a person is working on

Status: Accepted · Date: 2026-12-21

## Context

- **Every message is a toast** (`useNotify` in `@keystone/ui`): a save, a refusal, a change someone else made. Up to
  three stack at the bottom of the window, centred beside the rail, up to 520px wide. Each lasts 3.2 seconds, or 6 for
  a refusal or someone else's change. The pointer over them, or a finger on one, holds them all (Base UI), so they can
  be read.
- **They covered forms.** On an Interns record at 1280×720, filing a paper, a refused scan, a kept scan and a removed
  one leave three toasts at y 550–700. Opening Update hours puts its Save hours button at y 582–618, under them. A tap
  there landed on a toast. Moving the pointer to the button held the toasts, so they never cleared while it was there.
  An end-to-end test had to save with Enter instead (#141).
- **The choices looked at:**
  - **A smaller stack** (`limit`): one toast is about 40px tall, so it covers less, but still covers a form that ends
    at the foot of the window. Older messages, refusals included, would wait unseen and run out.
  - **Taps through where a toast shows nothing:** the toasts are as wide as their stack, so there is nowhere to tap
    through. A toast that let taps through itself would hide the button being tapped.
  - **A corner forms do not use:** Keystone has none. A form's buttons are at its foot on the right, its fields run
    from the left, and the right of a screen's header holds its main action.
  - **Shorter timeouts:** a refusal must stay long enough to read, and holding them by the pointer still traps.

## Decision

- **The toasts move off what a person is working on:** the control they last pressed or moved to (`pointerdown`,
  `click`, `focusin`), with its form or else the panel it is in. They show at the bottom of the window, as before,
  and move to the top while the bottom would cover more of that than the top would. Covering the control itself
  counts most, then its form or panel. A tie stays where it is, so they move only when they must.
- **The same rule everywhere:** one viewport in `packages/ui/src/overlays.tsx`, the same on every screen, phone and
  tablet included, with the rule in one plain function, `toastEdge`. It is weighed again before a new toast is drawn,
  once what a press did is drawn, and as the page scrolls or the window changes size. Once the toasts are gone they
  go back to the bottom.
- **Toasts never cover a dialog, a menu or a list,** which open in front of them (the z-index scale in
  `packages/ui/src/styles.css`). A control in one of them moves nothing.
- **Their order follows the edge:** the newest is the furthest from it, so the others stay where they are. At the top
  they slide in from above.
- **Past the limit of three,** a toast now waits out of sight. Before, Base UI marked it inert but it still showed and
  could not be dismissed.

## Consequences

- **A form at the foot of the window keeps its buttons in reach while messages show.** The Interns test taps Save
  hours again, as before #141, and first checks that nothing lies over it. A phone and a tablet check the same by touch, on
  Timekeeping's holiday form (`e2e/mobile/records.e2e.ts`).
- **At the top, toasts can cover a screen's header,** and on a phone the Menu button, for as long as they show. They
  go there only when the work is at the bottom, and each toast has its own Dismiss button.
- **A form that grows under the toasts on its own,** with nothing pressed, focused or scrolled, is weighed again only
  at the next of those, or at the next toast.
