# Roles

What each kind of account opens, ticked by the CEO and IT (docs/adr/0095). A page of Settings, under Admin (docs/adr/0081), which
opens for nobody else. Giving a person their role is the CEO's, on User Accounts.

## Owns
- `src/index.tsx`: the screen.
  - **A register** of every role: what it opens and who has it. The CEO, IT and Staff are there to read; nobody changes them.
  - **New role** asks for a name and the role to start from, which fills in the ticks. The new role stays of that kind for the other
    APG systems. **New role from this…** on a row does the same from there.
  - **Edit…** ticks what a role opens: the screens under the rail's headings, what it may do, the connected systems on Home. A
    role Keystone came with keeps its name.
  - **Delete…** takes away one of the company's own, refused while someone has it, with their names. **Put back as it came…**
    undoes the ticks of one Keystone came with.
  - **Records kept on this computer:** nobody signs in, so it says there are no roles.
- `src/rules.ts`: its rules, tested in `test/rules.test.ts`:
  - the boxes come from the installed parts (`tickGroups`): none for a screen that says whom it opens for (`ModuleDef.opensTo`),
    nor for one that is a member's own (`MemberGrant.personal`); a screen given one by one is ticked as what gives it;
  - a role is kept with the lists its screens work from (`ModuleDef.reads`), which are what `firestore.rules` open to it;
  - a tick for a part this build does not have stays as it was; with every connected system ticked, one added later shows too.

The roles are not in the saved state. They are `keystone/apg/roles/{id}` in the cloud, behind core's `roles` service
(`SERVICES.roles`), which the app's `platform/firestore.ts` provides.

## Contributes
- **Activity:** log tag `ROLE` (filter "Roles"): each role made, changed, deleted or put back, and what it opens.

## Needs
The `roles` service, which only the platform of a cloud build provides, and the `accounts` service to say who has each role; without it, nobody is named.

## Removing it
The page and its log filter disappear. Every role keeps what was last ticked, and User Accounts still gives them.
