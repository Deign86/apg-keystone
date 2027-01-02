# Connectors

One package per connected system, each in `packages/connectors/<id>` and named `@keystone/connector-<id>`. The list
of installed connectors is `apps/keystone/src/connectors.ts`, the only place connectors are named together.

| Package | System (repo) | Its shortcut on Home | README |
|---|---|---|---|
| `attendance/` | RFID attendance tracker (`alpha-premier-attendance`) | Starts the app, or installs it, and offers its updates | [attendance/README.md](attendance/README.md) |
| `id-maker-app/` | Alpha Premier ID Maker (`apg-id-creator`) | Starts the app, or installs it, and offers its updates | [id-maker-app/README.md](id-maker-app/README.md) |
| `branding-studio/` | Alpha Branding Studio (`Alpha_Branding`) | Starts the studio, or installs it, and offers its updates | [branding-studio/README.md](branding-studio/README.md) |
| `website/` | alphapremiergroup.com (`apg-website`) | Opens the admin portal in the browser | [website/README.md](website/README.md) |
| `intern-systems/` | APG Intern Systems, the interns' systems as one desktop app (`apg-onboarding-system`) | Opens the app; installs it from its latest release; offers its newer version | [intern-systems/README.md](intern-systems/README.md) |
| `list-it/` | APG List-It, the listings app (`imainzed5/apg-list-it`) | Starts the app. Fetches it on a Mac when it is missing, and opens its download page on Windows, where it updates itself (docs/adr/0077) | [list-it/README.md](list-it/README.md) |
| `apg-map/` | The APG map, in List-It's website (`Deign86/apg-list-it-app`) | Opens the map in the browser, which asks for a Keystone account (docs/adr/0114) | [apg-map/README.md](apg-map/README.md) |
| `post-it/` | APG Post-It, which posts the listings to Facebook (`azure-cj/apr-post-it`) | Starts the app, and opens its download page where it is missing (docs/adr/0091) | [post-it/README.md](post-it/README.md) |

## Rules

- **A connector is a shortcut** (docs/adr/0007). It implements `Connector` from `@keystone/core`
  (`packages/core/src/kernel/connectors.ts`): `id`, `name`, `logo`, `open(env)`, and optionally `tag`. Home shows it as
  its logo with its name under it; clicking it calls `open`.
- **The logo is the app's own,** kept in the package as `src/logo.png` (about 288 px, transparent edges trimmed) and
  imported: `import logo from './logo.png'`.
- **Reach the outside world only through `env.system`:** find an installed app, start it, open a URL. Never import
  `@tauri-apps/*`. A desktop app's connector spreads `desktopAppShortcut(app)` from core, where `app` is a
  `DesktopApp`: its name, how to find it, its repository and which release file is the installer on each computer.
  Its download page is its repository's latest release.
- **Installing and updating** (docs/adr/0029, 0035): `desktopAppShortcut` gives both `open` and `update`. Not
  installed, `open` fetches the installer and opens it. Installed and older than the latest release, "Update to …"
  shows under its shortcut, whether or not the app also updates itself: an app's own updater runs only while it is
  open. `update` answers null when there is nothing newer and rejects when it cannot tell (offline); Home keeps what it
  last knew and asks again within the hour. Test all three in the package, with the real file names of a release,
  and put the repository and installers in `apps/keystone/src-tauri/src/connected-apps.json`: `npm run check` holds
  that file to what the connector asks for (and to offering updates), and `cargo test` runs it through the native
  side's `allowed_repo` and `allowed_installer`, which refuse anything else at run time.
- **Dependencies:** `@keystone/core` (for `Connector`). Never another connector or a module.
- **Don't guard against failure yourself:** throwing, hanging or being unavailable are all fine. The shortcut gives
  `open` 15 seconds, or 20 minutes once it calls `env.slow('Downloading …')` (core's `DEADLINES`, the one definition the native side reads too), and shows any error as a message. Return a sentence from `open` when it did something other than
  open the app (the download page, say).
- **Keep it to opening the app.** A change to the other system belongs in its own repo and is the owner's decision.
- **Test against a fake computer,** in the package's `test/`: which app it looks for, that it starts it, what happens
  when it is missing. Never start a real app from a test.
- **Removing a connector:** delete its line in `apps/keystone/src/connectors.ts`, its entry in
  `apps/keystone/package.json` and its `e2e/connectors/<id>.e2e.ts`. `apps/keystone/src/test/removal.test.tsx` covers
  every connector listed there.

## Template

The package layout, `package.json`, `tsconfig.json` and `vitest.config.ts` are as in `packages/modules/README.md`,
with the name `@keystone/connector-<id>` and the entry `src/index.ts`. Its end-to-end tests go in
`e2e/connectors/<id>.e2e.ts` at the repo root (`npm run check:e2e` fails without them).

```ts
// packages/connectors/payroll-sheet/src/index.ts
import type { Connector } from '@keystone/core';
import logo from './logo.png';

export const payrollSheetConnector: Connector = {
  id: 'payroll-sheet',
  name: 'Payroll Sheet',
  logo,
  open: ({ system }) => system.openUrl('https://docs.google.com/spreadsheets/d/…'),
};
```

Then import `payrollSheetConnector` in `apps/keystone/src/connectors.ts`, add `"@keystone/connector-payroll-sheet": "*"`
to `apps/keystone/package.json`, run `npm install`, and write the package's `README.md` and its tests with a fake
computer (see `packages/connectors/attendance/test/attendance.test.ts`).
