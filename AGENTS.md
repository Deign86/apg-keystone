# AGENTS.md: working on Keystone

For AI coding agents and human co-developers. Read this first, then the README.md in the package you are about to
change. Keystone is **modular-first**: every screen and every connected system is a part you can delete without
breaking anything else. Keep it that way. The rules below are enforced by CI.

**What we are building toward.** Read `docs/references/on-modular-architectures.md`. It starts from Param Rengaiah's
*On Modular Architectures* and updates it with current practice (modular monoliths, fitness functions, contribution
points, deep modules, team cognitive load). It ends in ten principles. A Keystone part:
- **Owns one business function or one external system.** Decompose by what changes together (Parnas).
- **Is removable and testable alone, and known only by what it declares.** Its contract is `ModuleDef` or `Connector`.
- **Uses only the context it is given** (`ModuleApp` or `ConnectorEnv`), and contains its own failures.
- **Is deep:** a small interface hiding a decision likely to change. The same decision spread across several parts is
  *information leakage*. Fix it.
- **Says what it is in its own README.**

Modularity comes from design, not from tools. The checks only stop it from slipping.

## What Keystone is

Alpha Premier Group's admin app: check vouchers, requests for funds, billing statements, a shared directory, an
activity log, excuse letters (docs/adr/0084), employee timekeeping and payroll, and the "for lease" and "for sale" tarps its callers turn into listings (docs/adr/0096). HR's interns and their daily progress report are hidden, since APG Intern Systems does that work (docs/adr/0082). It connects to the other APG systems: the attendance tracker (`Deign86/alpha-premier-attendance`),
the Alpha Premier ID Maker (`Deign86/apg-id-creator`), which makes the employee IDs (docs/adr/0079), Alpha Branding
Studio (`Deign86/Alpha_Branding`), the website (`Deign86/apg-website`), the interns' systems, APG Intern Systems
(`Deign86/apg-onboarding-system`, docs/adr/0070; their pages open inside a Keystone built with them, docs/adr/0088), the listings app, APG List-It (`imainzed5/apg-list-it`, docs/adr/0077), and APG Post-It (`azure-cj/apr-post-it`, docs/adr/0091), which posts the listings to Facebook. It is one Tauri 2 + React 18
+ TypeScript codebase for macOS and Windows, which is also a web app for phones, tablets and browsers, served from
Vercel (docs/adr/0047, docs/WEB.md).

## The map: a fixed kernel and removable packages

Every part is its own npm workspace package with its own `package.json`, `README.md`, `src/` and, where it has rules,
`test/`. A package can use only what its manifest declares, and CI checks what each layer may declare.

```
KERNEL (always present; anything may depend on it)
  packages/core     @keystone/core   money, dates, formats, the saved state, the log, numbering, the shared directory,
                                     the connector contract, insight types, published service contracts. No UI.
  packages/ui       @keystone/ui     the APG design system (tokens → Tailwind theme, Base UI controls). Knows no Keystone rule.
  packages/kit      @keystone/kit    the app runtime: shell, store, module and connector registries, service lookup,
                                     connector shortcuts, building blocks for screens, document kit, the Platform interface.

PARTS (removable; nothing may depend on them)
  packages/modules/<id>      @keystone/module-<id>      one screen, its rules, its tests, what it contributes and provides.
  packages/connectors/<id>   @keystone/connector-<id>   one connected system, its client, its tests.

COMPOSITION (the only place that knows the full list)
  apps/keystone     @keystone/app    src/modules.ts lists the modules, src/connectors.ts the connectors, src/roles.ts
                                     the roles, the screens and systems each opens (docs/adr/0072, 0092), src/main.tsx starts the
                                     app; src/platform/ implements Platform for Tauri and the browser;
                                     src-tauri/ is the native side (files, finding and starting other apps, printing
                                     a page to a PDF).

SERVER (Firebase functions; imports no Keystone package, and none imports it)
  apps/server       @keystone/server what needs a secret the app must not hold: asking Claude for a draft, with the key the CEO or IT
                                     pastes in Settings (docs/adr/0101). Deployed by hand (docs/FIREBASE.md, step 7).
```

