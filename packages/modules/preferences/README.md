# Preferences

How Keystone works on this device (docs/adr/0085). A page of Settings, under You (docs/adr/0081).

## Owns
- `src/index.tsx`: the screen, a row each: **Open Keystone on** (the screens in the rail open to whoever is signed in), **Side menu**, **Rows
  in a list** and **Messages stay for**.
- Tested in `test/screen.test.tsx`, and in the browser in `e2e/modules/preferences.e2e.ts`.

What it changes is ui's (`look.ts`: rows and messages) and kit's (`useStartScreen`, `useRailPrefs`), kept on the device and
never in the records.

## Contributes
Nothing.

## Needs
Nothing.

## Removing it
The page goes. What was chosen on a device stays as it is there; the rail still narrows by its own button.
