# 0062. Receipts are numbered by their date, list pending particulars, and are signed by both sides

Status: Accepted · Date: 2026-12-03

## Context

- **The ask:** the company edited a printed receipt by hand (AR-2026-0001) and asked that Keystone print it that way,
  with the form to fill it:
  - a particular still to be paid, listed with PENDING for its amount ("Broker's 1 month commission year 2");
  - the mode of payment as words, the one used in bold, with no boxes;
  - two signature blocks side by side: the company that received it (RECEIVED BY, with the date), and the client
    (their company, "Authorized representative", CLIENT / PAYOR).
- **And:** the transaction number and reference fill themselves. Both start with 888 and the date:
  `888120326` and `888120326-1` for December 3, 2026.

## Decision

- **Numbers:** a new receipt's Transaction No. is `888` and its date as MMDDYY; its Reference is that, a dash, and the
  count of that day's receipts (`-1`, `-2`…). The form shows both, read-only, and follows the date as it changes.
  They are given again as the receipt is saved, so two receipts saved on one day never share a reference. A saved
  receipt keeps its numbers, even if its date is changed.
- **Pending particulars:** a line's amount is typed as a figure or as the word Pending. A pending line keeps its place,
  is saved with `pending: true` and an amount of 0, prints PENDING, and is left out of the total and of the amounts
  the form remembers (0053). A receipt still needs one particular that was paid.
- **The client's signature:** the receipt keeps `clientRep` (who signs for the client, optional) and `clientPosition`
  (as what; "Authorized representative" to start, then the last receipt's). The block prints the client's company, or
  the payor with none, then those two, over CLIENT / PAYOR. A payor who paid before brings their representative.
- **The receiver's block** prints the company's name, then the receiver and their position when picked, over
  RECEIVED BY, with the date received under it, and the receiver's e-signature when ticked (0060, 0061).
- The kit's `LineEditor` takes an `amountPlaceholder`, so the receipt's empty amount reads "0.00 or Pending".

## Consequences

- **Good:** Keystone prints the receipt as the company now issues it, with nothing edited by hand afterwards.
- **Cost and limits:**
  - Receipts saved before keep the transaction number and reference typed on them.
  - The transaction number is the same for a day's receipts; the reference tells them apart.
