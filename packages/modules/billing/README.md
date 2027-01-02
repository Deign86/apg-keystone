# Billing Statements

## Owns
- **Repeated details** (docs/adr/0053): typing a client billed before, in the directory or not, brings their address, TIN,
  Attention and mode of payment from their last statement into the fields still blank (and its VAT and EWT for one not
  in the directory); Bill to, Attention, Mode of payment and the charges offer what was typed before, a charge typed
  again brings its quantity and unit price, and Notes shows earlier notes to put back with a tap.
- **Clients billed every month** (docs/adr/0098): **Bill every month** on the form, or in a saved statement's menu, with the day the
  contract ends (blank: until stopped; none is due after it). Once the next month's date comes, its statement is filled in from the last one
  (`nextMonthDraft`: the months its charges and Notes name moved on by `src/months.ts`, dated the 27th and due the 1st after it, the next number) and waits
  under **Ready to send**; nothing is saved until it is sent. `src/monthly.ts` works out who is billed so from the
  statements themselves (`Statement.repeat`); `src/MonthlyClients.tsx` is the **Monthly clients** tab, which fills a month in early, changes the
  contract end, skips a month or stops. Tested in `test/monthly.test.ts`.
- **Proof of payment** (docs/adr/0110): **Mark paid…** asks for the date paid, the amount received (with why, when it is less than billed), the
  method and the proof, a PDF, JPG or PNG. **Proof of payment…** keeps one without changing the status, on a paid or overdue statement too. An open
  statement shows what was received and opens each proof. Rules in `src/payment.ts`, tested in `test/payment.test.ts`; the dialog and what a statement
  shows are `src/PaymentSheet.tsx`. The files are under `files/billing/`, open only to the roles billing opens for.
