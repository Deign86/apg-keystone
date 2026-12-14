# APG Daily Progress Report

The interns' Daily Progress Report as Ishii built it (`Deign86/apg-daily-progress-report`, forked from
`ishixxvi/APC-Daily-Progress-Report-System`): a React and Vite web app for the interns' daily tasks, listings and
inquiries, with the weekly school report and the turnover document. This is the shortcut to that app. It is not the
Daily Progress screen inside Keystone (`packages/modules/daily-progress`, docs/adr/0066), where its work is being
brought in.

## Owns
- `src/index.ts`: the connector, made from the address this build was given (`dailyProgressAppConnector(address)`).
- `src/logo.png`: the app's own logo.
- `test/daily-progress-app.test.ts`: the address it opens, what it says without one, and that it offers no update.

## How it opens the app (nothing in the app changes)
- **Its address** is a build variable, `VITE_DAILY_PROGRESS_APP_URL` (`apps/keystone/.env.example`), set where Keystone
  is built: Vercel for the web app, the repository's Actions variables for the installers (docs/adr/0069).
- **With an address:** opens it in the default browser, on a computer and in the web app alike. The app signs people
  in itself; Keystone hands it nothing and reads nothing from it.
- **Without one** (or one that is not an `http`/`https` address): opens nothing and says the app has no address in
  this version of Keystone yet.
- **No update is offered:** the app is served, so it is always its latest.

## Contributes
Its shortcut on Home: the app's logo, named APG Daily Progress Report.

## Needs
Nothing.

## Removing it
Delete its line in `apps/keystone/src/connectors.ts`, its entry in `apps/keystone/package.json` and
`e2e/connectors/daily-progress-app.e2e.ts`. The shortcut goes; nothing else changes.
