# Bank Accounts

The company's bank accounts: the ones it pays checks from and asks clients to pay into. A page of Settings,
under Company (docs/adr/0081).

## Owns
- `src/rules.ts`: the accounts and their rules, and the service it offers. Tested in `test/rules.test.ts`.
  - **An account** is `{ id, bank, branch, name, number }`: `B-001`, `BPI`, an optional branch, the account name as
    the bank holds it, and the number as it is printed (`4011 0258 68`). Numbers run `B-001`, `B-002`, … from the
    highest in use.
  - **Adding or editing** needs the bank, the account name and the account number. A number already in use is
    refused, naming the account that has it; numbers are compared by their letters and digits, so `4011-0258-68` is
    `4011 0258 68`. Each refusal names the field it is about (`bank`, `name`, `number`), which the dialog marks.
  - **Removing** asks first. Statements already issued keep the payment instructions written on them.
- `src/index.tsx`: the screen. A register of the accounts; **Add account** opens a dialog (Bank, Branch, Account name,
  Account number), a row opens it for editing, and the row menu has Edit… and Remove…. The boxes to tick come
  out with **Select**.
- Its data: `state.ext.banks` = `{ accounts: [{ id, bank, branch, name, number }] }`. **Until any account is saved
  there are none:** no account is built in (docs/adr/0018). Vouchers then name no bank, and both a voucher's Bank and
  Billing's Pay into offer to add one under Others….

## Contributes
- **Activity:** log tag `BANK` (filter "Bank Accounts"): each account added, edited and removed.

## Provides
`banks.bank-accounts` (`SERVICES.bankAccounts`, typed `BankAccounts` in core): `accounts(state)`, the accounts
in the order they were added, `label(account)`, how one is named in a list ("BPI · 4011 0258 68"), and `add` and
`remove`, which keep and remove an account by the same rules and log lines as the screen. Billing's **Pay into** and
Check Vouchers' **Bank** both list them through kit's `BankAccountPicker`, add one typed under **Others…**, and remove
the one picked: Pay into writes the account into a statement's payment instructions, Bank names the account a check is
drawn on.

## Needs
Nothing.

## Removing it
The screen, its log filter and the bank-accounts service disappear. Billing Statements then has no **Pay into**; its
payment instructions are typed as before, and every statement keeps the text it was saved with. Check Vouchers has no
**Bank** field, and every voucher keeps the bank it was saved with. Saved accounts stay
in `state.json` under `ext.banks`, and putting the module back finds them there.