- `src/index.tsx`: three tabs, **Statements issued** (shown first, with the count), **Monthly clients** and **Statement entry** (the form
  beside the statement it prints; the tab names the statement open in it, or New). Opening a statement, New statement,
  and Overview's and Home's actions show the entry tab; which tab is shown is kept with the drafts (`billing.view`). The
  register opens on three totals (overdue, due within 7 days, billed this month: `statementStages`). Its rows (Mark paid, sent or overdue; void asks first), the form, editing in place while Sent, Print, and Export PDF.
  **Bill to** is typed as it prints; typing a directory client's name brings its VAT, EWT and Attention, and its TIN
  when the record has one, and any other name leaves them to be set by hand. Its **Address** is typed too (blank, it takes
  the one last billed, or else the directory's), kept only when typed and printed as **Address** under Bill to (a dash when none is typed); its **TIN** is
  kept only when there is one, and printed as **TIN** under the address. **Prepared by** starts as whoever is signed in,
  **Checked by** and **Approved by** as the last statement's (Company Details' before the first). Each signatory has a
  position under their name (**Preparer's position**, **Checker's position**, **Approver's position**), kept only when
  typed, printed under the name, and started from the last statement's.
- `src/StatementPaper.tsx`: the printed statement, laid out as the company's Billing Statement under every paper's
  letterhead (kit's `Letterhead`: the title across the top, the Group of Companies logo with the address beside it, the
  number and date): Bill to, Address, TIN and Attention (a dash for one not filled in), the invoice box (number, invoice and
  due dates, and **Mode of payment**: typed on the form under the dates, kept only when typed, a dash when none is), Qty · Description · Unit price · Amount, then the totals box: Subtotal, VAT (12%), Less: EWT (2% or 5%)
  and the total amount due; VAT shows a dash where it does not apply, and the EWT line shows only when EWT is withheld
  (docs/adr/0045). Then payment instructions, the
  **Penalty** line (the statement's own, `penalty`, started from Company Details' penalty; one saved before it kept one
  prints Company Details'), **Notes** (optional: a new statement starts with none, and the paper has no Notes until
  something is typed in them) and who signs, each with the signature Company Details keeps for them (docs/adr/0038).
  It prints once, on a whole upright A4 page (the kit's `Sheet`), not twice on a sheet cut in two as the check voucher
  does.
- `src/rules.ts`: its rules (totals with VAT and EWT, numbering, the client typed or from the directory,
  `recordPayment`, overdue on open, the account the payment instructions name) and what it contributes. A refused save
  names the fields it is about (`client`, `due`, each charge's `lines.<i>.qty`…), which the form marks and focuses
  (docs/adr/0044). Tested in `test/rules.test.ts`.
- **EWT** is 2% (services) or 5% (rentals and professional fees), picked under **EWT rate** once withholding is ticked
  and kept on the statement as `ewtRate`; a new statement starts at 2%. A statement saved before it kept its rate
  withheld 5% and still does, so its amount due never changes.
- **Pay into**, when Bank Accounts is installed: kit's `BankAccountPicker`, the same list as a check voucher's Bank. It
  shows the account the payment instructions name; picking one rewrites their Bank, Account Name and Account Number
  lines (`payInto`) and keeps the rest of the text. **Others…** adds an account to Bank Accounts and picks it;
  **Remove…** takes the picked one off. A new statement pays into the account the last statement named, else the one
  Company Details' instructions name, else the first kept. Tested with and without the service in
  `test/pay-into.test.tsx`.

**Invoice numbers** are 888 and the statement's date as month, day and year, with no dash: `888112426`. A second
statement that day is `8881124262`, then `8881124263` (`nextStatementNo`), with no dash either. A new statement's number follows its date as the date changes
(`withStatementDate`); one typed over it is kept unless it is taken. A saved statement can be renumbered while it can
still be changed (Sent), to a number no other statement has; the log says what it was and what it is now. Older `010100-2026` and `BS-2026-0087` numbers
stay as they are, as do numbers saved with a dash after 888 (`888-112426`) (docs/adr/0038). Older statements keep their billing period and reference;
neither is entered or printed any more.

## Contributes
- **Overview:** the "Receivables outstanding" figure (the lead), in two parts, overdue and not yet due; open statements
  in the waiting list, and monthly clients' next statements that are ready; and Statement under New.
- **Finding:** overdue money (priority 30, the most urgent), or else a monthly statement ready to send (15).
- **On open:** Sent statements past their due date become Overdue.
- **Home:** a tile.
- **Activity:** log tag `BS`.
- **Draft key:** `billing.draft`.
- **Save draft:** the form's work kept with the records as it is typed, and when the form or Keystone is left, listed
  under Drafts above the register, opened again or deleted; saving the statement for real finishes it (docs/adr/0041). A
  draft has no number: it takes the next one when it is saved.
- **Directory:** a client a statement saved before Bill to was typed names by code is kept (`refersTo`), marked `BS`; a
  new client is said to be selectable in Billing Statements (`selects`), where typing its name brings its setup.

## Provides
`billing.statement-payments` (`SERVICES.statementPayments`, typed `StatementPayments` in core): the open statements,
earliest due first, and settling one with a reported payment (a short payment is refused). The website's payment
matching uses it.

`billing.client-billing` (`SERVICES.clientBilling`, typed `ClientBilling`): everyone billed, what one client was billed and owes, and moving the end of
their monthly billing. The Directory's record of a client uses it (docs/adr/0100).

## Needs
Clients in the directory (data), for their TIN, VAT, EWT and Attention when their name is typed. Uses `banks.bank-accounts` (`SERVICES.bankAccounts`) when it is installed, for Pay
into; without it there is no Pay into, and the payment instructions are typed. Uses `receipts.issued` (`SERVICES.issuedReceipts`) to name the acknowledgement
receipt for a payment; without it, or for a role that does not open Acknowledgement Receipts, a proof is a file alone.

## Removing it
The above disappear, and so does the statement-payments service. Saved statements stay in `state.json`.
