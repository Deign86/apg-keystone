# 0108. An account has its departments

Status: Accepted · Date: 2027-01-02 · Extends [0103](0103-an-account-is-an-employees-or-an-interns.md) and [0106](0106-each-department-has-its-signatories.md)

## Context

- **The ask** (2027-01-02): everyone's department is set on their account, by the people who set whether they are an employee or an intern. Somebody is in two, HR and Marketing.
- 0106 left the department to the letter: its writer picked it each time, from those Letter settings name.

## Decision

- **A member document has `departments`,** a list of the names in Letter settings, or none. The CEO and IT set it in User Accounts, IT on their own account
  too, and never on a CEO. `firestore.rules` let IT write that one field.
- **The list stays in one place.** Excuse Letters offers it as a service (`SERVICES.departments`), and User Accounts offers no department while there is none.
- **A new letter starts in its writer's department.** In more than one, it starts in the one they gave last, or they pick. The writer may still pick another: HR sees it before approving.

## Consequences

- **The live `firestore.rules` are published after the merge.** Until then the CEO can set a department and IT is refused, with the sentence that says who may.
- A department renamed in Letter settings keeps its old name on accounts until each is set again. Until then a letter starts in the one given last.
