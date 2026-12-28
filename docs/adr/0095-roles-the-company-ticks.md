# 0095. What a role opens is ticked in Settings, by the CEO and IT

Status: Accepted · Date: 2026-12-28 · Builds on [0072](0072-a-role-for-each-departments-interns.md) and [0092](0092-five-kinds-of-account.md), whose roles are now where each starts · Closes in the cloud what 0092 only left unasked

## Context

- **The ask:** a setting for the CEO and IT where they add a role of the company's own, such as an executive assistant, and
  tick the modules it opens. IT makes roles; only the CEO gives one to a person.
- **What there was:** the roles were code (`apps/keystone/src/roles.ts`). A person whose work crossed two of them, HR who also
  prepares vouchers, fitted none, and a new role was a release. The lists a role did not open were not asked for, but the
  cloud still gave them to a member who went past Keystone.
- **Other systems read a member's `role`.** List-It gives one it does not know nothing.

## Decision

- **A Roles page in Settings,** its own module (`packages/modules/roles`), open to the CEO and IT. It ticks screens, the few things a role may do
  (work out pay, answer excuse letters), and the connected systems on Home.
- **A role is a document,** `keystone/apg/roles/{id}`: its name, what was ticked, and the lists its screens work from. Under the
  id of a role Keystone came with (HR, Marketing, Intern, HR Intern) it takes the place of what that one opened; deleting it puts that back.
- **The CEO and IT are never ticked.** They open everything whatever is written, in Keystone and in `firestore.rules`, so no
  slip locks out the people who could undo it. Staff stays as it was, for an account with no role yet.
- **A role is made from another, and stays of its kind.** The member's `role` keeps the role it was made from, and `madeRole`
  beside it names their own. So List-It and an older Keystone treat an executive assistant made from Marketing as Marketing, with
  no change there. The kind cannot be changed later, since it is on each member's document, which only the CEO writes.
- **A screen says what it needs.** `ModuleDef.reads` names the lists it works from. Ticking Check Vouchers brings vouchers, the
  shared drafts and the Directory its payees are picked from. The Roles page names no screen, and a new one appears on it by itself.
  `ModuleDef.opensTo` is for one no tick decides: `everyone`, `admins` (Roles itself), or `full` (Backup and Data, which reads and replaces every record).
- **The rules follow the ticks.** `firestore.rules` open vouchers, statements, shared drafts, requests for funds, employees' days and
  the Directory only to a role whose document lists them; pay, excuse letters and Onboard by what was ticked. A role with
  no document opens what `atFirst` says, the same as `roles.ts`; a test compares the two.
- **Giving is not defining.** Only an owner writes a member's document. IT, who opens everything already, gains nothing by changing a role.

## Consequences

- **`firestore.rules` and `storage.rules` must be published before this is merged.** Without them Keystone opens as before, and a role cannot be saved.
- **Every computer needs 0.82.0 or newer first.** An older one asks for every list, is now refused some, and does not open for HR,
  Marketing or interns until it updates. The website is always the newest.
- **A computer still on 0.82 shows a made role as the one it was made from,** and may not open until it updates if that role was ticked to open less.
- **A change shows the next time a person opens Keystone.** The cloud follows at once.
- **What stays open to every member:** the Activity Log, which every save adds to, the ID records, and the modules' own data
  (statements of account, receipts, bank accounts, holidays), which share one collection. Their screens still hide.
- **A role with fewer than every list removes no directory record,** as in 0092.
- **Budget Proposals stays given to one person at a time** (0059): each is its author's own.
- A role is not deleted while someone has it. Were it deleted past Keystone, they are again the role it was made from.
- The rules work a role out once per question (`role(company)`): Firestore evaluates at most 1,000 expressions for a request.
