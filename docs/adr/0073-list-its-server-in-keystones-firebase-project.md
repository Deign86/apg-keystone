# 0073. List-It's server runs in Keystone's Firebase project, and takes each member's role from Keystone

Status: Accepted · Date: 2026-12-16

## Context

- **List-It moves in.** List-It (`imainzed5/apg-list-it`), APG's listing checker, has had its server in a Firebase
  project of its own, `apr-listing-live`. It is moving into Keystone's, `apg-keystone`, so a person signs in once for
  both apps. The plan is List-It's `docs/plans/KEYSTONE-MOVE-PLAN.md`, and its decisions are D343 to D348 in List-It's
  `docs/DECISIONS.md`.
- **The two apps share the sign-in (Firebase Authentication) and, since Dec 16, 2026, the roles.** An account is made
  once, by the CEO in Keystone's User Accounts, with one role (0072). In this project List-It makes no account and
  gives no role of its own: it takes the role Keystone gave.
- **This is new for Keystone.** The other APG systems in this project are apps that sign in with a Keystone account
  and keep their records under `keystone/apg/…`, by `firestore.rules` (0025, 0028, 0070, 0071). List-It brings a
  server: Cloud Functions, a database and a bucket of its own, and one function that runs when Keystone's member
  records change.
- **Where it stands:** decided by the user on Dec 16, 2026. List-It's side is built and merged in its repository
  (`imainzed5/apg-list-it#59`). Nothing is deployed to `apg-keystone`. The IT head, who owns this repository, is told
  once it is all merged, not asked first (List-It's D347).

## Decision

- **List-It has its own things in the project, and its deploy names only them:**
  - the Firestore database `list-it`, with its own rules and indexes;
  - the Storage bucket `apg-keystone-list-it`, with its own rules;
  - the service account `list-it-functions@apg-keystone.iam.gserviceaccount.com`, which its functions run as;
  - the functions codebase `list-it`;
  - its two secrets, `CLAUDE_API_KEY` and `WEB_APP_SECRET`;
  - its own deploy config, `firebase/firebase.keystone.json` in its repository, with only its codebase, its database
    and its bucket. A guard in its deploy refuses that config for any other project, and its other config for
    `apg-keystone`.

  One table in its code gives its functions these names: `firebase/functions/src/project.ts`.
- **It never touches Keystone's `(default)` database or default bucket,** with one exception, next.
- **One List-It function is attached to Keystone's database: `keystoneMember`** (`firebase/functions/src/members.ts`).
  Firestore calls it when `keystone/apg/members/{uid}` in `(default)` is made, changed or deleted.
  - It reads nothing in Keystone's database. The change arrives with the record's fields in it.
  - It sets List-It's `role` custom claim on the account, beside the account's other claims, and keeps List-It's own
    record of the person (`users/{uid}`, `keystoneMembers/{uid}`, `audit`) in the `list-it` database. It sets nothing
    else on the account: not the password, the email, the name, or whether it is on.
  - A deleted record, or a role List-It does not know, takes the claim off and keeps List-It's record of the person,
    turned off. Their sign-ins are not ended, since they are Keystone's too; List-It's functions check the account on
    every call, so the next one is refused.
  - It runs on every write to a member record, a member's own name, bank account or signature included. Those change
    nothing in List-It: the name is taken only when List-It first makes the person's record.
- **What each Keystone role is in List-It** (`KEYSTONE_ROLES` in List-It's `firebase/functions/src/roles.ts`):

  | Keystone role | Saved as | In List-It |
  |---|---|---|
  | CEO | `owner` | Owner |
  | Staff | `staff` | Admin |
  | Accounting Intern | `accounting-intern` | Agent |
  | HR Intern | `hr-intern` | Admin |
  | Marketing Intern | `marketing-intern` | Agent |
  | IT Intern | `it-intern` | Admin |
  | Anything else, or no member record | | No role: nothing opens |

  The table is List-It's, kept in its repository, as 0072 says. Keystone reads a role it does not name as staff;
  List-It reads it as no role. So a role Keystone adds opens nothing in List-It until List-It adds it to its table.
- **What this asks of Keystone from now on:**
  - **The role ids are read by another system.** Renaming or removing `owner`, `staff` or a role in
    `apps/keystone/src/roles.ts` is a change in List-It too. 0072 said so; with this function it has effect.
  - **The `role` custom claim is List-It's.** Keystone sets no custom claims today. Anything in Keystone that ever sets
    claims on an account (a server, a script) merges them with the claims already there, never replaces them, and never
    sets `role`.
  - **A deploy of Keystone's own rules or functions never names List-It's codebase, database or bucket.** Keystone's
    `firebase.json` names only the `(default)` database's rules, the default bucket's rules and the sign-in methods,
    and has no functions. If Keystone adds functions, they go in a codebase other than `list-it`, and use other names
    than List-It's two secrets.
  - **Whoever can write a member's record now also gives List-It roles.** By `firestore.rules` that is an owner: a
    member changes only their own name, bank account and signature link, never their role. Anyone with the project's
    console can write it too.
  - **The sign-in methods are List-It's too.** `firebase deploy --only auth` from this repository changes how people
    sign in to List-It.
- **Not chosen:**
  - **List-It keeps its own roles,** given on its own Accounts screen: the plan before Dec 16, 2026 (List-It's D343,
    D344). Two places would say what one person may do, and List-It's managers could set the password of an account
    that also opens Keystone.
  - **List-It reads the member record itself,** when a person signs in. No function would be attached to Keystone's
    database, but List-It's service account would need read access to all of `(default)`: IAM limits a Firestore role
    to a database, not to one collection, so reading `members` would mean reading every record Keystone keeps. That is
    how List-It's plan understands IAM; it is not confirmed yet. A role change would also wait for the person's next
    start.

## Consequences

- **Good:**
  - One account and one role open both apps. The CEO makes and changes them in one place, User Accounts.
  - Removing a member in Keystone takes their List-It role off too.
  - List-It's records stay out of Keystone's database and bucket.
  - Keystone's code does not change, and it still reads nothing from List-It (0007).
- **Cost and limits:**
  - **List-It's service account can still change any account in Authentication.** That admin role cannot be limited to
    some accounts. The fence is List-It's code and its tests: in this project its functions refuse to make an account,
    give a role, set a password or an email, or turn an account off, and change only people it has a record of. What is
    left is the `role` claim, and ending a person's sign-ins for a lost computer (`signOutEverywhere`), which ends their
    Keystone sign-ins too.
  - **Its other roles are made at the cut-over,** in the console: Firestore limited to the `list-it` database, the
    bucket's objects on that bucket only, and the logs. Until then nothing of List-It's runs in this project.
  - **The change carries the whole member record,** bank account (0052) and signature link included. List-It keeps only
    the role, and the name when it first makes the person's record.
  - **A missed change leaves an old role** until the record changes again. The function retries when it fails.
  - **A claim set by hand in the console** is put right only when the member's record next changes.
  - **Members there before the function is deployed** get no change to hear. At the cut-over the user runs the same
    code once over `members`, signed in as themselves, not as List-It's service account.
  - **A higher role in List-It** holds once the person's sign-in is renewed (List-It's next start, or within the hour);
    a lower one from their next call.
  - **Not checked against a real project yet,** only on the emulator (List-It's `tests/keystone-people.test.ts`). Before
    the first deploy (List-It's plan, 8.3): that the change's data needs no read access for the function's service
    account; which roles Eventarc needs; that IAM cannot narrow a Firestore role below a database; and that the event's
    time and the record's last write are as the emulator has them. A Firestore trigger needs the function in the
    database's region: List-It's functions and database are in `asia-southeast1`, where docs/FIREBASE.md has Keystone's
    `(default)` made.
  - **List-It's functions, database and bucket are billed to this project,** which is on the Blaze plan. Delete
    protection and point-in-time recovery are on for Keystone's `(default)` database, set by the user in the console on
    Dec 16, 2026.
  - **If the IT head says no** to the function on Keystone's members, List-It's side is done again the other way
    (List-It's D347), and this record is superseded.
