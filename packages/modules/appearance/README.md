# Appearance

How Keystone looks on this device (docs/adr/0085). A page of Settings, under You (docs/adr/0081).

## Owns
- `src/index.tsx`: the screen, a row each: **Theme** (Dark, Light, Same as this device), **Text size**, **Display size**, **Contrast** and
  **Motion**, and **Reset**, which puts these five back and leaves what Preferences keeps.
- Tested in `test/screen.test.tsx`, and in the browser in `e2e/modules/appearance.e2e.ts`.

What it changes is ui's (`look.ts`), kept on the device and never in the records.

## Contributes
Nothing.

## Needs
Nothing.

## Removing it
The page goes. A look already chosen on a device stays as it is there.
