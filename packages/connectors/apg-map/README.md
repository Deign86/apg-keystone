# APG Map

Every available listing on a map, in List-It's website (`Deign86/apg-list-it-app`).

## Owns
- `src/index.ts`: the connector. Its shortcut opens `https://listit.alphapremiergroup.com/#/map` in the browser.
- `src/logo.png`: a map pin in List-It's gold.
- `test/apg-map.test.ts`: it opens the map on the desktop and on the web alike, and offers no update.

## Contributes
Its shortcut on Home, named APG Map.

## Needs
Nothing. The map asks for a Keystone account itself and shows no listing before it; Keystone passes it no password.

## Removing it
Delete its line in `apps/keystone/src/connectors.ts`, its entry in `apps/keystone/package.json` and
`e2e/connectors/apg-map.e2e.ts`. The shortcut goes; List-It's map stays where it is.