## The rules (CI fails if you break one)

1. **A part never depends on another part.**
   - A module package may depend on `@keystone/core`, `@keystone/ui` and `@keystone/kit` only. Not on another
     module, not on a connector.
   - A connector package: the same three only. Not on another connector, not on a module.
   - Every import must be declared in the importing package's `package.json`, another package is imported by its
     name (never `@keystone/x/src/...`), and no relative import leaves the package folder.
   - Checked by `npm run check:boundaries`.
2. **The kernel never depends on a part.** `core` and `ui` depend on no Keystone package; `kit` only on `core` and `ui`.
   Only `apps/keystone/src/modules.ts` and `src/connectors.ts` import module and connector packages.
3. **Parts talk through contributions, not references.**
   - A module that wants to appear on Overview, Home or in the Activity filters declares it on its `ModuleDef` (`figure`,
     `finding`, `waiting`, `openWaiting`, `create`, `stat`, `selects`, `refersTo`, `logTags`, `onOpen`). Where it sits
     in the rail is declared there too (`section`, `order`, `icon`, `short`; docs/adr/0075), and so is being a page of
     Settings (`settings`; docs/adr/0081).
   - A screen that collects these (Overview, Home, Activity, Settings) reads them from the registry. It never names another
     module.
4. **When a part needs another part's behaviour, it asks for a service.**
   - The contract (types and the published name) lives in `packages/core/src/kernel/services.ts`: the name under
     `SERVICES`, and the name → contract pair in `ServiceContracts`.
   - The provider offers it on its `ModuleDef`: `provides: { [SERVICES.statementPayments]: statementPayments }`.
   - The consumer asks by name: `const desk = useModuleApp().service(SERVICES.statementPayments)`, typed from
     `ServiceContracts`, and **works without it** (`desk` is `undefined` when the provider is not installed). One
     provider per service; the registry refuses a second.
5. **Jumping to another screen is always guarded.** Use `useModuleApp()`: `app.has('directory') && app.go('directory')`.
   Never assume a module is installed.
6. **No part has a hard dependency on another.** Ask for a service and degrade: say what cannot be done without the
   provider, and do the rest.
7. **Rules live in the part that owns them, in plain functions, never in a screen.**
   - A module's rules are in its `src/rules.ts`; rules every part shares (money, numbering, the directory) are in core.
   - A screen calls `run((state, ctx) => someRule(state, …, ctx))`.
   - A rule returns `{ state, record, message }` or throws `KeystoneError` with the sentence to show.
   - Rules are pure: no I/O and no `Date.now()` (use `ctx.now()`).
8. **A connector is a shortcut that opens its app** (docs/adr/0007), **and installs it when it is missing**
   (docs/adr/0029). It reaches the world only through `env.system`: find an installed app, start it, open a URL, read
   an app's latest release, fetch and open its installer. Never import `@tauri-apps/*` outside
   `apps/keystone/src/platform/`. Opening is time-limited and caught; a failure is a message on screen and nothing
   else. Every desktop app's connector is `desktopAppShortcut`, so its newer version shows on Home whether or not it
   also updates itself (docs/adr/0035); a failed check rejects and changes nothing on screen. The exceptions are
   List-It on Windows (docs/adr/0077) and Post-It (docs/adr/0091), which Keystone starts but neither installs nor updates. The native side, not
   the page, decides which repositories and files are allowed.
9. **The saved state keeps the prototype's schema.**
   - `state.json` keeps the keys `dir`, `cv`, `bs`, `ids`, `log`.
   - Add only optional fields.
   - A new module keeps its own data under `state.ext[<module id>]`. Never rename or remove a key. The kernel keeps
     every form's saved drafts under `state.ext._drafts` and `_mydrafts` (docs/adr/0041); a form saves one with kit's
     `useSavedDrafts`, never a list of its own.
   - In the cloud (docs/adr/0009) the same state is one Firestore document per record (`toDocuments` in core). The
     collections, checked fields, statuses and limits are declared once in core (`CLOUD_LAYOUT`,
     `kernel/cloud-layout.json`); `npm run check:cloud` fails when `firestore.rules` differs. Change both together. Never
     import `firebase/*` outside `apps/keystone/src/platform/`; parts see only the `Platform`.
