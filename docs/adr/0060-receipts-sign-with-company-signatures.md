# 0060. Acknowledgement receipts sign as every other paper does

Status: Accepted · Date: 2026-12-03

## Context

- **The ask:** the receipt's signatory should use the same model as Billing and the other signed papers: picked from
  the signatures Company Details keeps, and signed with that e-signature.
- **What there was (0054):** Received by was typed in, not picked, and its line was always left blank to sign by hand.
  Billing, Check Vouchers, Requests for Funds and Budget Proposals pick each signatory with the kit's `SignatoryPicker`
  and print the signature Company Details keeps for that name (`signatureOf`, 0038, 0045).

## Decision

- **The form** picks Received by with `SignatoryPicker`, as Billing's Prepared by, Checked by and Approved by are
  picked: the names Company Details keeps signatures for, or, before it keeps any, the directory and those who received
  earlier receipts, with Other… to type a name. The position is typed beside it, as on Billing ("Receiver's position").
- **The paper** prints the receiver's signature over their line when Company Details keeps one for that name, through
  the kit's `Signatures` and core's `signatureOf`, as the statement of account does. A name with no signature kept
  leaves the line to sign by hand, as before.
- A new receipt still starts received by whoever is signed in (`signerOf`, 0058), so a linked sign-in signs with its
  signature.
- This replaces 0054's **Signatures** rule. Nothing saved changes: a receipt keeps `receivedBy` and `position` as text.

## Consequences

- **Good:**
  - One way to name and sign a paper, on every module that has signatories.
  - A cashier whose signature Company Details keeps no longer signs every receipt by hand.
- **Cost and limits:**
  - The signature prints when one is kept; 0061 adds a tick to turn it off for the receiver, as on every signed paper.
  - Receipts saved before keep the name they were saved with, and print its signature if one is kept now.
