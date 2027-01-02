# 0107. Signatories sign an excuse letter by hand

Status: Accepted · Date: 2027-01-02 · Changes [0084](0084-excuse-letters.md) and [0106](0106-each-department-has-its-signatories.md)

## Context

- **The ask** (2027-01-02): signatories' signatures are wet, on the printed letter, and an employee's letter is signed by the CEO and the HR officer alone. Keystone printed the approver's, and 0106 gave each signatory a **Sign** button.

## Decision

- **No signature prints under "Noted by".** Each name has the room above it to sign. The **Sign** button is gone.
- **Approving waits for nobody's signature,** since Keystone cannot see one on paper. It says who is left to sign the printed letter.
- **A department's signatory signs its interns' letters only.** An employee's is signed by those under "Employees’ letters, noted by", whatever the department.
- **Whoever is absent still chooses:** their kept signature, drawn, or by hand on the printed copy.
- **A letter approved from now on is kept with `byHand`.** One approved before has none, and prints as it was approved.

## Consequences

- An approved letter is complete once it is printed and signed. Nothing in Keystone says whether that was done.
- A computer on the version before this still prints the approver's signature.
