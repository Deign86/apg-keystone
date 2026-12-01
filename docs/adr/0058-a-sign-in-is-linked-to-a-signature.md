# 0058. A sign-in is linked to a signature, and signs with it

Status: Accepted · Date: 2026-12-01

## Context

- **The ask:** a fund transfer request filed while signed in as "Deign Lazaro" prints that name on its Requested by
  line. The person's signature is kept on Company Details under another name. They want their Keystone account linked
  to that signature, so what they file prints the signature's name and, when e-signatures are shown, the signature.
  The CEO should be able to link anyone's account to a signature from Company Details.
- **What there was:** Company Details keeps each signature by a name in capitals (0038), and a paper prints the one
  kept under the name on a line. A signed-in member's papers carry their account's name. When the two names differ,
  nothing joins them, so the line stays unsigned.
- **The same ask, a second part:** the fund transfer request's Approved by line had no field on the form. It printed
  the CEO's name only after the CEO approved, so a request waiting for a decision showed an empty line.

## Decision

- **The member document keeps an optional `signatory`:** the name, in capitals, of a signature Company Details keeps.
  It is `Member.signatory` on whoever is signed in (`ctx.who`), and it joins `MEMBER_FIELDS`, so no connected system
  can claim it as a grant (0030).
- **Core's `signerOf(ctx)`** is the name a signed-in member signs with: their `signatory`, else their name. Papers
  use it where they used `ctx.who.name` as a signer:
  - Requests for Funds: Requested by, and the CEO's decision (the Approved by line once approved);
  - Check Vouchers and Billing: a new document's Prepared by, and a voucher the CEO approves on saving;
  - Receipts: a new receipt's Received by;
  - the kit's `SignatoryPicker`, which offers the signer's name.
  The activity log and saved drafts still name the person by their account's name.
- **Two ways to link:**
  - **The CEO, on Company Details.** Each kept signature shows the Keystone account it is linked to, with a list of
    every account to pick from (`accounts.linkSignatory?(uid, name | null)`). One account to a signature: linking it to
    another account unlinks the first. Staff see who each is linked to and cannot change it. `linkRefusal` and
    `signatureLinked` in the Company module check that the CEO is signed in and the signature is kept, and log it.
  - **The member, on Profile.** "Your signature" lists the signatures Company Details keeps, shows the one picked, and
    has **Link signature** and **Unlink…** (`accounts.setSignatory?(name | null)`). `checkSignatory` refuses a name
    with no signature kept.
  - The kit moves `ctx.who` when either changes the member signed in, as it does for `rename` and `setBank`.
- **firestore.rules:** a member may update their own member document when only `signatory` changes, to text of 1 to
  80 characters, or removes it. An owner already writes any member document.
- **Approved by on the fund transfer request:** the form has an Approved by picker, as Checked by has. A new request
  starts with the person's last approver, or Company Details' approver. The request keeps it (`approved`). The paper
  prints it, without its signature, until the CEO approves. Once approved it prints the CEO who decided, with their
  signature when e-signatures are shown. The kit's `Signatures` now tells its `signed` lookup the line's role, so a
  paper can leave one line unsigned.

## Consequences

- **Good:**
  - A person's papers carry their signature without renaming their account.
  - The CEO can set this up for everyone from one place, next to the signatures themselves.
  - A waiting request already shows who is to approve it.
- **Cost and limits:**
  - A member can link themselves to any kept signature on Profile, the CEO's included. This is the same trust as
    before: a member could already rename themselves to any signatory's name, and the log records the link. The CEO
    can unlink it on Company Details.
  - `ctx.who` is read when Keystone opens. A link the CEO makes for someone else reaches that person the next time
    Keystone opens, or after signing in again.
  - Papers saved before a link keep the name they were saved with.
  - The live `firestore.rules` must be published for **Link signature** on Profile to work. The CEO's link from Company
    Details works with the rules already published.
