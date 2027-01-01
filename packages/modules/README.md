# Modules

One package per screen, each in `packages/modules/<id>` and named `@keystone/module-<id>`. The list of installed
modules is `apps/keystone/src/modules.ts`, the only place modules are named together.

| Package | Rail | Owns | Contributes | Provides |
|---|---|---|---|---|
| `home/` | Top, first | The hub of APG's systems | Nothing; it collects what waits, tiles and the connected systems' shortcuts | |
| `overview/` | Top, after Home | Summary for the CEO | stat (Waiting on you: the others' waiting items); it collects waiting items, figures, the finding and what New makes | |
| `vouchers/` | Finance, first | Check vouchers, their rules and the voucher document | finding, waiting, create, stat, log tag `CV` | `vouchers.drafts` |
| `funds/` | Finance, after Check Vouchers | Requests for funds: filing, the CEO's decision, and the voucher an approval drafts | finding, waiting, create, stat, log tag `RF`, its requests as cloud documents of their own | |
| `billing/` | Finance, after Budget Proposals | Billing statements, their rules (VAT, EWT, payments) and the statement document | figure (lead), finding, waiting, create, stat, log tag `BS`, overdue on open | `billing.statement-payments` |
| `soa/` | Finance, after Billing | Statements of account for leases: rent from area and rate, VAT, EWT, deposit, escalation, postdated checks | create, stat, log tag `SOA` | |
| `directory/` | People, first | The directory screen (the records themselves are shared kernel, in core) | stat, log tag `DIR` | |
| `activity/` | Top, after Overview | The audit trail | Nothing; its filters come from every module's `logTags` | |
| `excuses/` | People, after Directory | Excuse letters for one person or a group, HR's answers, and the letter on its letterhead | finding, waiting, create, stat, log tag `EL`, a member grant (approver), its letters as cloud documents of their own | |
| `timekeeping/` | People, after Excuse Letters | Employees' time-ins and time-outs, the weekly grace, holidays | figure, finding, stat, log tag `DTR` | `timekeeping.employee-attendance` |
| `payroll/` | People, after Timekeeping | Each employee's pay setup, the cut-off, the payroll sheet and payslips | figure, finding, stat, log tag `PAY` | |
| `tarps/` | People, after Payroll | Property Leads: photographed “for lease” and “for sale” tarps: the calls made, whether List-It has the number, and the listing each became | finding, create, stat, log tag `PL`, its leads as cloud documents of their own | |
| `interns/` | Hidden (docs/adr/0082); People, after Payroll | HR's OJT interns by batch, their requirements and certificates, and the cleaning schedule | figure, finding, create, stat, log tag `INT` | |
| `settings/` | The foot | The Settings screen: its list, and the page open beside it | Nothing; it shows the pages the others declare (`settings` on `ModuleDef`) | |
| `device/` | Settings › You | Installing Keystone on this device, its version and updates | Nothing | |
| `profile/` | Settings › You, and the menu under the name | The name, password, signature and bank account of whoever is signed in | log tag `PROF` | |
| `accounts/` | Settings › Admin | Who can open the records in the cloud, the CEO making and removing staff accounts, and what an installed connected system lets the CEO give a member | log tag `ACCT` | |
| `roles/` | Settings › Admin, for the CEO and IT | What each role opens, ticked, and the company's own roles | log tag `ROLE` | |
| `claude-key/` | Settings › Admin, for the CEO and IT | The key Keystone asks Claude with, which its server keeps | log tag `AI` | |
| `data/` | Settings › Admin | Backup and restore, and the parts left out | Nothing | |
| `banks/` | Settings › Company | The company's bank accounts | log tag `BANK` | `banks.bank-accounts` |
| `company/` | Settings › Company | Changing the company's details (the details themselves are kernel, in core: `state.company`) | finding, log tag `CO` | `company.signature-sizes` |

A module says where it sits in the rail on its `ModuleDef` (docs/adr/0075): `section` (`finance`, `people`,
`foot` for pinned under the list, or `account` for the menu under the name of whoever uses Keystone; none puts it at the
top), or `settings` (`you`, `company`, `admin`) for a page of Settings (docs/adr/0081); `order` within that, `icon`
(a Lucide icon) and, where the title does not fit the rail, `short`. ⌘/Ctrl+0–9 open the first ten in the rail's order.

`interns/` and `daily-progress/` are hidden (`HIDDEN` in `apps/keystone/src/modules.ts`, docs/adr/0082): installed, so what
they kept is still read, saved and backed up, and opened by nobody. APG Intern Systems, on Home, does their work.

Employee IDs have no module: the Alpha Premier ID Maker desktop app, the `id-maker-app` connector on Home, makes them
(docs/adr/0079). The IDs the old screen saved stay in the records (`state.ids`).

No shipped part asks for `billing.statement-payments` yet: docs/adr/0007 keeps it for a part that settles statements
from outside billing (the website connector is a shortcut and has no screen). My Profile and User Accounts ask for
`platform.accounts`, which the platform of a build that signs in provides, and say there is no sign-in without it.
Roles and User Accounts ask for `platform.roles`, which it provides too, and Property Leads for `platform.listing-owners`, which asks
List-It whose listings a number is on (docs/adr/0096),
and `platform.owner-texts`, which has Claude draft the text to an owner, and `platform.sign-reader`, which has it read a sign's photo (docs/adr/0102). Claude API Key asks for `platform.claude-key` (docs/adr/0101).
Billing asks for `banks.bank-accounts` to offer
"Pay into" on a statement, and without it the payment instructions are typed as before. Requests for Funds asks for
`vouchers.drafts` to draft the check voucher when the CEO approves; without it the approval stands and no voucher is
drafted.

## Rules

- **Dependencies:** a module package depends on `@keystone/core`, `@keystone/ui` and `@keystone/kit` only, plus any
  third-party library it declares itself. Never on another module or a connector. `npm run check:boundaries` fails
  otherwise.
- **To show up elsewhere, contribute:** use the fields on `ModuleDef`. Don't edit Overview or Home.
- **To use another module's behaviour, ask for its service:** `useModuleApp().service(SERVICES.x)` (typed from
  `ServiceContracts`), and handle `undefined`. To offer one, add it to `SERVICES` and `ServiceContracts` in core and to
  your `ModuleDef.provides`.