10. **Shared UI goes in the kernel.** If two parts need the same component, move it to `@keystone/kit`
    (Keystone-specific) or `@keystone/ui` (generic), never import it across parts.

## Removing a part

| To remove | Do this | What disappears | Nothing else changes because |
|---|---|---|---|
| A module | Delete its line in `apps/keystone/src/modules.ts`, its entry in `apps/keystone/package.json` and its `e2e/modules/<id>.e2e.ts` (then, if you like, its folder) and run `npm install` | Its rail entry, Home tile, Overview figure, finding, waiting items, "New …" button, log filter, the services it provides | Overview, Home and Activity read contributions from the registry; links are guarded by `app.has`; consumers of its services work without them |
| A connector | Delete its line in `apps/keystone/src/connectors.ts`, its entry in `apps/keystone/package.json` and its `e2e/connectors/<id>.e2e.ts`, then `npm install` | Its shortcut on Home | The runtime only knows connectors through the registry |

`apps/keystone/src/test/removal.test.tsx` proves this. It removes each module and each connector in turn, installs
each one alone, and renders every screen that is left. **A module or connector you add joins that test
automatically.**

The end-to-end suite is different: it tests the app as shipped, so a test that follows one part's work onto another
screen (a saved voucher on Home, Overview or the Activity Log) names both. After removing a part, `npm run test:e2e`
names the tests that still expect it.

**To hide a screen and keep its records,** add its id to `HIDDEN` in `apps/keystone/src/modules.ts` (docs/adr/0082):
nobody opens it, in any build, while what it kept is still read, saved and backed up and its services still answer.

## Adding a part

- **A screen:** copy `packages/modules/README.md` › Template into `packages/modules/<id>/` (it includes the
  `package.json`, `tsconfig.json` and `vitest.config.ts`), then add one import and one list entry to
  `apps/keystone/src/modules.ts`, add `"@keystone/module-<id>": "*"` to `apps/keystone/package.json`, and run
  `npm install`. A new screen opens only in beta builds and says "Coming soon" in a release until its id is added to
  `RELEASED` in the same file (docs/adr/0017). Signed in, it opens for the CEO, staff and any role that opens every
  screen; the CEO or IT ticks it for another role on Settings › Roles (docs/adr/0095), and `apps/keystone/src/roles.ts` says where each starts. If its records
  are a list a role may be refused (`byRole` in `cloud-layout.json`), name it in the module's `reads`.
- **A connected system:** the same with `packages/connectors/README.md` › Template, `apps/keystone/src/connectors.ts`
  and `@keystone/connector-<id>`.
- **Its end-to-end tests:** add `e2e/modules/<id>.e2e.ts` (or `e2e/connectors/<id>.e2e.ts`) that walks what a person
  does on it and checks the outcome on screen. `npm run check` fails until it exists.
- **Something another part needs from yours:** publish a service. Add its name to `SERVICES`, its types and its
  `ServiceContracts` line to `packages/core/src/kernel/services.ts`, provide it from your `ModuleDef`, and test both
  sides.
- Write the package's `README.md` with the same headings as the existing ones: Owns, Contributes, Needs,
  Removing it.
- For a significant change, add an Architecture Decision Record in `docs/adr/`. That means a change to the kernel, a
  new or removed part, a new service, a new saved-state format, or a new way of talking to another system.

## Tests

Each package tests itself in its own `test/` folder; `npm test` runs every package (`vitest.workspace.ts`). The
regression suites that guard the architecture live in the composition root:

