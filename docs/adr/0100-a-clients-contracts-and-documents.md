# 0100. A client's contracts and documents are kept in the Directory

Status: Accepted · Date: 2026-12-30 · Extends [0064](0064-onboard-in-keystone-on-firebase.md) and [0098](0098-clients-billed-every-month.md)

## Context

- **The ask** (2026-12-30): the Directory should be the company's directory of its clients, such as the virtual office clients
  it bills, holding a software copy of their documents and contracts.
- It held a name, a TIN and an address for each. Billing Statements knew the clients better, since who is billed is typed there.
- Contracts, IDs and permits are private. Every member could open any part's stored files but Onboard's and Certify's.

## Decision

- **The Directory opens on its clients.** Vendors and employees stay, one tap away, for the screens that use them.
- **A client's contracts and papers are on their directory record** (`DirectoryRecord.contracts`, `papers`), so they are read by
  whoever is sent the Directory and by nobody else, and `firestore.rules` does not change. Their files are with the stored
  files (0064), under `files/directory/<code>/`.
- **`storage.rules` open those files only to the roles whose lists have `dir`,** as `firestore.rules` does for the records: no intern,
  unless the Directory is ticked for their role (0095).
- **Where a contract stands is worked out from its dates:** Not started, Active, Ends soon (30 days), Ended or Renewed. One that ends
  soon with nothing after it is on Overview and Home until it is renewed.
- **Billing says what a client was billed,** through a service, `billing.client-billing`. The Directory offers to add whoever was billed and is not
  in it, shows a client's statements, and moves the end of monthly billing to the contract's. It shows none of it to a role that
  does not open Billing Statements, and no amounts are kept on a contract.
- **A statement's blank address comes from the client's record** when they were not billed at another before.
- **Files kept for a record are the kernel's:** core's `keptFile` and kit's `useKeptFiles`, which Interns had to itself.
- **A form's draft put in place while its screen is open shows at once** (`useDraft`), so Go to a screen opens a client from the Directory too.

## Consequences

- **Good:** a client is typed once, and their contract, papers and statements are read in one place.
- **Publish `storage.rules` before the merge.** The live rules let every member open a new part's files. The new ones change nothing for the
  Keystone that is live, which keeps none there.
- Whoever opens the Directory (the CEO, staff, IT, HR and Marketing) reads the contracts, with the fees written in them.
- Billing knows a client by name. One renamed in the Directory shows no statements until they are billed under the new name.
- A Keystone from before this drops a client's contracts and papers from the record if it edits that client. Their files stay in storage.
- A backup holds the record, not the files.
