# The interns' apps

APG Onboard, Daily Progress and Certify in Keystone's own menu, under **Interns** (docs/adr/0088). They are the apps of
`Deign86/apg-onboarding-system`, built as pages beside Keystone's own at `/interns`, with their own look, on Keystone's
sign-in. One connected system, so one package with three entries.

## Owns
- `src/index.tsx`: the three entries. Each opens its app's page in Keystone's place through `SERVICES.internApps`; where
  there is none, its screen says so.
- `src/rules.ts`: what the apps' short lists (`ctx.interns`) become on Keystone's screens.
- The three apps' icons.

It keeps nothing in the records and writes nothing: the apps share the lists (`isys_shared` in the cloud), names and
counts only, never a paper, its kind, an intern's hours or a reason.

## Contributes
- **Rail:** Onboard, Daily Progress and Certify, under Interns, each marked as opening another app (`away`).
- **Home:** what waits (new papers and answers to check, in Onboard; a certificate that can be made, in Certify), each
  opening that intern's page; and a tile each, with current interns, how many are in today, and certificates ready.
- **Go to a screen:** every current intern by name or ID number, which opens their record in Onboard.

## Needs
- `SERVICES.internApps` and `ctx.interns`, from the platform of a signed-in build that has the apps built in
  (`scripts/intern-apps.mjs`): every release and the website, at the version `apps/keystone/intern-apps.json` names. `apps/keystone/src/modules.ts` hides all three in any other build. The Intern Systems
  shortcut is on Home either way (docs/adr/0099).
- Who opens Onboard and Certify is `apps/keystone/src/roles.ts`, held by `firestore.rules` and `storage.rules` (`opensOnboard`).

## Removing it
Delete its line in `apps/keystone/src/modules.ts` (and `INTERN_APPS` there), its entry in `apps/keystone/package.json` and
`e2e/modules/intern-apps.e2e.ts`. The Interns section, its tiles and cards go; nothing else changes.