| Suite | Where | Guards |
|---|---|---|
| Rules | `packages/modules/<id>/test/`, `packages/core/test/` | Numbering, tax math, amount in words, statuses, findings, the prototype's results kept exactly |
| Connectors | `packages/connectors/<id>/test/` | Each shortcut against a fake computer (never a real one): which app it looks for, that it starts it, the download page when it is missing, the website's admin portal |
| Kit | `packages/kit/test/` | Registry refusals, one provider per service, what a screen is given, store saves and damaged files and what the rail says of them, a connector shortcut that says what happened or gives up on a hang |
| Desktop platform | `apps/keystone/src/test/desktop.test.ts` | The desktop platform against a stand-in for the native side: no saved state yet opens empty, one that cannot be read stops with a sentence |
| Removal | `apps/keystone/src/test/removal.test.tsx` | Every screen renders with any one part removed, with any one part alone, and with nothing but the kernel; a crashing screen stays contained |
| Contract | `apps/keystone/src/test/contract.test.ts` | Every installed module's contributions are well formed, never mutate the state, name only real parts and services; log tags are unique; the most urgent finding wins |
| Payroll | `apps/keystone/src/test/payroll.test.tsx` | One cut-off with every kind of day, from saved days through Timekeeping, its service and Payroll's engine to the screen, sheet and payslip, to the centavo; and without Timekeeping |
| Roles | `apps/keystone/src/test/roles.test.tsx` | The roles as shipped: each opens its own screens and no other, every one of them renders signed in as that role, a hidden screen still provides its services, and the cloud platform gives no role Keystone does not name and never makes a CEO |
| Services | `apps/keystone/src/test/services.test.tsx` | Billing provides the statement-payments and client-billing services, timekeeping the employee-attendance service, banks the bank-accounts service, receipts the issued-receipts service, vouchers the voucher-drafts service, excuses the departments service and interns the intern-roster service as shipped, and each one's absence refuses nothing |
| End to end | `e2e/` (`npm run test:e2e`), in Chromium against the dev server | `screens.e2e.ts`: every screen the rail lists opens without the error panel, the shortcuts, saved work surviving a reload. `modules/<id>.e2e.ts` and `connectors/<id>.e2e.ts`, one per installed part (`npm run check:e2e`): what a person does on that screen or shortcut and what it shows after, including what it contributes to Home, Overview and the Activity Log |
| Released | `apps/keystone/src/test/released.test.tsx`, and `e2e/stable/` (`npm run test:e2e:stable`, part of `npm run test:e2e`) in Chromium against a stable dev server | A release opens only the screens in `RELEASED` and the connected systems; the others are marked in the rail and on Home and show behind "Coming soon", and keep the same record layout and services as a beta |
| Mobile end to end | `e2e/mobile/` (`npm run test:e2e:mobile`, part of `npm run test:e2e`) in Chromium as an iPhone and an Android tablet, worked by touch | Every screen and tab at every phone and tablet size, upright and on its side: nothing scrolls sideways and every control takes a finger (44 px); the shell, the forms, drafts, papers, Print, Export PDF, signatures, pickers, dialogs and files by touch |
| Server | `apps/server/test/` | The functions against a stand-in for Claude: who may ask, what Claude is told, a key tried before it is kept and never told back, and a sentence for each refusal |
| Cloud end to end | `e2e/cloud/` (`npm run test:e2e:cloud`, part of `npm run test:e2e`), the cloud build against the Firebase Auth, Firestore and Functions emulators | Signing in and its refusals, the CEO's first sign-in starting the records empty with nothing copied in from the computer, each change written to Firestore under `firestore.rules`, even one made just before a reload, and another computer opening the same records; two members with Keystone open at once, each seeing the other's saves appear and told who saved them, a form told its record changed under it, and live updates coming back after the network or a refusal (a second browser, `e2e/cloud/another-computer.ts`); requests for funds that every member reads, only the CEO decides or deletes, and only their requester changes; accounts that only the CEO makes and removes; changing your password, and resetting a forgotten one by its emailed link; never a real project or account |
| Shipped end to end | `e2e/shipped/` (`npm run test:e2e:shipped`), the website built as it ships and served as Cloudflare serves it, with the interns' apps at the version `apps/keystone/intern-apps.json` names, against the emulators | Their real pages inside Keystone: opened from the menu and back on one sign-in, loaded again at their own addresses, and closed to the roles that may not open them; moving between the three without opening the page again, each kept as it was left, unsaved work asked about first, and Daily Progress saving behind another. It needs the network: it fetches their repository |

A new rule gets a test in its package. A new screen, button or flow gets an end-to-end test in its part's
`e2e/` file. A bug fix gets the test that would have caught it.

