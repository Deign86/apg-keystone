# 0110. A billing statement keeps its payment and the proof of it

Status: Accepted · Date: 2027-01-02 · Extends [0100](0100-a-clients-contracts-and-documents.md)

## Context

- **The ask** (2027-01-02): mark overdue statements that are already paid as paid, with their proof of payment attached.
- "Mark paid" changed the status alone. A statement had no place for a file, and what was received was not kept.
- An acknowledgement receipt (0054) is the company's own paper saying it was paid. It named no statement and holds no file.
- A paid or overdue statement is locked, since it was sent to the client as it is.

## Decision

- **A statement keeps its payment** (`Statement.payment`): the date, the amount received, the method, and its proofs, each a PDF, JPG or PNG with
  the stored files (0064) under `files/billing/<number>/`. None of it prints, so it is kept on a locked statement too, and the rest stays locked.
- **Mark paid… asks for it,** starting as the whole amount, paid today. A proof is not required: cash may have none. Several ticked at once are still
  marked paid without asking.
- **Less than billed needs a reason,** such as withholding tax. The statement is paid all the same: whoever marks it says it is settled.
- **Proof of payment…** keeps one without changing the status, for a payment still to be checked.
- **It is called "proof of payment"** when it came from the client, and "receipt" only when the company issued it. A statement can name its acknowledgement
  receipt as the proof, through a service, `receipts.issued`.
- **`storage.rules` open `files/billing` only to the roles whose lists have `bs`,** as `firestore.rules` do for the statements.

## Consequences

- **Good:** a paid statement shows what was received, when, and the proof.
- **Publish `storage.rules` before the merge.** The live rules let every member open a new part's files. The new ones change nothing for the Keystone
  that is live, which keeps none there.
- Totals count a statement paid short as settled. What was short is on the statement, and not added up anywhere.
- A Keystone from before this drops the payment of a **sent** statement it edits. Its files stay in storage.
- A backup holds the record, not the files.
