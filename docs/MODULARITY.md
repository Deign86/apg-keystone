# Modularity in Keystone

**The promise:** any screen and any connected system can be taken out of Keystone, or installed on its own, and
everything else keeps working. Each one is its own package, with its rules, its screen and its tests inside it. This document explains the design that makes that true and the contracts a new part
has to follow. `AGENTS.md` has the short rules; this is the reasoning behind them.

**The reference this is measured against:** `docs/references/on-modular-architectures.md`. It starts from Param
Rengaiah's *On Modular Architectures* (2014) and updates it with what the field has learned since:
- the modular monolith (Fowler, Grzybek, Shopify's Packwerk, Spring Modulith);
- architecture checked by tests (*Building Evolutionary Architectures*);
- plugin platforms that compose parts by what they declare (VS Code);
- the theory underneath (Parnas's information hiding, Ousterhout's deep modules, Martin's component principles);
- people (Team Topologies, Conway's law), and documentation for agents (`AGENTS.md`, ADRs).

It distils ten principles (P1–P10), a module definition for 2026, and Keystone's deliberate trade-offs (T1–T3).
Significant decisions are recorded in `docs/adr/`.

## Kernel and parts

Keystone is a small, fixed **kernel** with **parts** plugged into it.

| | Kernel | Parts |
|---|---|---|
| What | The data schema, money and dates, the activity log, numbering, the shared directory, contracts, the registries, the shell, the design system | Modules (a screen and the rules for its area), connectors (other systems) |
| Packages | `@keystone/core`, `@keystone/ui`, `@keystone/kit`; plus the app's platform layer and `src-tauri` | `@keystone/module-<id>` in `packages/modules/`, `@keystone/connector-<id>` in `packages/connectors/` |
| Can be removed? | No: everything depends on it | Yes, one at a time or all together |
| Depends on | `kit` on `core` and `ui`; `core` and `ui` on nothing | `core`, `ui` and `kit`, declared in its `package.json`. Nothing else from Keystone |

The composition root, `apps/keystone`, is the only package that depends on parts. In it, `src/modules.ts` and
`src/connectors.ts` are the only files that import them.

The kernel stays small on purpose. It holds only what is either needed by everything (the schema, the log) or what
connects parts without them knowing each other (the registries).

## Why parts don't import each other

If Overview imported the vouchers module to count vouchers, removing vouchers would break Overview. So Overview
imports nothing. Instead, each module declares what it **contributes**, and Overview collects whatever is
registered:

```
module-vouchers   ──contributes──▶  finding · waiting · openWaiting · create · stat · logTags
module-billing    ──contributes──▶  figure · finding · waiting · openWaiting · create · stat · logTags · onOpen
module-directory  ──contributes──▶  stat · logTags
module-timekeeping ─contributes──▶  figure · finding · stat · logTags
module-payroll    ──contributes──▶  figure · finding · stat · logTags
module-banks      ──contributes──▶  logTags
module-overview   ──contributes──▶  stat (counting the others' waiting items)
                                         │
                              @keystone/kit registry (buildRegistry)
                                         │
        ┌────────────────┬───────────────┴───────────┬──────────────────┐
     Overview          Home                      Activity          Rail (⌘0–⌘9)
  waiting, figures,  waiting, tiles           log filters        one entry each
  finding, "New …"
```

Take a module out and its arrow disappears. Overview shows one fewer figure, Home one fewer tile; neither screen
changes.

## The contracts

### `ModuleDef` (`packages/kit/src/registry.ts`)

| Field | Required | What it is for |
|---|---|---|
| `id`, `title`, `blurb`, `order`, `Screen` | yes | Identity, rail position (`order`) and the screen itself. The id is written once in the module (`ID` in its `rules.ts`) and used for its `ext` key, draft key and own `go` calls |
| `section`, `icon`, `short` | | Where it sits in the rail and how it looks there (docs/adr/0075): under Finance or People (`RAIL_SECTIONS` in kit), pinned under the list (`foot`), in the menu under the name of whoever uses Keystone (`account`), or, with none, at the top; its Lucide icon; and a shorter title where its own does not fit. ⌘/Ctrl+0–9 follow the rail's order |
| `settings`, `collectsSettings` | | That it is a page of Settings, and in which group (`you`, `company`, `admin`); or that it is the one screen showing those pages, read with `settingsOf` (docs/adr/0081) |
| `onHome`, `stat` | | A tile on Home with one live figure. `stat` is given the installed modules too, so a collector such as Overview can count what they contribute (docs/adr/0021). |
| `figure` | | A figure on Overview. The one marked `lead: true` has the panel beside Waiting on you, with a bar split as its `parts` are; the others share one quiet row under them. Leave it out where the module's `waiting` items already say it (docs/adr/0080). |
| `finding` | | A candidate for the one sentence under Home and Overview. Highest `priority` wins: a requester's answer 40, requests for funds the owner must decide 35 (ASAP) or 25, billing 30 (15 for a monthly statement ready to send), vouchers 20. |
| `waiting`, `openWaiting` | | Records waiting on someone, listed on Overview, the most urgent on Home too (`waitingOf` in kit), and how to open one |
| `create` | | A "New …" button on Overview |
| `selects` | | The directory records a person picks from on its screen, by type, as a sentence names the screen (`{ Vendor: 'Requests for Funds' }`). The Directory says so when a record of that type is added |
| `refersTo` | | The codes of the directory records its saved records name, and the tag to mark them with. The Directory asks each module once for a state and keeps a record any installed module names |
| `logTags` | | The activity-log tags it writes, with their filter label |
| `onOpen` | | Housekeeping when Keystone opens (marking overdue or expired records) |
| `provides` | | Services it offers other parts, by published name (see below) |
| `documents` | | One list in its data kept in the cloud as a document per record, in a collection of its own that `firestore.rules` names, with the fields the rules check beside each body (docs/adr/0011). The registry refuses a collection that is taken. |
| `grant` | | A screen of their own for the members the CEO gives it to in User Accounts: the yes-or-no field kept on the member and its words. Signed in, nobody else sees the screen or anything it contributes; its records' privacy is `firestore.rules`'. The registry refuses a field that is taken (docs/adr/0059). |
| `memberGrant` | | Something the CEO gives a member in User Accounts so they may do more on this screen, which still opens for everyone it opened for (answering excuse letters). Checked as `grant` is; the module's rules ask for it by its field in `ctx.who.grants` (docs/adr/0084). |
| `reads` | | The cloud's lists the screen works from, among those a role may be refused (`ROLE_LISTS` in core). Ticking the screen for a role opens them to it (docs/adr/0095). |
| `opensTo` | | Whom it opens for where no role decides: `everyone`, `full` (whoever opens every screen) or `admins` (the CEO and IT). The Roles screen offers no tick for it (docs/adr/0095). |

**Roles (docs/adr/0072).** A module never says who opens it. The composition root lists the roles the CEO may give
besides staff, each with the ids of the screens it opens (`apps/keystone/src/roles.ts`), and `buildRegistry` keeps
them as `Registry.roles`. Signed in with one, a member sees only those screens and what they contribute. A screen
their role hides still provides its services to the screens it opens. A role may also name the connected systems on its Home
(`systems`) and the cloud lists it is never sent (`withholds`, docs/adr/0092). A screen with a `grant` follows the grant alone.
Those are where each role starts: the CEO and IT tick what it opens on the Roles screen, and make the company's own (docs/adr/0095). The app
puts the roles in force in `Registry.roles` once the member is read, and the `platform.roles` service lists and saves them.

A module reaches the rest of the app only through `useModuleApp()`: `go`, `has`, `setDraft`, `service`, `state`, `ctx`.
Everything else it needs comes from `@keystone/core`, `@keystone/ui` and `@keystone/kit`.

### Services (`packages/core/src/kernel/services.ts`)

Contributions flow one way, from a part to the kernel's collecting screens. Sometimes a part needs another part's
*behaviour*: say a part has to settle a billing statement. Importing the billing package would weld the two together,
so instead:

```
core: SERVICES.statementPayments = 'billing.statement-payments', interface StatementPayments
        ▲                                                      ▲
        │ implements                                           │ asks for, by name
module-billing: provides: { [SERVICES.statementPayments]: … }  any part: app.service(SERVICES.statementPayments)
```

Billing provides this one today; no part that ships asks for it (the Website screen that did was removed in
docs/adr/0007). The same pattern links timekeeping and payroll:

```
core: SERVICES.employeeAttendance = 'timekeeping.employee-attendance', interface EmployeeAttendance
module-timekeeping: provides it            module-payroll: app.service(SERVICES.employeeAttendance), or pays in full
```

And Bank Accounts, billing and vouchers (docs/adr/0010):

```
core: SERVICES.bankAccounts = 'banks.bank-accounts', interface BankAccounts
module-banks: provides it                  module-billing: app.service(SERVICES.bankAccounts) for "Pay into", or none
                                           module-vouchers: the same for "Bank" (drawn on), or none
```

And Excuse Letters and User Accounts (docs/adr/0108):

```
core: SERVICES.departments = 'excuses.departments', interface Departments
module-excuses: provides it                module-accounts: app.service(SERVICES.departments) for "Departments…", or offers none
```

And Check Vouchers and Requests for Funds (docs/adr/0011):

```
core: SERVICES.voucherDrafts = 'vouchers.drafts', interface VoucherDrafts
module-vouchers: provides it               module-funds: app.service(SERVICES.voucherDrafts) when the owner approves a check, or no voucher
```

And Acknowledgement Receipts and billing (docs/adr/0110):

```
core: SERVICES.issuedReceipts = 'receipts.issued', interface IssuedReceipts
module-receipts: provides it               module-billing: app.service(SERVICES.issuedReceipts) to name the receipt for a payment, or none
```

This is the OSGi service-registry pattern, and the "published interface" of Fowler and of Spring Modulith's named
interfaces. The rules:
- the contract (name and types) lives in core, owned by neither side;
- one provider per service: the registry refuses a second, with a reason;
- a module the registry left out offers nothing;
- the consumer gets `undefined` when the provider is not installed, and must still work and say what it cannot do.

### `Connector` (`packages/core/src/kernel/connectors.ts`)

A connector is a shortcut to another APG app (docs/adr/0007) that also installs it (docs/adr/0029) and shows its
newer version on Home (docs/adr/0035).

| Field | Required | What it is for |
|---|---|---|
| `id`, `name` | yes | Identity; the name is shown under the logo and read out as "Open <name>" |
| `logo` | yes | The app's own logo, imported from the package (`import logo from './logo.png'`) |
| `open(env)` | yes | Opens the app. `env.system` finds and starts installed apps and opens URLs. It may return a sentence to show |
| `tag` | | Short label for directory records linked to this system |
| `update(env)` | | The installed app's newer version, or null; rejects when it cannot tell. Home asks when it shows and every hour (docs/adr/0035) |
| `memberGrant` | | Something of this system's that the CEO gives a staff member's account: the yes-or-no field kept on the member, and the words User Accounts shows for it (docs/adr/0030, 0033) |

Desktop apps spread `desktopAppShortcut({ name, locator, repo, installers })` from core: its `open` starts the
installed app, or fetches its installer, or opens its download page, and in the web app opens the download page and
says the app runs on a computer; its `update` compares the installed version with the latest release.

`buildRegistry` validates every connector; a broken one (no name, no logo) is refused, not loaded. The kit's
`ConnectorShortcut` runs `open` under a 15-second deadline and shows any failure as a message, so a connector that
hangs, throws or isn't installed affects nothing else.

### Rules (`packages/modules/<id>/src/rules.ts`)

The rules for an area live with its screen, in the module's package, as pure functions:
`(state, …, ctx) → { state, record, message }`, or a thrown `KeystoneError`. The module also computes its
contributions there (`voucherFigure`, `billingFinding`, …) and tests them in its own `test/`. Removing the module
removes its rules with it; nothing else could have been using them.

**Why the directory is in the kernel:** it is master data every area refers to by code (payees, clients, card
holders). So its records and rules are shared kernel (`core/kernel/directory.ts`);
only its screen is a module.

**Integrity follows the installed parts (docs/adr/0032).** `usedByCode` asks each installed module which directory records its records
name (`ModuleDef.refersTo`); core lists nobody's. A vendor that a voucher, a request for funds, a
pay setup or a recorded day points to is protected from deletion while the module that keeps those records is
installed. A screen shown as "Coming soon" is still installed. A build with a module taken out no longer protects the
records only that module's data names.

## The saved state

`state.json` is one document in the web prototype's schema (`dir`, `cv`, `bs`, `ids`, `log`), so backups move between
every version. The rules for it:

- **Additions:** fields added later are optional.
- **New modules:** a new module stores its data (any JSON value) under `state.ext[<module id>]`. `parseState` keeps any `ext` keys a build
  doesn't recognise, so removing a module never deletes its data. Putting the module back finds the data where it was.
- **Log entries:** an entry written by a module this build doesn't have is still shown, under "Other".

## How it is enforced

| Check | Command | Fails when |
|---|---|---|
| Boundaries | `npm run check:boundaries` (`scripts/check-boundaries.mjs`) | A package's manifest lists a Keystone package its layer may not use; an import isn't declared in the manifest; an import reaches into another package's files; a relative import leaves its package; an app file other than `modules.ts`/`connectors.ts` imports a part; a package is misnamed |
| Removal | `npm test` → `apps/keystone/src/test/removal.test.tsx` | Removing any one module or connector, or installing any one alone, makes a screen throw, log an error, or lose its title; a crashing screen takes down the rail |
| Contract | `apps/keystone/src/test/contract.test.ts` | A module's contributions are malformed or mutate the state; it names a part or service that doesn't exist; two modules claim a log tag; a published service has no provider; the most urgent finding stops winning |
| End to end | `npm run check:e2e` (`scripts/check-e2e.mjs`), then `npm run test:e2e` | An installed module or connector has no `e2e/modules/<id>.e2e.ts` or `e2e/connectors/<id>.e2e.ts`, or one is left for a part that is gone; a screen or flow stops working in Chromium |
| Services | `apps/keystone/src/test/services.test.tsx` | Billing, timekeeping or banks stops providing its service under the published name, or leaving one of them out refuses a part |
| Isolation | `packages/kit/test/` | A hanging connector freezes its shortcut; a failure goes unreported; a broken plugin stops the app loading; a second provider of a service is accepted |

All of these run in CI on every push, and each was verified by breaking what it guards:
- **Boundaries:** twelve planted violations (a connector importing a module, declared and undeclared; a module's
  manifest listing another module; a relative import into another package; a deep import into the kit; the kit
  depending on a module; core importing ui; ui depending on core; an undeclared library; `main.tsx` importing a
  module; a misnamed package; a dynamic import of a connector). It reported each one.
- **Tests:** planted defects (service lookup ignoring the name, two providers accepted, `requires` ignored, a damaged
  file overwritten, no deadline on opening a connector, refusing a part without billing, billing not providing its
  service, a module mutating state, a duplicate log tag). Each made at least one test fail.

## When modularity costs something

- **A screen with nothing to show:** a module that is installed while its source is missing shows that honestly.
- **Shared code:** anything two modules need moves into the kernel (`@keystone/kit`, `@keystone/ui`, or core for
  rules). The kernel grows a little; the parts stay independent.
- **Contracts in core:** a new service adds a name and types to core, which every part then sees. It is the price of
  neither side importing the other.
- **The trade-off on the Overview finding:** each module sets its own priority. The order (overdue money, then
  approvals, then printing) lives in each module's rules, not in one place. The contract test pins the result.