End-to-end tests use exact locators (roles and names from the screen, never CSS) and start from the tests' sample
records (`e2e/support/sample-records.ts` puts them in the browser; Keystone itself starts with none) at 10:00 on Nov
2, 2026 in Manila (`e2e/support/fixed-clock.js`), so dates and overdue statuses never drift. Each test
gets a fresh browser, so nothing one saves reaches another. Each run starts its own dev server on a free port with the
`VITE_FIREBASE_*` variables blanked, so a cloud `.env.local` or a dev server already running never changes what it
tests. A failed run leaves a trace page per test in `.e2e/results/` (`.e2e/cloud/results/` for the cloud suite); CI
keeps them as the `e2e-results` artifact.

The cloud suite (`e2e.cloud.config.ts`) needs Java 21 for the Firestore emulator. `npm run test:e2e:cloud` wraps the
run in `firebase emulators:exec` (`e2e.firebase.json`), with the demo project `demo-keystone`, which exists only in
the emulators. Each test empties them and makes throwaway accounts (`e2e/cloud/emulators.ts`), so the suite runs one
test at a time. Run one file with `npx e2e run <file>` (or, for the cloud suite, the `test:e2e:cloud` command with the
file after the config).

## Verification

A change is not done because it was written. It is done when it was run and seen to work.

- **Run the change, not only its tests.** For a screen, that is its end-to-end test or the app itself. For
  `firestore.rules`, that is an emulator test of what is allowed and what is refused, and after the merge the live
  rules published and compared with `main`.
- **Three kinds of test are worth the most here.** End to end: `e2e/`, one per thing a person does. Property: a
  statement that must hold for any input, tried against many (money, numbering, amount in words). Differential: the
  prototype's results, kept exactly.
- **Cheap checks first.** `npm run check` before a push; the end-to-end suites and the installer builds run in CI.
- **Three rounds, then a person.** If a check still fails after three attempts at a fix, stop and say what is failing
  and what was tried.
- **A flaky test is a bug.** Never skip it, add a fixed wait, or run it again until it passes. Find the cause. If it
  cannot be found, delete the test and write down why.
- **A change does not edit its own judge.** `REVIEW.md` is read from `main`. A pull request that changes a check and
  the code it checks says so at the top.
- **Every commit says how it was verified**, in its last lines: `Verified: npm run check exit 0 (417 tests)` or
  `Verified: none (documents only)`. Say what was not run. Never claim a run that did not happen.
- **A miss becomes a rule.** A bug that got past review is added to `REVIEW.md` with what in a diff would have shown
  it. Rules nobody has needed are pruned.

## Before you commit

```bash
npm run check      # generated files in sync · boundaries · skills · e2e files · cloud layout against firestore.rules · spaces and corners · Oxlint · typecheck · every package's tests · Taste Skill lint
npm run test:e2e   # when you change a screen or a flow (both suites; the cloud one needs Java 21)
cargo test --manifest-path apps/keystone/src-tauri/Cargo.toml   # when you touch src-tauri
```

`npm run lint` is Oxlint with the anti-slop rules (`.oxlintrc.json`). Fix a finding; don't silence it. A type
assertion needs a `SAFETY:` comment just above it, saying what makes it hold.

UI changes also go through the design checks in `docs/DESIGN.md`:
- **Skills to load:** the vendored `ui-skills` (`baseline-ui`, `fixing-accessibility`, `fixing-motion-performance`)
  in `.claude/skills/`, and the Taste Skill (`design-taste-frontend`) in `.agents/skills/`.
- **Inspector:** run `inspect.mjs --app` on the screens you changed and look at the screenshots.
- **Look:** follow the APG house style; it lives in `shared/design/tokens.json`, dark and light (docs/adr/0085). Colours by name, never a value;
  spaces and corners from the scale (docs/adr/0093).
- **Fingers:** a screen works on a 320px phone and by touch. Use the shared controls, which are 44px under `data-touch`
  (docs/adr/0047); a new screen joins `e2e/mobile/layout.e2e.ts` by being on the rail (add its address to
  `e2e/support/mobile.ts › SCREENS`).

## Pull requests

