# Company Details

What each new voucher, statement, ID and certificate starts from. The company itself, its name, address and contacts, is built in
(core's `COMPANY`, docs/adr/0023) and isn't typed here. A page of Settings, under Company (docs/adr/0018,
0081).

## Owns
- `src/rules.ts`: changing what documents start from. Tested in `test/rules.test.ts`.
  - **Saving** keeps each line with single spaces; payment instructions and the closing note keep their lines. Days
    to pay (0–365) and years an ID is valid (0–10) are whole numbers, blank for not set; a refusal names the field
    it is about, which the form marks.
  - **Signed in, only a CEO saves them;** staff see them read-only. firestore.rules hold the same: in the cloud the
    details are one document, `keystone/apg/company/details`, that only a CEO writes. Where nobody signs in (the
    records on one computer), whoever uses it may.
- `src/index.tsx`: the screen. One form in three cards, saved together: check vouchers (prepared, audited and approved by), billing
  statements (payment instructions, penalty, days to pay; the closing note a new statement once started with is
  no longer offered, since a statement's notes start blank and print only when typed, and one kept still saves as it was) and employee IDs (signatory, years valid).
- `src/Signatures.tsx`: **Signatures** under the form (docs/adr/0038). The CEO picks whose signature it is and uploads
  a scan or photo (scaled to fit 480 × 160, its paper made see-through) or draws it in a box; `setSignature` keeps it
  in `state.company.signatures` by the name in capitals, and replaces or removes it, each a log line. Every voucher,
  statement and request then prints it above the name of whoever signs. Saving the form keeps them. A signature is kept
  trimmed to its ink (kit's `trimSignature`), so every one is drawn the same size; `resizeSignature` keeps a size for
  one signatory (`state.company.signatureSizes`, half to twice the standard height) and `moveSignature` a place about
  its line (`state.company.signatureOffsets`), by any member, staff too: in the cloud they are a document of their own
  (`company/layout`) beside the details only the CEO writes (docs/adr/0045).
  - **The Keystone account each signature is linked to** (docs/adr/0058), signed in to the cloud: the CEO picks it from
    every account (the `accounts` service's `list` and `linkSignatory`); one account to a signature, so linking another
    unlinks the first. That person's papers are then signed with the signature's name. Staff see the link and cannot
    change it. `linkRefusal` and `signatureLinked` check and log it.
- The data itself is the kernel's: `state.company` (`CompanyDetails` in core), read everywhere with `companyOf`, which
  gives the built-in company and "" (or 0) for anything not filled in.

## Contributes
- **Activity:** log tag `CO` (filter "Company Details"): each save, and each signature added, replaced, removed or resized, and linked to an account or unlinked.

## Provides
`company.signature-sizes` (`SERVICES.signatureSizes`, typed `SignatureSizes` in core): whether whoever is signed in may
resize signatures (anyone), and resizing or moving one. The kit's signature on a paper uses it for its
resize handle; without this module a signature is drawn at the standard size and cannot be resized.

## Needs
Nothing. Vouchers, Billing, ID Maker and Payroll read the details through core, not through this module. With the
platform's `accounts` service (a build that keeps its records in the cloud), it links accounts to signatures; without
it, the signatures are listed with no accounts.

## Removing it
The screen and its log filter disappear. What was saved stays in `state.company` (and the cloud's
`company/details`), and every document keeps printing it and the built-in company; it can no longer be changed in
Keystone.
