# 0063. The payroll sheet and payslips name their signatories, with an e-signature tick each

Status: Accepted · Date: 2026-12-03

## Context

- **The ask:** the e-signature ticks (0061) everywhere a paper is signed.
- **What there was:** the payroll sheet's Prepared, Checked and Approved by lines and the payslip's Prepared by were
  blank, to fill in by hand; the payslip's Employee signature named the employee. Nobody was picked, so there was
  nothing to e-sign.

## Decision

- **Payroll documents** have Prepared, Checked and Approved by pickers above the paper (`SignatoryPicker`), starting
  with Company Details' signatories and kept while Keystone is open (`payroll.signers`), as the ticks are. The payslip
  shows only Prepared by.
- **The ticks** (`ESignChecks`): Prepared, Checked and Approved by on the sheet; Prepared by and Employee signature on
  a payslip, where the employee's line signs with the signature Company Details keeps under their name. All start
  unticked: pay is signed for by hand, as a fund transfer is (0051).
- **Not the ID card:** the ID Maker module is not installed in Keystone (cards are made by the Alpha Premier ID Maker
  app, through its connector), so it has no tick here.

## Consequences

- **Good:** every signed paper Keystone prints picks its signatories and ticks their e-signatures the same way.
- **Cost and limits:**
  - The signatories are not saved with a cut-off: a closed cut-off reprinted later is signed as the screen shows then.
  - Payroll is still only in beta builds (it is not in `RELEASED`), so the ticks reach everyone when it is released.
