# Settings

One entry at the foot of the rail for everything set up once and seldom changed (docs/adr/0081).

## Owns
- `src/index.tsx`: the screen. The pages of Settings in their groups (You, Company, Admin) on the left, the page open on
  the right. With no room for both (a phone, a tablet held upright), the list first, then a page with a way back.
- Tested over made-up pages in `test/screen.test.tsx`.

It holds no settings and names no page. A module becomes one by declaring `settings` on its `ModuleDef`; kit's
`settingsOf` reads them from the registry, which holds only what whoever is signed in may open.

## Contributes
Nothing. It says it is the screen for those pages (`collectsSettings`), so the shell draws it whenever one is open.

## Needs
Nothing. With no page installed, it says so.

## Removing it
Every page stays, at its own address: the rail lists them under a Settings heading, and My Profile stays in the menu under
the person's name.
