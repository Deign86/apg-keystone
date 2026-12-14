# APG Onboard

HR's intern records as Rainier built them (`Deign86/apg-onboarding-system`, a fork of the app
Rainier, raineer26, wrote): APG Onboard, each OJT intern's profile, requirements, hours and Google reviews, with APG
Certify beside it for certificates. It is a Node server with its own admin and staff accounts, run on an office PC
(port 4310) or wherever IT hosts it. This is the shortcut to that app. It is not the Interns screen inside Keystone
(`packages/modules/interns`, docs/adr/0064), where its records are being brought in.

## Owns
- `src/index.ts`: the connector, made from the address this build was given (`onboardAppConnector(address)`).
- `src/logo.png`: Onboard's own icon (from its `client/src/assets/onboard-icon.png`).
- `test/onboard-app.test.ts`: the address it opens, what it says without one, and that it offers no update.

## How it opens the app (nothing in the app changes)
- **Its address** is a build variable, `VITE_ONBOARD_APP_URL` (`apps/keystone/.env.example`), set where Keystone is
  built: Vercel for the web app, the repository's Actions variables for the installers (docs/adr/0069). On the
  office network that is the PC's address with Onboard's port, `http://<pc>:4310`; it opens only where that PC can be
  reached.
- **With an address:** opens it in the default browser, on a computer and in the web app alike. Onboard signs people
  in with its own accounts and roles; Keystone hands it nothing and reads nothing from it.
- **Without one** (or one that is not an `http`/`https` address): opens nothing and says the app has no address in
  this version of Keystone yet.
- **No update is offered:** the app is served, so it is always its latest.

## Contributes
Its shortcut on Home: Onboard's icon, named APG Onboard.

## Needs
Nothing.

## Removing it
Delete its line in `apps/keystone/src/connectors.ts`, its entry in `apps/keystone/package.json` and
`e2e/connectors/onboard-app.e2e.ts`. The shortcut goes; nothing else changes.
