# 0065. A request for funds names its payee by typing, prints for a check too, and prints only for its requester and the CEO

Status: Accepted · Date: 2026-12-10

## Context

- **The payee was a pick from the directory.** A request for funds paid by check (0011) chose its payee from a list of
  the directory's vendors, clients and employees. With nobody in the directory yet, or a payee who is not in it, the
  list was empty and the request could not be filed. Check Vouchers had already moved to typed payees; Requests for
  Funds had not.
- **Only a transfer had a paper.** Choosing Check took the paper away from the form: there was nothing to preview,
  print or save as a PDF, though a check is approved and signed for the same way.
- **Anyone could print an approved request.** Every member reads every request (0051), and the Print and Export PDF
  buttons showed for every member who opened an approved transfer, not only for its requester and the CEO, as the
  module's README said they would.

## Decision

- **The payee is typed.** The form's Payee is a text field that offers the directory's payees and the person's own
  earlier payees. A name that is someone's in the directory, whatever its capitals or spacing, is kept as that
  record's code, so the record is kept (`refersTo`) and the voucher brings its address. Anyone else is kept by name.
  A blank payee is refused, naming the field. Requests saved with a code read as before.
- **`vouchers.drafts` takes a name as well as a code.** `VoucherRequest.payee` is a directory code, whose record
  brings the name and address, or a name as typed, kept in capitals as a voucher typed on Check Vouchers is, with the
  address and TIN of the payee's last voucher when they were paid before. It refuses only a blank payee.
- **A check prints too.** The paper a request prints is the fund transfer request for a transfer (0021), and the
  same page titled *Request for Funds* for a check, with **Pay by check to** and the payee where the account would be.
  Its PDF is saved as `RF-… request for funds.pdf`. The CEO's approval of a check opens the request, as a transfer's does.
- **Who prints.** `printRefusal` in the module's rules: a request's paper prints, and saves as a PDF, once the CEO
  approves it, paid or not, and then only for the CEO and the member who filed it. Everyone else reads the request and
  sees the paper, with the sentence that says who prints it. A request still waiting, declined or withdrawn prints
  for nobody; its paper says it is not approved.

## Consequences

- A request can be filed for a payee not in the directory, and its approval drafts the voucher by name, with no
  address until accounting types one.
- `npm run check` and the end-to-end suites test both: `e2e/modules/funds.e2e.ts` types a payee in and out of the
  directory and sees a check's paper; `e2e/cloud/funds.e2e.ts` has the requester save an approved check's paper and
  another member find no Print or Export PDF.
- The printing rule lives in the screen's buttons, not in `firestore.rules`: a member who reads a request could still
  copy what it says. The paper is what accounting pays on, and only its requester and the CEO hand it over.