- **To reach another screen:** `const app = useModuleApp(); app.has('x') && app.go('x')`.
- **Rules go in `src/rules.ts`,** as pure functions tested in `test/`. The screen only calls `run(...)`.
- **Forms:** keep the draft with `useDraft('<id>.draft', …)`, so another screen can prefill it through
  `app.setDraft('<id>.draft', …)`.
- **Refusals name their fields:** a rule throws `KeystoneError('Enter the client.', 'client')` with the draft keys it
  is about; the screen keeps the whole refusal (`setError(r.ok ? null : r)`) and gives each `Field` its `name`, so the
  form marks and focuses it (docs/adr/0044). Test the names with `refusalOf` from `@keystone/kit/testing`.
- **Removing a module:** delete its line in `apps/keystone/src/modules.ts` and its entry in
  `apps/keystone/package.json`. `apps/keystone/src/test/removal.test.tsx` covers every module listed there.

## Template

```
packages/modules/payroll/
  package.json        name, entry, dependencies
  tsconfig.json       extends the root config
  vitest.config.ts    only if it has tests
  README.md           Owns · Contributes · Needs · Removing it
  src/index.tsx       the screen and its ModuleDef
  src/rules.ts        its rules: pure functions over the state
  test/rules.test.ts
e2e/modules/payroll.e2e.ts   at the repo root: what a person does on the screen, end to end (npm run check:e2e)
```

```json
{
  "name": "@keystone/module-payroll",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "description": "Payroll: cut-offs, payslips and the intern DTR.",
  "main": "src/index.tsx",
  "types": "src/index.tsx",
  "scripts": { "typecheck": "tsc --noEmit", "test": "vitest run" },
  "dependencies": { "@keystone/core": "*", "@keystone/kit": "*", "@keystone/ui": "*", "lucide-react": "^1.65.0", "react": "^18.3.1" }
}
```

```json
{ "extends": "../../../tsconfig.base.json", "include": ["src", "test"] }
```

```ts
// vitest.config.ts
import { defineConfig } from 'vitest/config';
import { partTest } from '../../../vitest.shared';

export default defineConfig({ test: partTest });
```

```tsx
// src/index.tsx
import { Panel, ScreenHeader } from '@keystone/ui';
import { useKeystone, type ModuleDef } from '@keystone/kit';
import { Banknote } from 'lucide-react';

function Payroll() {
  const { state } = useKeystone();
  return (
    <>
      <ScreenHeader eyebrow="People" title="Payroll" line="The finding for this screen, from its rules." />
      <Panel>…</Panel>
    </>
  );
}

/** The module's id, written once: its route, its key under state.ext and its draft key (`${ID}.draft`). */
export const ID = 'payroll';

export const payrollModule: ModuleDef = {
  id: ID,
  title: 'Payroll',
  blurb: 'Cut-offs, payslips and the intern DTR.',
  // Its place in the rail (docs/adr/0075): under People, by its order there, with its icon.
  section: 'people',
  order: 7,
  icon: Banknote,
  onHome: true,
  // stat, figure, finding, waiting, openWaiting, create, logTags: { PAY: 'Payroll' }, onOpen
  // provides: { [SERVICES.payrollRuns]: payrollRuns }
  Screen: Payroll,
};
```

Then:
1. In `apps/keystone/src/modules.ts`, import `payrollModule` from `@keystone/module-payroll` and add it to the list.
2. In `apps/keystone/package.json`, add `"@keystone/module-payroll": "*"`.
3. Run `npm install` (links the package) and `npm run check`. The removal and contract tests pick it up on their own.
