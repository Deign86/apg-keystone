# 0092. Five kinds of account: CEO, IT, HR, Marketing and Intern

Status: Accepted · Date: 2026-12-28 · Changes who opens what in [0072](0072-a-role-for-each-departments-interns.md), [0084](0084-excuse-letters.md) and [0090](0090-employees-attendance-and-payroll-as-the-attendance-app-has-them.md)

## Context

- **The ask:** every account opens only what its work needs. The CEO opens everything. So does IT, interns in IT included, to
  help with any of it. HR and Marketing are employees. Interns open no requests for funds and nothing else that is the
  employees'. Which screens each gets is to follow what people log in their daily progress reports.
- **What there was:** staff opened every screen but Payroll. The four roles were for interns only, by department. Home showed
  every connected system to everyone. Keystone downloaded the records of screens a member does not open.
- **What the reports say** (7,978 tasks from March 30 to November 26, 2026, sorted by words in them, so roughly):
  - listings and inquiries, posting them, and designs and videos for them are most of what interns log, in every department;
  - attendance and time records are about one task in twenty, and one in six for HR's interns; making ID cards, one in seventy;
  - HR's interns also interview applicants and keep interns' papers;
  - vouchers, billing, receipts and the bank are about one in two hundred, as help to an employee.

## Decision

| Opens | CEO | IT | HR | Marketing | Intern |
|---|---|---|---|---|---|
| Home, Excuse Letters, Daily Progress, their own settings | yes | yes | yes | yes | yes |
| Directory, Requests for Funds, User Accounts (to read) | yes | yes | yes | yes | no |
| Timekeeping, Payroll | yes | yes | yes | no | no |
| Onboard, Certify | yes | yes | yes | no | HR's interns |
| Answers everyone's excuse letters | yes | yes | yes | no | HR's interns |
| Vouchers, Billing, Statements of Account, Receipts, Bank Accounts | yes | yes | no | no | no |
| Overview, Activity Log, Company Details, Backup and Data | yes | yes | no | no | no |
| Connected systems on Home | all | all | all | all | all but the website's admin portal |

- **Only the CEO** still decides requests for funds, and makes, removes and changes accounts and roles. The owner chose that over
  letting IT do it too. Budget Proposals stay a page of one's own, given by the CEO (0059).
- **An intern in HR is a role of its own,** `hr-intern`: an intern, with the interns' papers they work on every day.
- **Staff stays,** and opens what it did. It is for a member nobody has given one of these yet, so nobody is locked out by this.
  A new account has no role picked: the CEO chooses one.
- **A role names its connected systems** (`MemberRole.systems`), as it names its screens. `registryFor` leaves out the rest.
- **A role may take in others** (`MemberRole.formerly`): accounting's and marketing's interns are read as interns, with nothing written.
- **IT and HR come with Payroll by their role** (`gives`), as HR's interns come with answering letters. `firestore.rules` name both.
- **A role's Keystone does not ask for the lists of screens it does not open** (`MemberRole.withholds`): vouchers, statements and
  their drafts, employees' days, and for interns requests for funds and the Directory. Someone who is not sent every list cannot
  be told what still names a directory record, so they remove none.

## Consequences

- **`firestore.rules` and `storage.rules` must be published before this is merged.** They only add: IT and HR read pay, IT answers
  letters, and `hr` opens Onboard. A Keystone that asks for a list it is refused does not open.
- **IT interns now read everyone's pay and everyone's excuse letters,** whose reasons can be medical. The owner asked for it.
- **Keystone not asking is not the cloud refusing.** Until the rules close those lists by role, a member who goes past Keystone
  still reads them. That change must wait until every computer has this version: an older one asks for every list, and would
  not open. Two things stay open even then: the Activity Log, which every save adds to, and the modules' own data
  (statements of account, receipts, bank accounts), which share one collection.
- **`hr`, `marketing` and `intern` are new to the other systems.** List-It gives a role it does not know nothing, and the interns'
  apps close Onboard to it, until each adds them. Give those roles after that.
- HR's interns no longer open Timekeeping or the Directory, which are employees'.
