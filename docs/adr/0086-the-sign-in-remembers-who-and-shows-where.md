# 0086. The sign-in remembers who used the device, and shows where the company is

Status: Proposed · Date: 2026-12-25 · Adds to 0009, 0012 and 0016

## Context

- The sign-in was a logo, a paragraph and a boxed form, and asked for the whole email again every time. Keystone signs
  out after ten minutes unused (0012), so most people type it several times a day.
- Keystone's icon is about to change, so the screen should not be built around the one it has.
- The owner chose, out of four rounds of mock-ups, a plain form with "Welcome back" over a picture of the Tektite Towers in
  Ortigas Center.

## Decision

- **The form is all there is to do.** No panel and no paragraph: a heading, the fields, one button. The same frame holds a
  forgotten password (0016) and why the records could not open.
- **The device remembers who signed in last** (`last-person.ts`): their name and email, never the password, kept in the
  browser and nowhere else. The next time it says "Welcome back, Ana" and asks for the password alone.
  - Kept only once Keystone has opened for them, so an account the records refuse is not welcomed back.
  - **Remember me on this device** is ticked to begin with. Signing in with it unticked forgets whoever was kept.
  - **Change** starts blank for someone else.
- **The button is never greyed out before it is pressed.** A browser may fill in a saved password without telling the page. Pressed too
  early, it says what is missing.
- **The button is ink, not gold.** The only gold on the page is the lit windows and the box that is ticked.
- **The name is in words, with no mark,** until the new icon is in.
- **The picture is worked out in code** (`skyline.ts`), from photographs of the towers: their glass corners narrow down in steps,
  the shape of a keystone. It is night in dark and day in light. It is hidden from screen readers, never moves, and keeps
  to the space under the form. Its colours are its own, in `styles.css`.

## Consequences

- On a shared computer the next person sees the last one's name and email until someone signs in with the box unticked.
- A person who changes their name is welcomed by the old one until they next sign in.
- A new icon goes where the word Keystone is, in `Gate.tsx`.
- **Not checked:** the desktop app on a Mac, and Safari on an iPhone.
