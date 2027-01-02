# User Accounts

Who can open APG's records in the cloud, the CEO making an account for each staff member (docs/adr/0014), giving it
a role (docs/adr/0072) and removing it (docs/adr/0015). A page of Settings, under Admin (docs/adr/0081). Anyone signed
in changes their own name and password on My Profile.

## Owns
- `src/index.tsx`: the screen.
  - **Signed in to the cloud:** a register of everyone who can open the records (their initials, name and email, then their role; the CEO first,
    and "(you)" beside the person signed in), and over it a filter by role where people have more than one.
  - **The CEO** also gets **Make account**, a dialog with Name, Email and Password. The password is the one the
    person first signs in with: the CEO hands it over, and Keystone sends nothing. A refusal stays on the form with
    its reason, and marks the field it is about when it names one (`name`, `email`, `password`).
  - **Where Keystone names roles besides staff** (`Registry.roles`, docs/adr/0072), Make account has a **Role** list,
    with none picked (docs/adr/0092), which says what the picked role opens and the connected systems on its Home. **Change role…** on a member's row gives another, and
    says the change shows the next time they open Keystone. The CEO's own row, and any CEO's, has none. The roles
    and their screens are the app's; this module names no role and no screen.
  - **The CEO** gives a staff member what an installed connected system lets a member be given, from the same menu,
    and takes it back (`Connector.memberGrant`; today the attendance connector's, docs/adr/0030). The menu
    shows what they have, by offering to take it back; the register does not. A CEO needs none. The wording is the connector's; this module names no connected system.
  - **The CEO** removes a staff account from the ⋯ menu on its row: **Remove…** asks first, then the person can no
    longer open the records. The CEO's own row, and any CEO's, has no menu.
  - **An intern's account** (docs/adr/0083): the CEO picks their ID card when making it, which fills in the name, or
    with **ID card…** on its row. Once the last day HR set in APG Onboard has come, a line above the register and one
    on the row remind the CEO. Nothing is removed by itself. Where the cards cannot be read, none of this shows.
  - **Employee or intern** (docs/adr/0103): under each role, and **Set as employee…** or **Set as intern…** on the row's menu, for the CEO
    and IT, on IT's own row too. It is the one thing IT changes here.
  - **Staff** see the register only, with no menus.
  - **Records kept on this computer:** nobody signs in, so the screen says there are no accounts to make.
- `src/rules.ts`: its rules, tested in `test/rules.test.ts`:
  - only the CEO signed in to the cloud makes accounts (core's `isOwner(ctx.who)`); the refusals the platform repeats
    when asked anyway are core's sentences, written once;
  - a new account needs a name (kept on one line), an email (kept in lower case, and refused when a member already
    has it, naming who) and a password of at least 8 characters (kept exactly as typed);
  - the log line names the person and their email, never the password;
  - a role is staff or one this Keystone names, never the CEO's (`checkAccount`, `checkRoleChange`); only the CEO
    changes one, never their own and never a CEO's (`roleRefusal`); the log line names whose role changed, from what
    to what;
  - only the CEO removes an account, only a staff member's, and never their own (`removeRefusal`); the question
    before it says what happens, and the log line names whose account was removed.
  - only the CEO and IT say who is an employee, and never of a CEO (`worksAsRefusal`); each change is logged.
  - the same people say which departments someone is in (`departmentsRefusal`, docs/adr/0108), among those the `departments` service lists;
  - one ID card is one account's (`checkAccount`, `checkCardChange`); a new account is offered only interns still
    here; a last day still ahead reminds of nothing (`finishedOn`, `finishedReminder`).
- The screen against a stand-in sign-in is tested in `test/screen.test.tsx`.

The accounts themselves are not in the saved state. They live with the sign-in, which the platform offers as core's
`accounts` service (`SERVICES.accounts`: `list`, `create`, `remove`, `setGrant`, `setRole`, `interns`, `linkIntern`, `setWorksAs`, `setDepartments`; `rename` and `changePassword` are
My Profile's) when the build keeps its records in the cloud (docs/adr/0033); the app's `platform/firestore.ts` makes the sign-in and the member document
(`keystone/apg/members/{uid}`: `role`, `name`, `email`), and removing deletes that document (the sign-in stays,
opening nothing). `firestore.rules` let only a CEO write or delete a member, but for `worksAs` and `departments`, which IT writes too; a member changes only their own name.

## Contributes
- **Activity:** log tag `ACCT` (filter "User Accounts"): each account made or removed, and each role changed. Passwords
  changed before docs/adr/0081 are under it too.

## Needs
The `roles` service, for the roles as they are ticked now (docs/adr/0095); without it, the ones Keystone opened with. And the `accounts` service, which only the platform of a cloud build provides; without it, the screen
says there are none.

## Removing it
The screen and its log filter disappear. Nobody's sign-in changes: everyone made an account keeps it, and the CEO
makes and removes them in the Firebase console again (docs/FIREBASE.md).
