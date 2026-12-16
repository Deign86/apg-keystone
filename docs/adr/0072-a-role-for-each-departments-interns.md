# 0072. A role for each department's interns

Status: Accepted · Date: 2026-12-16

## Context

- **The ask:** the people who sign in are no longer only the CEO and the office staff. There are HR interns, marketing
  interns, IT interns and an accounting intern. IT asked for a role per department, where each sees only the screens
  its work needs: "HR only has access to HR modules".
- **What there was:**
  - two roles, `owner` (shown as CEO, 0022) and `staff`, on the member document `keystone/apg/members/{uid}`;
  - every screen opened for every member, but one given to members one by one (`ModuleDef.grant`, 0059);
  - a change of role was made by hand in the Firebase console.
- **The sign-in is shared.** The interns' systems already sign in with Keystone's accounts (0070, 0071), and the
  listing checker (List-It) is moving onto the same sign-in. One account, made once in Keystone, is to open each of
  them with the same role.
- **Modular-first:** a module must not know which roles exist, and a role must not be written into a part.

## Decision

- **A member's role is the CEO, staff, or a role Keystone names** (`MemberRole` in core: an id, a name, and the screens
  it opens, by id, or `'all'`).
  - The named roles are listed in one place, the composition root: `apps/keystone/src/roles.ts`. It is the only file
    that knows both the roles and the screens, as `modules.ts` is the only one that knows the modules.
  - `buildRegistry(modules, connectors, roles)` keeps them as `Registry.roles`. A role that cannot be kept (an id that
    is not lowercase letters and dashes, `owner` or `staff`, no name, a second of one id) is left out with its reason,
    as a broken part is.
  - The CEO and staff open every screen and are not listed. Their meaning does not change.
- **The roles, as shipped:**

  | Role | Saved as | Opens in Keystone |
  |---|---|---|
  | CEO | `owner` | Every screen |
  | Staff | `staff` | Every screen |
  | Accounting Intern | `accounting-intern` | Check Vouchers, Requests for Funds, Billing Statements, Statements of Account, Acknowledgement Receipts, Bank Accounts, Payroll |
  | HR Intern | `hr-intern` | Interns, Daily Progress Report, Timekeeping (and ID Maker, when it is installed) |
  | Marketing Intern | `marketing-intern` | None of the records' screens |
  | IT Intern | `it-intern` | Every screen |

  Every role also opens Home, with every connected system's shortcut; the Directory; Profile; and User Accounts,
  where a password is changed.
- **The role is saved as its id in the member's `role` field**, where `owner` and `staff` already are.
  - A value Keystone does not name reads as staff (`memberRoleOf`): a role typed by hand, or one a newer Keystone
    names, opens what staff open, as every member did before.
  - `firestore.rules` do not change. They already let only an owner write another member's document, and a member
    change only their own name, bank account and signature link. A named role is a member and not an owner.
- **The kit shows each member only the screens their role opens** (`registryFor`, where 0059 already hid a screen not
  given to a member).
  - A screen the role does not open has no rail entry, Home tile, Overview figure, finding, waiting item, "New …"
    button or address for that member.
  - **A role hides screens, not what the screens it opens can do.** A hidden screen still provides its services
    (`providersFor`): Payroll reads the days Timekeeping keeps for an Accounting Intern, who opens Payroll and not
    Timekeeping. A screen given one by one still provides only to those given it (0059).
  - A screen given one by one follows its grant alone, whatever the role.
  - What others save on a screen the role does not open is not told to the member as it arrives (`closedTags`).
  - The role is read at sign-in, as grants are, so a change shows the next time the member opens Keystone.
- **The CEO gives the role in User Accounts.**
  - **Make account** has a Role list, starting at Staff, which says what the picked role opens.
  - **Change role…** on a member's row gives another. Never the CEO's own, and never a CEO's: making or unmaking a CEO
    stays in the Firebase console.
  - The `accounts` service gains `setRole(uid, role)`, and `create` takes a role. The cloud platform refuses a role
    Keystone does not name, and `owner`, before it writes.
  - Each is logged under `ACCT`: who was made what, and whose role changed from what to what.
- **The role ids are a contract.** The other APG systems that share the sign-in read the same field and decide for
  themselves what the role opens there. Renaming an id is a change in those systems too. For List-It:

  | Keystone role | In List-It |
  |---|---|
  | CEO | Owner |
  | Staff | Admin |
  | Accounting Intern | Agent |
  | HR Intern | Admin (some HR interns clean up the listings' Drive files) |
  | Marketing Intern | Agent |
  | IT Intern | Admin |

  That table is List-It's to keep, in its own repository. Keystone holds no rule about another system.

## Consequences

- **Good:**
  - An intern sees their department's work and nothing else, and the CEO decides it without a build or the console.
  - One account and one role serve every APG system on the shared sign-in.
  - A new role is one line in `roles.ts`. A new screen for a role is one id on its line. No module and no rule changes.
  - Removing a part needs no change to the roles: an id that is not installed is skipped.
- **Cost and limits:**
  - **This hides screens. It does not yet keep the records from a member.** `firestore.rules` still let every member
    read and write the shared records, and Keystone still downloads them. A member with a named role who goes past
    Keystone reads what staff read. Locking each collection by role in the rules is the next step, and it must allow
    for the services above (Payroll reads attendance).
  - The Activity Log and Overview are closed to the intern roles, but for IT. An intern's own saves are still logged.
  - A new screen opens for the CEO, staff and IT interns until its id is added to another role's line.
  - A member whose role changed, or who is signed in when it changes, sees it on their next start.
  - An older Keystone that does not name a role shows that member every screen, as staff. Update before giving roles.
  - Every role opens User Accounts, so every member sees who has an account and their role. It was so for staff.
  - List-It does not read the role yet. Until it does, a Keystone role changes nothing there.