Every change reaches `main` through a pull request, and every pull request merges itself once CI is green.
- **When you open one,** turn on auto-merge with a merge commit, so it merges as soon as the Keystone workflow
  passes: checks, end-to-end tests, and both installer builds. CI runs on pull requests, `main` and `v…` tags, not on
  a bare branch push, so the checks are still pending when the pull request opens; GitHub only accepts auto-merge
  while they are.
- **Agents watch the pull request until it merges:** they fix CI failures, merge conflicts and review comments on
  it, and never skip or weaken a check to get green.
- **After the merge** the branch is deleted (the repository deletes merged branches).

This relies on two repository settings, **Allow auto-merge** and **Automatically delete head branches**
(Settings › General › Pull Requests), and on `main` requiring the three Keystone checks to pass.

## Conventions

- **Names:**
  - Module ids are lowercase with dashes (`daily-progress`), and the id is also the route (`#daily-progress`).
  - Log tags are short capitals (`CV`, `BS`, `ID`, `DIR`).
  - Draft keys are `<module id>.draft`.
- **Copy:** sentences a person reads come from rules (findings, messages, log lines), not from screens, so wording
  stays consistent. Use plain English, peso amounts as `₱1,234.56`, and dates as `Oct 30, 2026` (`shortDate`).
- **Commit subjects** follow Conventional Commits (`feat(attendance): …`, `fix(store): …`), and they decide releases:
  merging a `feat` publishes the next minor version, a `fix` or `perf` the next patch, and `docs`, `test`, `ci`,
  `chore`, `refactor`, `style` and `build` publish nothing (README › Making a release). Pick the type for what a
  person using Keystone gets.
- **No secrets in Keystone:** it keeps no passwords or tokens of its own, and the apps it opens sign people in
  themselves. The one sign-in is to the company's records in the cloud (docs/adr/0009): the password goes to Firebase
  and is never stored, and the Firebase SDK keeps the session on that computer. A key that spends the company's money, such as
  Claude's, is kept and used by `apps/server` alone (docs/adr/0101), and is never told back to the app. The project's web config is not a
  secret, but it still comes from build variables (`apps/keystone/.env.example`), never from the code.
- **Don't edit generated files:** `packages/ui/src/theme.css`, `packages/ui/src/assets/`,
  `packages/core/sample/sample.json` and `apps/keystone/public/manifest.webmanifest` are regenerated from `shared/` by
  `npm run sync`.
- **Nothing hardcoded (docs/adr/0018):** Keystone shows only what was saved, in the cloud for a signed-in build. No
  records, company details, signatories or bank accounts in the code: a new one starts empty, a document leaves a
  field blank until Company Details fills it, and nothing a computer holds is copied into the cloud. The one exception is
  the company itself, its name, address and contacts: core's `COMPANY` (docs/adr/0023). Made-up records
  are the tests' alone (`@keystone/core/sample`, which `npm run check:boundaries` lets only a test import).
- **The other APG repos:**
  - Treat them as external systems. Keystone only opens them; it reads nothing from them (docs/adr/0007), but for the
    interns' ID cards and last days on User Accounts (docs/adr/0083), and which List-It listings have a tarp's number
    (docs/adr/0096). The other way, the servers of List-It, Post-It and the website ask Claude through `apps/server` (docs/adr/0104).
  - A change to them is the owner's decision, made in that repo.
  - List-It (`imainzed5/apg-list-it`) runs its server in Keystone's Firebase project and reads each member's `role`
    as it changes: docs/adr/0073 says what that asks of Keystone.

## Further reading

- `docs/references/on-modular-architectures.md`: the reference (Rengaiah 2014, updated with what came after), the ten
  principles, the trade-offs, and the sources.
- `docs/adr/`: why things are the way they are, one decision per file.
- `REVIEW.md`: what a review checks, by what the diff touches.
- `docs/MODULARITY.md`: the contracts in full, and why the kernel and parts are split this way.
- `docs/ARCHITECTURE.md`: how a change flows, where data lives, the connected systems.
- `docs/DESIGN.md`: the look and where it comes from.
- `README.md` in each package: what that part owns and what removing it does.
