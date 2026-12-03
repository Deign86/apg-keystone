# 0061. An e-signature tick for each signatory, on every signed paper

Status: Accepted · Date: 2026-12-03

## Context

- **The ask:** every signatory should have a checkmark that turns their e-signature on or off, one per signatory.
- **What there was:** Billing, Check Vouchers, Budget Proposals and Acknowledgement Receipts always printed a kept
  signature (0045, 0060). The fund transfer request had one checkbox for all its lines together (0051).

## Decision

- **The kit** gives every signed paper the same three pieces:
  - `ESignChecks`: a group headed "E-signatures", one checkbox per signatory ("E-signature for Prepared by"), with
    the name on the line beside it. A ticked name with no signature kept on Company Details says it is signed by hand.
  - `useESigns(form, defaults)`: the ticks, by the part of the paper each line is (`prepared`, `checked`…), kept
    while Keystone is open as a draft is (`useDraft`, key `<module>.esigns`), so the next paper signs the same way.
  - `eSignedBy(company, eSigns)`: the `Signatures` lookup that prints a line's kept signature only when it is ticked.
    `Signatures` now passes the line's part to its `signed` lookup.
- **Where the ticks sit:** under the form, outside its locked fieldset, so a saved paper can still be printed signed or
  unsigned after it locks.
- **Defaults keep what each paper did:** ticked on Billing (Prepared, Checked, Approved by), Check Vouchers (Prepared,
  Audited, Approved by), Budget Proposals (Prepared by) and Acknowledgement Receipts (Received by). Unticked on the
  fund transfer request (Requested, Checked, Approved by): money is signed for by hand (0051). Its Approved by line
  still waits for the CEO's approval before it can be signed (0058).
- This replaces 0051's single "Show e-signatures" checkbox. The ID card prints no e-signature, so it has no tick.

## Consequences

- **Good:**
  - Each signatory chooses on their own line, the same way on every paper.
  - Nothing saved changes: the ticks are not part of any record.
- **Cost and limits:**
  - The ticks are per form while Keystone is open, not saved with the paper: a paper reprinted later signs as the form
    is ticked then.
  - A payslip's lines are blank by design and are not signatories picked on a form, so payroll has no ticks.
