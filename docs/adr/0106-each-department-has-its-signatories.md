# 0106. Each department has its own signatories on an excuse letter

Status: Accepted, signing in Keystone and employees' letters changed by [0107](0107-signatories-sign-excuse-letters-by-hand.md) · Date: 2027-01-02 · Extends [0084](0084-excuse-letters.md) and [0103](0103-an-account-is-an-employees-or-an-interns.md)

## Context

- **The ask** (2027-01-02): a letter from IT is signed by the head of IT and the HR officer, and one from Marketing by its head and the HR officer.
- "Noted by" was one list for every intern's letter and one for every employee's, and only whoever approved a letter signed it in Keystone.
- A letter's department was typed by hand, so "IT" and "I.T. Dept" were two.

## Decision

- **Letter settings list the departments,** each with who signs its letters besides those under "Noted by". One with no name, such as HR, has nobody else.
  No department or name is in the code (0018). Once one is set, the writer picks the department instead of typing it.
- **They print under "Noted by", the department's first.** Nobody notes a letter they are on, so the head of IT does not sign their own. Who it is addressed to does not change (0103).
- **A signatory signs while the letter waits,** with **Sign** under To review, and it still waits. The last one signs by approving, as before. Whoever
  approves is told who has not signed; their line then stays blank to sign by hand. Waiting for everyone was left out: one person away would hold up every letter.
- **A letter changed and sent again is signed again.**
- **The department is the letter's, not the account's.** HR sees it before approving, and the form starts from the one given last.

## Consequences

- `firestore.rules` do not change: an approver not on a waiting letter may already save it still waiting, as when they note its paper copy.
- A signatory signs in Keystone only if they answer letters (the CEO, or an approver) and Company Details keeps their signature under the same name. Anyone else's name prints with a line to sign by hand.
- An approved letter keeps the signatories it had. One approved before this prints as it did.
- At most four sign a letter, so it stays one page.
