# This Device

Keystone on the computer or phone it is used on. A page of Settings, under You (docs/adr/0081).

## Owns
- `src/index.tsx`: the screen, in three rows:
  - **Install:** the browser's own dialog (**Install Keystone**), or where an iPhone or iPad keeps it (docs/adr/0047);
  - **Version:** the version running;
  - **Updates:** a newer version when one is out, with **Update and restart** (docs/adr/0006).
- Tested against a stand-in for the platform in `test/screen.test.tsx`.

What it shows is kit's, which holds the platform: `useInstall`, `useAppVersion`, and `useAppUpdate` and `UpdateOffer`, the
same news as the rail's notice, from one check.

## Contributes
Nothing.

## Needs
Nothing. Where the platform has no installer or updater (the browser preview), it says so.

## Removing it
Keystone is no longer installed from inside it (the browser's own menu still does), and its version shows nowhere. The
rail still offers a newer version.
