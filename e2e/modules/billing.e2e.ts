import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { readFile } from 'node:fs/promises';
import { deafToLeaving } from '../support/force-close';
import { faintPaperText, markedPaperParts, markedPartInView, paperLayoutWithAndWithoutMark, PDF_MOST_BYTES_A_PAGE, pdfPages, tinyPaperText } from '../support/paper';
import { typeSignatory } from '../support/signatory';

// Billing Statements (packages/modules/billing). The sample data has 010097-2026 paid, 010098-2026 overdue (due Oct 10)
// and 010099-2026 sent (due Nov 5), so a new statement is 888110226. Bill to is typed; a directory client's name brings
// its setup. Novatek (C-001) is a VAT client that withholds EWT, 2% on a new statement (the sample's, saved before
// statements kept their rate, withheld 5%); Dela Cruz (C-002) is non-VAT.

test('a client billed before brings their details, notes and charges onto the next statement', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  // A client not in the directory, billed once by hand.
  await form.getByRole('combobox', 'Bill to').fill('Sunrise Bakeshop Co.');
  await form.getByRole('textbox', 'Address').fill('12 Kalayaan Ave., Makati City');
  await form.getByRole('textbox', 'TIN').fill('123-456-789-000');
  await form.getByRole('combobox', 'Attention').fill('Rosa Lim');
  await form.getByRole('combobox', 'Mode of payment').fill('Bank transfer');
  await form.getByRole('combobox', 'Line 1 description').fill('Virtual office, November 2026');
  await form.getByRole('textbox', 'Line 1 quantity').fill('1');
  await form.getByRole('textbox', 'Line 1 unit price').fill('2299');
  await form.getByRole('textbox', 'Notes').fill('Thank you for your business.');
  await form.getByRole('button', 'Save and mark as sent').tap();
  await expect(screen.getByRole('dialog', /saved and marked as sent\.$/)).toBeVisible();

  // The next statement to them fills itself (docs/adr/0053).
  const next = screen.getByRole('form', 'New statement');

  await expect(next.getByRole('group', 'Earlier entries')).toContainText('Thank you for your business.');
  await next.getByRole('combobox', 'Bill to').fill('Sunrise Bakeshop Co.');
  await expect(next.getByRole('textbox', 'Address')).toHaveValue('12 Kalayaan Ave., Makati City');
  await expect(next.getByRole('textbox', 'TIN')).toHaveValue('123-456-789-000');
  await expect(next.getByRole('combobox', 'Attention')).toHaveValue('Rosa Lim');
  await expect(next.getByRole('combobox', 'Mode of payment')).toHaveValue('Bank transfer');
  await next.getByRole('combobox', 'Line 1 description').fill('Virtual office, November 2026');
  await expect(next.getByRole('textbox', 'Line 1 unit price')).toHaveValue('2299');
  await next.getByRole('button', 'Use earlier: Thank you for your business.').tap();
  await expect(next.getByRole('textbox', 'Notes')).toHaveValue('Thank you for your business.');
});

test('issues a statement with VAT and withholding from the client', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  await expect(form.getByRole('textbox', 'Invoice No.')).toHaveValue('888110226');
  await expect(form.getByRole('combobox', 'Bill to')).toHaveValue('');
  await expect(form.getByRole('checkbox', 'Add 12% VAT')).not.toBeChecked();
  await form.getByRole('combobox', 'Bill to').fill('Novatek BPO Solutions Inc.');
  await expect(form.getByRole('combobox', 'Attention')).toHaveValue('Carlo Mendiola');
  await expect(form.getByRole('checkbox', 'Add 12% VAT')).toBeChecked();
  await expect(form.getByRole('checkbox', 'Less 2% expanded withholding tax')).toBeChecked();

  await form.getByRole('combobox', 'Line 1 description').fill('Virtual office, November');
  await form.getByRole('textbox', 'Line 1 quantity').fill('2');
  await form.getByRole('textbox', 'Line 1 unit price').fill('10000');

  // 2 × ₱10,000 = ₱20,000; VAT 12% adds ₱2,400; EWT 2% takes ₱400 off.
  await expect(form.getByText('Subtotal ₱20,000.00 · VAT ₱2,400.00 · EWT (₱400.00)')).toBeVisible();
  await expect(form.getByText('₱22,000.00')).toBeVisible();
  const paper = screen.getByRole('article', 'Billing statement 888110226');
  const totals = paper.getByRole('table', 'Totals');

  // The statement prints once, on a whole page.
  await expect(paper.getByText('Novatek BPO Solutions Inc.', { exact: true }).first()).toBeVisible();
  await expect(totals.getByRole('row', 'Subtotal ₱20,000.00').first()).toBeVisible();
  await expect(totals.getByRole('row', 'VAT (12%) ₱2,400.00').first()).toBeVisible();
  await expect(totals.getByRole('row', 'Less: EWT (2%) (₱400.00)').first()).toBeVisible();
  await expect(totals.getByRole('row', 'Total amount due ₱22,000.00').first()).toBeVisible();

  // A rental withholds 5% instead: ₱1,000 off, so ₱21,400 is due.
  await form.getByRole('combobox', 'EWT rate').tap();
  await screen.getByRole('option', '5%').tap();
  await expect(form.getByRole('checkbox', 'Less 5% expanded withholding tax')).toBeChecked();
  await expect(totals.getByRole('row', 'Less: EWT (5%) (₱1,000.00)').first()).toBeVisible();
  await expect(totals.getByRole('row', 'Total amount due ₱21,400.00').first()).toBeVisible();
  await form.getByRole('combobox', 'EWT rate').tap();
  await screen.getByRole('option', '2%').tap();

  await form.getByRole('button', 'Save and mark as sent').tap();
  // The form is blank again, numbered from the register.
  await expect(form.getByRole('textbox', 'Invoice No.')).toHaveValue('8881102262');

  await screen.getByRole('tab', /^Statements issued/).tap();
  const register = screen.getByRole('table', 'Statements issued');

  await expect(register.getByRole('row', /^888110226 Novatek BPO Solutions Inc\. Nov 2, 2026 Nov 17, 2026 ₱22,000\.00 Sent/)).toBeVisible();
});

test('a non-VAT client gets no VAT and no withholding', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  await form.getByRole('combobox', 'Bill to').fill('Dela Cruz, Maria Teresa');

  await expect(form.getByRole('checkbox', 'Add 12% VAT')).not.toBeChecked();
  await expect(form.getByRole('checkbox', 'Less 2% expanded withholding tax')).not.toBeChecked();

  await form.getByRole('combobox', 'Line 1 description').fill('Unit rental, November');
  await form.getByRole('textbox', 'Line 1 unit price').fill('45500');

  // No VAT or withholding on the form; the printed statement's totals box dashes VAT and has no EWT line at all.
  await expect(form.getByText('Subtotal ₱45,500.00')).toBeVisible();
  const paper = screen.getByRole('article', 'Billing statement 888110226');

  await expect(paper.getByRole('row', 'Total amount due ₱45,500.00').first()).toBeVisible();
  await expect(paper.getByRole('row', 'VAT (12%) —').first()).toBeVisible();
  await expect(paper.getByRole('row', /^Less: EWT/)).toHaveCount(0);
  await expect(paper.getByRole('row', 'Qty Description Unit price Amount').first()).toBeVisible();
});

test('refuses an invoice number already in use and offers the next free one', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  await form.getByRole('textbox', 'Invoice No.').fill('010099-2026');
  await form.getByRole('combobox', 'Bill to').fill('Novatek BPO Solutions Inc.');
  await form.getByRole('combobox', 'Line 1 description').fill('Virtual office, November');
  await form.getByRole('textbox', 'Line 1 unit price').fill('10000');
  await form.getByRole('button', 'Save and mark as sent').tap();

  await expect(form.getByRole('alert')).toHaveText('Invoice No. 010099-2026 is already used. The next free one is 888110226.');
});

test('refuses a statement with no charges', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  await form.getByRole('button', 'Save and mark as sent').tap();

  await expect(form.getByRole('alert')).toHaveText('Add at least one charge with an amount.');
  // The first charge's unit price is marked and has the focus, and typing in it clears the mark.
  const price = form.getByRole('textbox', 'Line 1 unit price');

  await expect(price).toHaveAttribute('aria-invalid', 'true');
  await expect(price).toBeFocused();
  await price.fill('10000');
  await expect(price).not.toHaveAttribute('aria-invalid', 'true');
});

test('marks a statement paid, and the outstanding total drops', async ({ app, screen }) => {
  await app.open('/#billing');
  await expect(screen.getByText('₱677,627.50 outstanding on 2 statements, 1 overdue.')).toBeVisible();
  // The register opens on what is late, what is due within a week and what was billed this month.
  await expect(screen.getByRole('definition')).toHaveText(['₱91,000.00', '1 statement', '₱586,627.50', '1 statement', '₱0.00', '0 statements']);
  const row = screen.getByRole('table', 'Statements issued').getByRole('row', /^010099-2026 /);

  await row.getByRole('button', 'Actions for 010099-2026').tap();
  await screen.getByRole('menuitem', 'Mark paid…').tap();
  await screen.getByRole('dialog', /^Mark .* paid$/).getByRole('button', 'Mark paid').tap();

  await expect(row.getByRole('cell', 'Paid')).toBeVisible();
  await expect(screen.getByText('₱91,000.00 outstanding on 1 statement, 1 overdue.')).toBeVisible();
});

test('marks an overdue statement paid with its proof, which opens from the statement, and a second proof is added after', async ({ app, screen, browser }) => {
  await app.open('/#billing');
  const register = screen.getByRole('table', 'Statements issued');

  await register.getByRole('button', 'Actions for 010098-2026').tap();
  await screen.getByRole('menuitem', 'Mark paid…').tap();
  const asked = screen.getByRole('dialog', 'Mark 010098-2026 paid');

  // It starts as the whole amount, paid today.
  await expect(asked.getByText('₱91,000.00 billed to Dela Cruz, Maria Teresa, due Oct 10, 2026.')).toBeVisible();
  await expect(asked.getByRole('textbox', 'Date paid')).toHaveValue('2026-11-02');
  await expect(asked.getByRole('textbox', 'Amount received')).toHaveValue('91000.00');
  await expect(asked.getByRole('combobox', 'Why less than billed')).toHaveCount(0);

  await asked.getByRole('textbox', 'Date paid').fill('2026-10-09');
  await asked.getByRole('textbox', 'Amount received').fill('86,450');
  await asked.getByRole('combobox', 'Method').fill('Bank transfer');
  await asked.getByRole('button', 'Choose proof of payment…').setInputFiles('e2e/support/fixtures/medical-certificate.pdf');
  await expect(asked.getByText('medical-certificate.pdf')).toBeVisible();
  await asked.getByRole('button', 'Mark paid').tap();
  await expect(asked.getByRole('alert')).toHaveText('₱86,450.00 is ₱4,550.00 less than billed. Say why.');
  await expect(asked.getByRole('combobox', 'Why less than billed')).toHaveAttribute('aria-invalid', 'true');
  await asked.getByRole('combobox', 'Why less than billed').fill('Withholding tax');
  await asked.getByRole('button', 'Mark paid').tap();
  await expect(asked).toBeHidden();
  await expect(register.getByRole('row', /^010098-2026 /).getByRole('cell', 'Paid')).toBeVisible();
  await expect(screen.getByText('₱586,627.50 outstanding on 1 statement, 0 overdue.')).toBeVisible();

  // After a reload the statement is still locked, says what was paid, and opens the proof.
  await app.open('/?again#billing');
  await register.getByRole('cell', '010098-2026').tap();
  const form = screen.getByRole('form', 'Editing 010098-2026');
  const proof = form.getByRole('region', 'Proof of payment');

  await expect(form.getByText('010098-2026 is paid and can no longer be changed. Save it as a new statement instead.')).toBeVisible();
  await expect(proof).toContainText('₱86,450.00 received on Oct 9, 2026 (Bank transfer). ₱4,550.00 less than billed: Withholding tax.');
  await expect(proof.getByRole('button', 'Mark paid…')).toHaveCount(0);
  await expect(proof.getByRole('button', 'Open medical-certificate.pdf')).toBeVisible();
  expect(await browser.evaluate(`new Promise((done) => {
    const open = window.open;
    window.open = () => ({ location: { set href(url) { window.open = open; fetch(url).then((r) => r.text()).then((t) => done(t.slice(0, 5))); } }, close() {} });
    document.querySelector('[aria-label="Open medical-certificate.pdf"]').click();
  })`)).toBe('%PDF-');

  // A picture is added beside it, and the first is removed.
  await proof.getByRole('button', 'Change or add proof…').tap();
  const more = screen.getByRole('dialog', 'Proof of payment for 010098-2026');

  await expect(more.getByRole('textbox', 'Amount received')).toHaveValue('86450.00');
  await more.getByRole('button', 'Choose proof of payment…').setInputFiles('shared/logo.png');
  await more.getByRole('button', 'Save').tap();
  await expect(proof.getByRole('list', 'Proofs of payment').getByRole('listitem')).toHaveCount(2);
  await proof.getByRole('button', 'Remove medical-certificate.pdf').tap();
  const sure = screen.getByRole('alertdialog', 'Remove this proof of payment?');

  await expect(sure).toContainText('medical-certificate.pdf is deleted with it. 010098-2026 stays paid.');
  await sure.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await sure.getByRole('button', 'Remove proof').tap();
  await expect(proof.getByRole('list', 'Proofs of payment').getByRole('listitem')).toHaveCount(1);
  await expect(proof.getByRole('button', 'Open logo.png')).toBeVisible();

  await app.open('/#activity');
  await expect(screen.getByRole('region', 'Entries')).toContainText('010098-2026 from Dela Cruz, Maria Teresa marked paid (₱86,450.00 on Oct 9, 2026, ₱4,550.00 less than billed), with proof of payment.');
});

test('keeps a proof on an overdue statement without marking it paid, and refuses one with no file or a file of another kind', async ({ app, screen }) => {
  await app.open('/#billing');
  const register = screen.getByRole('table', 'Statements issued');

  await register.getByRole('cell', '010098-2026').tap();
  const proof = screen.getByRole('form', 'Editing 010098-2026').getByRole('region', 'Proof of payment');

  await expect(proof).toContainText('None kept yet.');
  await proof.getByRole('button', 'Add proof…').tap();
  const asked = screen.getByRole('dialog', 'Proof of payment for 010098-2026');

  await asked.getByRole('button', 'Save').tap();
  await expect(asked.getByRole('alert')).toHaveText('Choose the proof of payment to keep.');
  await asked.getByRole('button', 'Choose proof of payment…').setInputFiles('package.json');
  await asked.getByRole('button', 'Save').tap();
  await expect(screen.getByText('Choose a PDF, JPG or PNG.')).toBeVisible();
  await asked.getByRole('button', 'Choose proof of payment…').setInputFiles('shared/logo.png');
  await asked.getByRole('button', 'Save').tap();
  await expect(asked).toBeHidden();
  await expect(proof.getByRole('button', 'Open logo.png')).toBeVisible();

  await screen.getByRole('tab', /^Statements issued/).tap();
  await expect(register.getByRole('row', /^010098-2026 /).getByRole('cell', 'Overdue')).toBeVisible();
});

test('names the acknowledgement receipt issued for a payment, and opens it from the statement', async ({ app, screen }) => {
  await app.open('/#receipts');
  await screen.getByRole('tab', /^Receipt entry/).tap();
  const receipt = screen.getByRole('form', 'New receipt');

  await receipt.getByRole('combobox', 'Client / Payor name').fill('Dela Cruz, Maria Teresa');
  await receipt.getByRole('combobox', 'Line 1 description').fill('Unit rental, October');
  await receipt.getByRole('textbox', 'Line 1 amount').fill('91000');
  await receipt.getByRole('button', 'Save receipt').tap();
  await expect(screen.getByRole('dialog', 'AR-2026-0001 saved.')).toBeVisible();

  await app.open('/#billing');
  await screen.getByRole('button', 'Actions for 010098-2026').tap();
  await screen.getByRole('menuitem', 'Mark paid…').tap();
  const asked = screen.getByRole('dialog', 'Mark 010098-2026 paid');

  await asked.getByRole('combobox', 'Acknowledgement receipt').tap();
  await screen.getByRole('option', 'AR-2026-0001 · Dela Cruz, Maria Teresa · ₱91,000.00').tap();
  await expect(asked.getByRole('combobox', 'Method')).toHaveValue('Cash');
  await asked.getByRole('button', 'Mark paid').tap();
  await expect(asked).toBeHidden();

  await screen.getByRole('table', 'Statements issued').getByRole('cell', '010098-2026').tap();
  await screen.getByRole('button', 'Open receipt AR-2026-0001').tap();
  await expect(screen.getByRole('form', 'Editing AR-2026-0001')).toBeVisible();
});

test('asks before voiding a statement', async ({ app, screen }) => {
  await app.open('/#billing');
  const row = screen.getByRole('table', 'Statements issued').getByRole('row', /^010098-2026 /);

  await row.getByRole('button', 'Actions for 010098-2026').tap();
  await screen.getByRole('menuitem', 'Void statement…').tap();
  const confirm = screen.getByRole('alertdialog', 'Void 010098-2026?');

  await expect(confirm.getByText('₱91,000.00 billed to Dela Cruz, Maria Teresa. A void statement stays in the register and cannot be reopened.')).toBeVisible();
  await confirm.getByRole('button', 'Cancel').tap();
  await expect(confirm).toBeHidden();
  await expect(row.getByRole('cell', 'Overdue')).toBeVisible();

  await row.getByRole('button', 'Actions for 010098-2026').tap();
  await screen.getByRole('menuitem', 'Void statement…').tap();
  await confirm.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await confirm.getByRole('button', 'Void statement').tap();

  await expect(row.getByRole('cell', 'Void')).toBeVisible();
});

test('prints the company billing statement with the payment instructions', async ({ app, screen, browser }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const statement = screen.getByRole('article', 'Billing statement 888110226');

  await expect(statement).toBeVisible();
  await expect(statement.getByText('Account Number: 4011 0258 68', { exact: false }).first()).toBeVisible();
  await expect(statement.getByText('5% penalty charge will be applied to delayed monthly payments.').first()).toBeVisible();
  // Its labels included, nothing on it is smaller than 11px or fainter than 4.5:1.
  expect(await tinyPaperText(browser)).toEqual([]);
  expect(await faintPaperText(browser)).toEqual([]);
});

// Pay into lists the company's bank accounts (packages/modules/banks, through the bank-accounts service). The sample
// data has one, BPI · 4011 0258 68, which the default payment instructions name.
test('pays into the account picked under Pay into, and the saved statement keeps it', async ({ app, screen }) => {
  await app.open('/#banks');
  await screen.getByRole('button', 'Add account').tap();
  const dialog = screen.getByRole('dialog', 'Add account');

  await dialog.getByRole('textbox', 'Bank').fill('Security Bank');
  await dialog.getByRole('textbox', 'Account name').fill('Alpha Premier Group of Companies OPC');
  await dialog.getByRole('textbox', 'Account number').fill('0000 0712 3456');
  await dialog.getByRole('button', 'Add account').tap();
  await expect(screen.getByRole('dialog', 'B-002 added.')).toBeVisible();

  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');
  const payInto = form.getByRole('combobox', 'Pay into');

  await expect(payInto).toHaveText('BPI · 4011 0258 68');
  await payInto.tap();
  // The two accounts, then Others… to add one.
  await expect(screen.getByRole('option')).toHaveCount(3);
  await screen.getByRole('option', 'Security Bank · 0000 0712 3456').tap();

  // Only the account lines change; the rest of the instructions stay as they were.
  await expect(form.getByRole('textbox', 'Payment instructions')).toHaveValue([
    'Please make payment to:',
    'Bank: Security Bank',
    'Account Name: Alpha Premier Group of Companies OPC',
    'Account Number: 0000 0712 3456',
    '',
    'Kindly send proof of payment to accounting@alphapremiergroup.com',
  ].join('\n'));
  await expect(screen.getByRole('article', 'Billing statement 888110226').getByText('Account Number: 0000 0712 3456', { exact: false }).first()).toBeVisible();

  await form.getByRole('combobox', 'Bill to').fill('Novatek BPO Solutions Inc.');
  await form.getByRole('combobox', 'Line 1 description').fill('Virtual office, November');
  await form.getByRole('textbox', 'Line 1 unit price').fill('10000');
  await form.getByRole('button', 'Save and mark as sent').tap();
  await expect(screen.getByRole('dialog', '888110226 saved and marked as sent.')).toBeVisible();

  // The next statement pays into the account the last one named, as a voucher is drawn on the last voucher's bank.
  await expect(screen.getByRole('form', 'New statement').getByRole('combobox', 'Pay into')).toHaveText('Security Bank · 0000 0712 3456');
  await screen.getByRole('tab', /^Statements issued/).tap();
  await screen.getByRole('table', 'Statements issued').getByRole('cell', '888110226').tap();
  const saved = screen.getByRole('form', 'Editing 888110226');

  await expect(saved.getByRole('combobox', 'Pay into')).toHaveText('Security Bank · 0000 0712 3456');
  await expect(screen.getByRole('article', 'Billing statement 888110226').getByText('Bank: Security Bank', { exact: false }).first()).toBeVisible();
});

test('prints Bill to\'s address under the name, as typed, and keeps it with the statement', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');
  const paper = screen.getByRole('article', 'Billing statement 888110226');

  await form.getByRole('combobox', 'Bill to').fill('Springfield Properties Inc.');
  await expect(form.getByRole('textbox', 'Address')).toHaveValue('');
  await form.getByRole('textbox', 'Address').fill('12 Evergreen Terrace, Springfield, Pasig City');

  await expect(paper.getByText('Springfield Properties Inc.', { exact: true })).toBeVisible();
  // Labelled Address, on its own line under Bill to, as Attention is under it.
  await expect(paper.getByRole('term').filter({ hasText: 'Address' })).toBeVisible();
  await expect(paper.getByText('12 Evergreen Terrace, Springfield, Pasig City', { exact: true })).toBeVisible();

  await form.getByRole('combobox', 'Line 1 description').fill('Property management, November');
  await form.getByRole('textbox', 'Line 1 unit price').fill('25000');
  await form.getByRole('button', 'Save and mark as sent').tap();
  await expect(screen.getByRole('dialog', '888110226 saved and marked as sent.')).toBeVisible();
  // The next statement starts with no address.
  await expect(screen.getByRole('form', 'New statement').getByRole('textbox', 'Address')).toHaveValue('');

  await screen.getByRole('tab', /^Statements issued/).tap();
  await screen.getByRole('table', 'Statements issued').getByRole('cell', '888110226').tap();

  await expect(screen.getByRole('form', 'Editing 888110226').getByRole('textbox', 'Address')).toHaveValue('12 Evergreen Terrace, Springfield, Pasig City');
  await expect(paper.getByText('12 Evergreen Terrace, Springfield, Pasig City', { exact: true })).toBeVisible();
});

test('prints Bill to\'s TIN under the address, a directory client\'s brought with its name, and keeps it', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');
  const paper = screen.getByRole('article', 'Billing statement 888110226');

  await expect(form.getByRole('textbox', 'TIN')).toHaveValue('');
  await form.getByRole('combobox', 'Bill to').fill('Novatek BPO Solutions Inc.');
  await expect(form.getByRole('textbox', 'TIN')).toHaveValue('008-771-402-000');
  // Labelled TIN, on its own line under Address.
  await expect(paper.getByRole('term').filter({ hasText: 'TIN' })).toBeVisible();
  await expect(paper.getByText('008-771-402-000', { exact: true })).toBeVisible();
  await form.getByRole('textbox', 'TIN').fill('008-771-402-001');
  await expect(paper.getByText('008-771-402-001', { exact: true })).toBeVisible();

  await form.getByRole('combobox', 'Line 1 description').fill('Property management, November');
  await form.getByRole('textbox', 'Line 1 unit price').fill('25000');
  await form.getByRole('button', 'Save and mark as sent').tap();
  await expect(screen.getByRole('dialog', '888110226 saved and marked as sent.')).toBeVisible();
  await expect(screen.getByRole('form', 'New statement').getByRole('textbox', 'TIN')).toHaveValue('');

  await screen.getByRole('tab', /^Statements issued/).tap();
  await screen.getByRole('table', 'Statements issued').getByRole('cell', '888110226').tap();

  await expect(screen.getByRole('form', 'Editing 888110226').getByRole('textbox', 'TIN')).toHaveValue('008-771-402-001');
  await expect(paper.getByText('008-771-402-001', { exact: true })).toBeVisible();
});

test('prints the mode of payment in the invoice box, and Notes only once something is typed in them', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');
  const paper = screen.getByRole('article', 'Billing statement 888110226');
  const invoice = paper.getByRole('table', 'Invoice');

  // A new statement starts with neither: a dash in the invoice box, and no Notes on the paper.
  await expect(form.getByRole('combobox', 'Mode of payment')).toHaveValue('');
  await expect(form.getByRole('textbox', 'Notes')).toHaveValue('');
  await expect(invoice.getByRole('row', /^Mode of payment/)).toContainText('—');
  await expect(paper.getByText('Notes', { exact: true })).toBeHidden();

  await form.getByRole('combobox', 'Mode of payment').fill('Bank transfer');
  await expect(invoice.getByRole('row', /^Mode of payment/)).toContainText('BANK TRANSFER');
  await form.getByRole('textbox', 'Notes').fill('Thank you.');
  await expect(paper.getByText('Notes', { exact: true })).toBeVisible();
  await form.getByRole('textbox', 'Notes').fill('');
  await expect(paper.getByText('Notes', { exact: true })).toBeHidden();

  await form.getByRole('combobox', 'Bill to').fill('Novatek BPO Solutions Inc.');
  await form.getByRole('combobox', 'Line 1 description').fill('Property management, November');
  await form.getByRole('textbox', 'Line 1 unit price').fill('25000');
  await form.getByRole('button', 'Save and mark as sent').tap();
  await expect(screen.getByRole('dialog', '888110226 saved and marked as sent.')).toBeVisible();

  await screen.getByRole('tab', /^Statements issued/).tap();
  await screen.getByRole('table', 'Statements issued').getByRole('cell', '888110226').tap();
  await expect(screen.getByRole('form', 'Editing 888110226').getByRole('combobox', 'Mode of payment')).toHaveValue('Bank transfer');
  await expect(invoice.getByRole('row', /^Mode of payment/)).toContainText('BANK TRANSFER');
});

test('Pay into follows payment instructions typed by hand, and picking an account adds its lines', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');
  const payInto = form.getByRole('combobox', 'Pay into');
  const instructions = form.getByRole('textbox', 'Payment instructions');

  // Instructions that name no account on the list leave Pay into empty.
  await instructions.fill('Pay in cash at the front desk.');
  await expect(payInto).toHaveText('—');

  await payInto.tap();
  await screen.getByRole('option', 'BPI · 4011 0258 68').tap();

  await expect(instructions).toHaveValue('Bank: BPI\nAccount Name: Alpha Premier Group of Companies OPC\nAccount Number: 4011 0258 68\n\nPay in cash at the front desk.');
  await expect(payInto).toHaveText('BPI · 4011 0258 68');
});

test('opens a sent statement from the register and saves changes to it', async ({ app, screen }) => {
  await app.open('/#billing');
  const register = screen.getByRole('table', 'Statements issued');

  await register.getByRole('cell', '010099-2026').tap();
  await expect(screen.getByRole('dialog', '010099-2026 loaded into the form.')).toBeVisible();
  // It opens on the form's tab, which names it.
  await expect(screen.getByRole('tab', /^Statement entry/)).toHaveAttribute('aria-selected', 'true');
  await expect(screen.getByRole('tab', /^Statement entry/)).toHaveText(/010099-2026/);
  const form = screen.getByRole('form', 'Editing 010099-2026');

  await expect(form.getByRole('textbox', 'Invoice No.')).toHaveValue('010099-2026');
  await expect(form.getByRole('combobox', 'Bill to')).toHaveValue('Harbor Point Logistics Corp.');
  await form.getByRole('textbox', 'Due date').fill('2026-11-10');
  await form.getByRole('button', 'Save changes').tap();

  await expect(screen.getByRole('dialog', '010099-2026 updated.')).toBeVisible();
  await screen.getByRole('tab', /^Statements issued/).tap();
  await expect(register.getByRole('row', /^010099-2026 Harbor Point Logistics Corp\. Oct 25, 2026 Nov 10, 2026 ₱586,627\.50 Sent/)).toBeVisible();
  await expect(register.getByRole('row')).toHaveCount(4);
  await screen.getByRole('tab', /^Statement entry/).tap();
  await expect(screen.getByRole('form', 'New statement').getByRole('textbox', 'Invoice No.')).toHaveValue('888110226');

  // A saved statement's Invoice No. can be changed too, but not to another statement's.
  await screen.getByRole('tab', /^Statements issued/).tap();
  await register.getByRole('cell', '010099-2026').tap();
  const renumber = screen.getByRole('form', 'Editing 010099-2026');

  await renumber.getByRole('textbox', 'Invoice No.').fill('010098-2026');
  await renumber.getByRole('button', 'Save changes').tap();
  await expect(renumber.getByRole('alert')).toHaveText('Invoice No. 010098-2026 is already used by another statement.');
  await expect(renumber.getByRole('textbox', 'Invoice No.')).toHaveAttribute('aria-invalid', 'true');
  await renumber.getByRole('textbox', 'Invoice No.').fill('010199-2026');
  await expect(screen.getByRole('article', /^Billing statement /)).toContainText('010199-2026');
  await renumber.getByRole('button', 'Save changes').tap();
  await expect(screen.getByRole('dialog', '010099-2026 is now 010199-2026.')).toBeVisible();
  await screen.getByRole('tab', /^Statements issued/).tap();
  await expect(register.getByRole('row', /^010199-2026 Harbor Point Logistics Corp\. /)).toBeVisible();
  await expect(register.getByRole('cell', '010099-2026')).toHaveCount(0);
  await screen.getByRole('tab', /^Statement entry/).tap();
  await expect(screen.getByRole('form', 'New statement')).toBeVisible();

  await app.open('/#overview');
  await expect(screen.getByRole('region', 'Waiting on you').getByRole('button', '010199-2026 Harbor Point Logistics Corp. · due Nov 10, 2026 ₱586,627.50 Sent')).toBeVisible();

  await app.open('/#activity');
  await expect(screen.getByRole('region', 'Entries').getByRole('listitem').first()).toContainText('010099-2026 for Harbor Point Logistics Corp. edited, now 010199-2026 (₱586,627.50 due Nov 10, 2026).');
});

test('will not change an overdue statement, and saves the edit as a new statement instead', async ({ app, screen }) => {
  await app.open('/#billing');
  const register = screen.getByRole('table', 'Statements issued');

  await register.getByRole('cell', '010098-2026').tap();
  const form = screen.getByRole('form', 'Editing 010098-2026');

  await form.getByRole('textbox', 'Invoice date').fill('2026-11-02');
  await form.getByRole('textbox', 'Due date').fill('2026-11-17');
  // It says so before anything is typed, and offers no Save changes.
  await expect(form.getByText('010098-2026 is overdue and can no longer be changed. Save it as a new statement instead.')).toBeVisible();
  await expect(form.getByRole('button', 'Save changes')).toBeHidden();

  await form.getByRole('button', 'Save as new').tap();

  // It keeps the statement's date, Oct 1, so it is numbered for that day.
  await expect(screen.getByRole('dialog', '888100126 saved and marked as sent.')).toBeVisible();
  await screen.getByRole('tab', /^Statements issued/).tap();
  await expect(register.getByRole('row', /^888100126 Dela Cruz, Maria Teresa Nov 2, 2026 Nov 17, 2026 ₱91,000\.00 Sent/)).toBeVisible();
  await expect(register.getByRole('row', /^010098-2026 Dela Cruz, Maria Teresa Oct 1, 2026 Oct 10, 2026 ₱91,000\.00 Overdue/)).toBeVisible();
  await expect(screen.getByText('₱768,627.50 outstanding on 3 statements, 1 overdue.')).toBeVisible();
});

test('refuses a charge with no quantity, and a due date before the invoice date', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  await form.getByRole('combobox', 'Bill to').fill('Novatek BPO Solutions Inc.');
  await form.getByRole('combobox', 'Line 1 description').fill('Virtual office, November');
  await form.getByRole('textbox', 'Line 1 quantity').fill('0');
  await form.getByRole('textbox', 'Line 1 unit price').fill('10000');
  await form.getByRole('button', 'Save and mark as sent').tap();

  await expect(form.getByRole('alert')).toHaveText('Enter a quantity above zero on every charge.');
  await expect(form.getByRole('textbox', 'Line 1 quantity')).toHaveAttribute('aria-invalid', 'true');
  await expect(form.getByRole('textbox', 'Line 1 quantity')).toBeFocused();

  await form.getByRole('textbox', 'Line 1 quantity').fill('1');
  await expect(form.getByRole('textbox', 'Line 1 quantity')).not.toHaveAttribute('aria-invalid', 'true');
  await form.getByRole('textbox', 'Due date').fill('2026-11-01');
  await form.getByRole('button', 'Save and mark as sent').tap();

  await expect(form.getByRole('alert')).toHaveText('The due date is before the invoice date.');
  await expect(form.getByRole('textbox', 'Due date')).toHaveAttribute('aria-invalid', 'true');
  await expect(form.getByRole('textbox', 'Due date')).toBeFocused();
  await form.getByRole('textbox', 'Due date').fill('2026-12-01');
  await expect(form.getByRole('textbox', 'Due date')).not.toHaveAttribute('aria-invalid', 'true');
  await screen.getByRole('tab', /^Statements issued/).tap();
  await expect(screen.getByRole('table', 'Statements issued').getByRole('row', /^888110226 /)).toBeHidden();
});

test('marks a statement overdue and back to sent from its row menu, and Overview follows', async ({ app, screen }) => {
  await app.open('/#billing');
  const row = screen.getByRole('table', 'Statements issued').getByRole('row', /^010099-2026 /);

  await row.getByRole('button', 'Actions for 010099-2026').tap();
  await screen.getByRole('menuitem', 'Mark overdue').tap();

  await expect(screen.getByRole('dialog', '010099-2026 marked overdue.')).toBeVisible();
  await expect(row.getByRole('cell', 'Overdue')).toBeVisible();
  await expect(screen.getByText('₱677,627.50 outstanding on 2 statements, 2 overdue.')).toBeVisible();

  // The larger of the two overdue statements is the one Overview names.
  await app.open('/#overview');
  await expect(screen.getByText('₱586,627.50 from Harbor Point Logistics Corp. has been overdue since Nov 5, 2026. One of 2 overdue statements.')).toBeVisible();

  await app.open('/#billing');
  await row.getByRole('button', 'Actions for 010099-2026').tap();
  await screen.getByRole('menuitem', 'Mark sent').tap();

  await expect(screen.getByRole('dialog', '010099-2026 marked sent.')).toBeVisible();
  await expect(row.getByRole('cell', 'Sent')).toBeVisible();
  await expect(screen.getByText('₱677,627.50 outstanding on 2 statements, 1 overdue.')).toBeVisible();

  await app.open('/#overview');
  await expect(screen.getByText('₱91,000.00 from Dela Cruz, Maria Teresa has been overdue since Oct 10, 2026.')).toBeVisible();
});

test('unticking VAT or withholding by hand changes the totals', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');
  const paper = screen.getByRole('article', 'Billing statement 888110226');

  await form.getByRole('combobox', 'Bill to').fill('Novatek BPO Solutions Inc.');
  await form.getByRole('combobox', 'Line 1 description').fill('Virtual office, November');
  await form.getByRole('textbox', 'Line 1 unit price').fill('10000');
  await expect(form.getByText('Subtotal ₱10,000.00 · VAT ₱1,200.00 · EWT (₱200.00)')).toBeVisible();
  await expect(form.getByText('₱11,000.00')).toBeVisible();

  await form.getByRole('checkbox', 'Less 2% expanded withholding tax').tap();

  await expect(form.getByText('Subtotal ₱10,000.00 · VAT ₱1,200.00')).toBeVisible();
  await expect(form.getByText('₱11,200.00')).toBeVisible();
  await expect(paper.getByRole('row', 'Total amount due ₱11,200.00').first()).toBeVisible();

  await form.getByRole('checkbox', 'Add 12% VAT').tap();

  await expect(form.getByText('Subtotal ₱10,000.00')).toBeVisible();
  await expect(form.getByText('₱10,000.00')).toBeVisible();
  await expect(paper.getByRole('row', 'Total amount due ₱10,000.00').first()).toBeVisible();

  await form.getByRole('button', 'Save and mark as sent').tap();
  await screen.getByRole('tab', /^Statements issued/).tap();
  await expect(screen.getByRole('table', 'Statements issued').getByRole('row', /^888110226 Novatek BPO Solutions Inc\. Nov 2, 2026 Nov 17, 2026 ₱10,000\.00 Sent/)).toBeVisible();
});

// Keystone marks statements overdue when it opens (the module's onOpen), not while it runs.
test('a statement past its due date turns overdue the next time Keystone opens', async ({ app, screen, browser }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  await form.getByRole('combobox', 'Bill to').fill('Novatek BPO Solutions Inc.');
  await form.getByRole('combobox', 'Line 1 description').fill('Virtual office, October');
  await form.getByRole('textbox', 'Line 1 unit price').fill('10000');
  await form.getByRole('textbox', 'Invoice date').fill('2026-10-01');
  await form.getByRole('textbox', 'Due date').fill('2026-10-20');
  await form.getByRole('button', 'Save and mark as sent').tap();
  await screen.getByRole('tab', /^Statements issued/).tap();
  const row = screen.getByRole('table', 'Statements issued').getByRole('row', /^888110226 /);

  await expect(row).toHaveAccessibleName(/^888110226 Novatek BPO Solutions Inc\. Oct 1, 2026 Oct 20, 2026 ₱11,000\.00 Sent/);

  await browser.reload();

  await expect(row.getByRole('cell', 'Overdue')).toBeVisible();
  await expect(screen.getByText('₱688,627.50 outstanding on 3 statements, 2 overdue.')).toBeVisible();

  await app.open('/#overview');
  await expect(screen.getByText('₱91,000.00 from Dela Cruz, Maria Teresa has been overdue since Oct 10, 2026. One of 2 overdue statements.')).toBeVisible();

  await app.open('/#activity');
  await expect(screen.getByRole('region', 'Entries').getByRole('listitem').first()).toContainText('888110226 marked overdue.');
});

test('paying the overdue statement moves Home and Overview on to the voucher waiting for approval', async ({ app, screen }) => {
  await app.open('/#billing');
  const row = screen.getByRole('table', 'Statements issued').getByRole('row', /^010098-2026 /);

  await row.getByRole('button', 'Actions for 010098-2026').tap();
  await screen.getByRole('menuitem', 'Mark paid…').tap();
  await screen.getByRole('dialog', /^Mark .* paid$/).getByRole('button', 'Mark paid').tap();
  await expect(screen.getByRole('dialog', '010098-2026 marked paid.')).toBeVisible();
  await expect(row.getByRole('cell', 'Paid')).toBeVisible();

  await app.open('/#overview');
  await expect(screen.getByText('1 voucher worth ₱35,000.00 waits for approval.')).toBeVisible();
  await app.open('/');
  await expect(screen.getByRole('button', /^Billing Statements Outstanding ₱586,627\.50$/)).toBeVisible();

  await app.open('/#overview');
  const waiting = screen.getByRole('region', 'Waiting on you');

  await expect(screen.getByText('1 voucher worth ₱35,000.00 waits for approval.')).toBeVisible();
  await expect(screen.getByRole('region', 'Receivables outstanding').getByText('1 statement open · 0 overdue')).toBeVisible();
  // The sample's three waiting items (a voucher and two statements; the ID card waited in the ID Maker, which is no
  // longer installed, docs/adr/0046) less the one paid.
  await expect(waiting.getByRole('listitem')).toHaveCount(2);
  await expect(waiting.getByRole('button', /^010098-2026 /)).toBeHidden();
});

test('exports the statement as a PDF named after its number', async ({ app, screen, browser }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  await form.getByRole('combobox', 'Line 1 description').fill('Virtual office, November');
  await form.getByRole('textbox', 'Line 1 unit price').fill('10000');

  // The toast shows for 3.2 s and the download can finish later, so it is read while the download is awaited. Drawing
  // the statement into a PDF takes several seconds on a busy machine.
  const file = await browser.waitForDownload(async () => {
    await form.getByRole('button', 'Export PDF').tap();
    await expect(screen.getByRole('dialog', 'Saved 888110226.pdf.')).toBeVisible({ timeout: 20_000 });
  });

  expect(file.suggestedFilename).toBe('888110226.pdf');
  const pdf = await readFile(file.absolutePath);

  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  // Drawn at print resolution and compressed: a few hundred kilobytes a page, not the tens of megabytes of raw pixels.
  expect(pdf.length).toBeLessThan(PDF_MOST_BYTES_A_PAGE);
});

test('exports a statement with many charges onto as many A4 pages as it takes', async ({ app, screen, browser }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  for (let i = 1; i <= 30; i++) {
    if (i > 1) await form.getByRole('button', 'Add line').tap();
    await form.getByRole('combobox', `Line ${i} description`).fill(`Virtual office service, unit ${i}, November`);
    await form.getByRole('textbox', `Line ${i} unit price`).fill(String(1000 + i * 37.5));
  }

  const file = await browser.waitForDownload(async () => {
    await form.getByRole('button', 'Export PDF').tap();
    await expect(screen.getByRole('dialog', 'Saved 888110226.pdf.')).toBeVisible({ timeout: 30_000 });
  });

  const pdf = await readFile(file.absolutePath);
  const pages = pdfPages(pdf);

  // Thirty charges, the totals, the payment instructions and the signatures run past one page: each page an upright A4.
  expect(pages.length).toBeGreaterThanOrEqual(2);
  expect(pages.every((p) => Math.abs(p.w - 595.28) < 0.1 && Math.abs(p.h - 841.89) < 0.1)).toBe(true);
  expect(pdf.length).toBeLessThan(PDF_MOST_BYTES_A_PAGE * pages.length);
});

test('logs each statement sent, paid and voided, under the Billing filter', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');
  const register = screen.getByRole('table', 'Statements issued');

  await form.getByRole('combobox', 'Bill to').fill('Novatek BPO Solutions Inc.');
  await form.getByRole('combobox', 'Line 1 description').fill('Virtual office, November');
  await form.getByRole('textbox', 'Line 1 quantity').fill('2');
  await form.getByRole('textbox', 'Line 1 unit price').fill('10000');
  await form.getByRole('button', 'Save and mark as sent').tap();
  await expect(screen.getByRole('dialog', '888110226 saved and marked as sent.')).toBeVisible();
  await screen.getByRole('tab', /^Statements issued/).tap();

  await register.getByRole('button', 'Actions for 010099-2026').tap();
  await screen.getByRole('menuitem', 'Mark paid…').tap();
  await screen.getByRole('dialog', /^Mark .* paid$/).getByRole('button', 'Mark paid').tap();
  await expect(register.getByRole('row', /^010099-2026 /).getByRole('cell', 'Paid')).toBeVisible();

  await register.getByRole('button', 'Actions for 010098-2026').tap();
  await screen.getByRole('menuitem', 'Void statement…').tap();
  await screen.getByRole('alertdialog', 'Void 010098-2026?').getByRole('checkbox', 'I understand this can’t be undone').tap();
  await screen.getByRole('alertdialog', 'Void 010098-2026?').getByRole('button', 'Void statement').tap();
  await expect(register.getByRole('row', /^010098-2026 /).getByRole('cell', 'Void')).toBeVisible();

  await app.open('/#activity');
  await screen.getByRole('group', 'Module').getByRole('button', 'Billing').tap();
  const entries = screen.getByRole('region', 'Entries').getByRole('listitem');

  // Three new entries, newest first, then the sample data's two statement entries; no voucher or ID entry.
  await expect(entries).toHaveCount(5);
  await expect(entries).toContainText([
    '010098-2026 marked void.',
    '010099-2026 from Harbor Point Logistics Corp. marked paid (₱586,627.50 on Nov 2, 2026).',
    '888110226 sent to Novatek BPO Solutions Inc. (₱22,000.00 due Nov 17, 2026).',
    '010099-2026 sent to Harbor Point Logistics Corp. (₱586,627.50 due Nov 5, 2026).',
    '010097-2026 marked paid; BDO deposit ref 7731925.',
  ]);
});

test('bills someone not in the directory, typed as the statement prints it', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');
  const paper = screen.getByRole('article', 'Billing statement 888110226');

  await form.getByRole('combobox', 'Bill to').fill('RACIL REALTY INC');
  await form.getByRole('combobox', 'Attention').fill('Angela Marie B. Pagulayan');
  await form.getByRole('checkbox', 'Add 12% VAT').tap();
  await form.getByRole('combobox', 'Line 1 description').fill('Commercial rental commission');
  await form.getByRole('textbox', 'Line 1 unit price').fill('210000');

  // ₱210,000 with 12% VAT; no withholding until it is ticked.
  await expect(paper.getByText('RACIL REALTY INC', { exact: true }).first()).toBeVisible();
  await expect(paper.getByText('Angela Marie B. Pagulayan', { exact: true }).first()).toBeVisible();
  await expect(paper.getByRole('row', 'Total amount due ₱235,200.00').first()).toBeVisible();

  await form.getByRole('button', 'Save and mark as sent').tap();
  await screen.getByRole('tab', /^Statements issued/).tap();
  await expect(screen.getByRole('table', 'Statements issued').getByRole('row', /^888110226 RACIL REALTY INC Nov 2, 2026 Nov 17, 2026 ₱235,200\.00 Sent/)).toBeVisible();

  // A statement needs someone to bill.
  await screen.getByRole('tab', /^Statement entry/).tap();
  await form.getByRole('combobox', 'Line 1 description').fill('Commercial rental commission');
  await form.getByRole('textbox', 'Line 1 unit price').fill('210000');
  await form.getByRole('button', 'Save and mark as sent').tap();
  await expect(form.getByRole('alert')).toHaveText('Enter who the statement is billed to.');
  await expect(form.getByRole('combobox', 'Bill to')).toHaveAttribute('aria-invalid', 'true');
  await expect(form.getByRole('combobox', 'Bill to')).toBeFocused();
  await form.getByRole('combobox', 'Bill to').fill('RACIL REALTY INC');
  await expect(form.getByRole('combobox', 'Bill to')).not.toHaveAttribute('aria-invalid', 'true');
});

test('prints who prepared, checked and approved the statement', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');
  const paper = screen.getByRole('article', 'Billing statement 888110226');

  // Before any statement names them, the signatories are Company Details'.
  await expect(form.getByRole('combobox', 'Prepared by')).toHaveText('D. Lazaro');
  await expect(form.getByRole('combobox', 'Checked by')).toHaveText('Accounting');
  await expect(form.getByRole('combobox', 'Approved by')).toHaveText('CEO');
  await typeSignatory(screen, form, 'Checked by', 'Mark Anthony Santos');
  await form.getByRole('textbox', "Checker's position").fill('Finance Manager');
  await typeSignatory(screen, form, 'Approved by', 'Brian Sy');
  await form.getByRole('textbox', "Approver's position").fill('Chief Executive Officer');

  // Each signatory's name prints over their position.
  await expect(paper.getByText('Mark Anthony Santos', { exact: true }).first()).toBeVisible();
  await expect(paper).toContainText(/Mark Anthony Santos\s*Finance Manager\s*Checked by/i);
  await expect(paper).toContainText(/Brian Sy\s*Chief Executive Officer\s*Approved by/i);

  await form.getByRole('combobox', 'Bill to').fill('Novatek BPO Solutions Inc.');
  await form.getByRole('combobox', 'Line 1 description').fill('Virtual office, November');
  await form.getByRole('textbox', 'Line 1 unit price').fill('10000');
  await form.getByRole('button', 'Save and mark as sent').tap();
  await expect(screen.getByRole('dialog', '888110226 saved and marked as sent.')).toBeVisible();

  // The next statement is checked and approved by the same people, in the same positions.
  await expect(form.getByRole('combobox', 'Checked by')).toHaveText('Mark Anthony Santos');
  await expect(form.getByRole('textbox', "Checker's position")).toHaveValue('Finance Manager');
  await expect(form.getByRole('combobox', 'Approved by')).toHaveText('Brian Sy');
  await expect(form.getByRole('textbox', "Approver's position")).toHaveValue('Chief Executive Officer');
});

test('adds an account under Others on a statement, and Bank Accounts keeps it', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');
  const payInto = form.getByRole('combobox', 'Pay into');

  await payInto.tap();
  await screen.getByRole('option', 'Others…').tap();
  const account = form.getByRole('group', 'New bank account');

  await account.getByRole('textbox', 'Bank name').fill('BDO');
  await account.getByRole('textbox', 'Account number').fill('0012 3456 7890');
  await account.getByRole('textbox', 'Branch').fill('Ortigas Center');
  await account.getByRole('button', 'Save account').tap();

  await expect(account).toBeHidden();
  await expect(payInto).toHaveText('BDO · 0012 3456 7890');
  await expect(form.getByRole('textbox', 'Payment instructions')).toHaveValue(/^Please make payment to:\nBank: BDO, Ortigas Center\nAccount Name: .+\nAccount Number: 0012 3456 7890\n/);
  await expect(screen.getByRole('article', 'Billing statement 888110226').getByText('Bank: BDO, Ortigas Center', { exact: false }).first()).toBeVisible();

  await app.open('/#banks');
  await expect(screen.getByRole('table', 'Bank accounts').getByRole('row', /^B-002 BDO Ortigas Center /)).toBeVisible();
});

test('numbers a statement 888 and its date as month, day and year with no dash, and prints the penalty under how to pay', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  await expect(form.getByRole('textbox', 'Invoice No.')).toHaveValue('888110226');
  await form.getByRole('textbox', 'Date').fill('2026-11-24');
  await expect(form.getByRole('textbox', 'Invoice No.')).toHaveValue('888112426');
  const paper = screen.getByRole('article', 'Billing statement 888112426');

  // The title across the top, then the logo with the Philippine Stock Exchange Centre address, as on every paper.
  await expect(paper.getByText('Billing Statement', { exact: true })).toBeVisible();
  await expect(paper.getByText(/Philippine Stock Exchange Centre/)).toBeVisible();

  // The penalty starts as Company Details' and can be changed on the statement.
  await expect(form.getByRole('textbox', 'Penalty')).toHaveValue('5% penalty charge will be applied to delayed monthly payments.');
  await form.getByRole('textbox', 'Penalty').fill('3% a month on balances unpaid after the due date.');
  await expect(paper).toContainText(/Payment instructions[\s\S]*Penalty\s*3% a month on balances unpaid after the due date\./i);
});

// Save draft (docs/adr/0041): a statement's work kept with the records, listed under Drafts above the register, and
// opened again later. A draft is not a statement: it has no number and the register does not count it.
test('saves a draft, lists it under Drafts, opens it again, and takes it away once the statement is sent', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  await form.getByRole('combobox', 'Bill to').fill('Novatek BPO Solutions Inc.');
  await form.getByRole('combobox', 'Line 1 description').fill('Virtual office, November');
  await form.getByRole('textbox', 'Line 1 unit price').fill('10000');
  await form.getByRole('button', 'Save draft').tap();
  await expect(screen.getByRole('dialog', 'Draft saved. Open it again from Drafts.')).toBeVisible();

  // A fresh form, then the draft from the register's tab: ₱10,000 with 12% VAT and 2% EWT is ₱11,000.
  await screen.getByRole('button', 'New statement').tap();
  await expect(screen.getByRole('form', 'New statement').getByRole('combobox', 'Bill to')).toHaveValue('');
  await screen.getByRole('tab', /^Statements issued/).tap();
  await expect(screen.getByRole('tab', /^Statements issued/)).toHaveText(/3/);
  const draft = screen.getByRole('list', 'Drafts').getByRole('listitem', 'Novatek BPO Solutions Inc. · ₱11,000.00');

  await expect(draft.getByText('Draft', { exact: true })).toBeVisible();
  await expect(draft.getByText(/^Saved Nov 2, 2026, 10:\d\d$/)).toBeVisible();
  await draft.getByRole('button', 'Open').tap();
  await expect(screen.getByRole('tab', /^Statement entry/)).toHaveAttribute('aria-selected', 'true');

  const opened = screen.getByRole('form', 'New statement');

  await expect(opened.getByRole('combobox', 'Bill to')).toHaveValue('Novatek BPO Solutions Inc.');
  await expect(opened.getByRole('combobox', 'Line 1 description')).toHaveValue('Virtual office, November');
  await expect(opened.getByRole('textbox', 'Invoice No.')).toHaveValue('888110226');

  // Sent for real, the draft is finished and leaves the list.
  await opened.getByRole('button', 'Save and mark as sent').tap();
  await expect(screen.getByRole('dialog', '888110226 saved and marked as sent.')).toBeVisible();
  await screen.getByRole('tab', /^Statements issued/).tap();
  await expect(screen.getByRole('list', 'Drafts')).toBeHidden();
  await expect(screen.getByRole('table', 'Statements issued').getByRole('row', /^888110226 Novatek/)).toBeVisible();
});

test('saves a draft again over itself, and deletes one only once asked', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  await form.getByRole('combobox', 'Bill to').fill('Springfield Properties Inc.');
  await form.getByRole('button', 'Save draft').tap();
  await form.getByRole('combobox', 'Bill to').fill('Springfield Properties Inc. (Unit 5)');
  await form.getByRole('button', 'Save draft').tap();

  await screen.getByRole('tab', /^Statements issued/).tap();
  const drafts = screen.getByRole('list', 'Drafts');

  await expect(drafts.getByRole('listitem')).toHaveCount(1);
  await drafts.getByRole('listitem', 'Springfield Properties Inc. (Unit 5) · ₱0.00').getByRole('button', 'Delete…').tap();
  const confirm = screen.getByRole('alertdialog', 'Delete the draft “Springfield Properties Inc. (Unit 5) · ₱0.00”?');

  await confirm.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await confirm.getByRole('button', 'Delete draft').tap();
  await expect(screen.getByRole('dialog', 'Draft “Springfield Properties Inc. (Unit 5) · ₱0.00” deleted.')).toBeVisible();
  await expect(screen.getByRole('list', 'Drafts')).toBeHidden();
});

test('marks on the statement where the field being typed in prints, and brings it into the pinned preview', async ({ app, screen, browser }) => {
  await browser.setViewport({ width: 1440, height: 900 });
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');
  const scrolled = () => browser.evaluate(() => document.querySelector('section[aria-label="Document preview"]')?.scrollTop ?? 0);

  await form.getByRole('combobox', 'Bill to').fill('Dela Cruz Trading');
  expect(await markedPaperParts(browser)).toEqual(['DELA CRUZ TRADING · solid 2px']);
  // The number prints twice: on the letterhead and in the invoice box.
  await form.getByRole('textbox', 'Invoice No.').tap();
  expect(await markedPaperParts(browser)).toEqual(['Invoice No. 888110226 · solid 2px', 'INVOICE NO. 888110226 · solid 2px']);
  await form.getByRole('textbox', 'Due date').fill('2026-12-02');
  expect(await markedPaperParts(browser)).toEqual(['DUE DATE DECEMBER 2, 2026 · solid 2px']);
  const layout = await paperLayoutWithAndWithoutMark(browser);

  expect(layout.marked).toEqual(layout.unmarked);
  expect(await scrolled()).toBe(0);

  // With notes enough to run the statement past the window, the preview scrolls in its own box to the signatures at
  // its foot, and back up to Bill to at its head.
  await form.getByRole('textbox', 'Notes').fill(Array.from({ length: 24 }, (_, i) => `Note ${i + 1}`).join('\n'));
  await form.getByRole('textbox', "Approver's position").fill('Chief Executive Officer');
  expect((await markedPaperParts(browser))[0]).toMatch(/CHIEF EXECUTIVE OFFICER APPROVED BY · solid 2px$/);
  const foot = await scrolled();

  expect(foot).toBeGreaterThan(0);
  expect(await markedPartInView(browser, 'Document preview')).toBe(true);
  await form.getByRole('combobox', 'Bill to').tap();
  expect(await scrolled()).toBeLessThan(foot);
  expect(await markedPartInView(browser, 'Document preview')).toBe(true);

  await screen.getByRole('heading', { name: 'Billing Statements', level: 1 }).tap();
  expect(await markedPaperParts(browser)).toEqual([]);
});

// Drafts save themselves (docs/adr/0041): what is typed is kept as a draft without Save draft, once typing rests and
// at once when Keystone is closed, so closing it straight after typing loses nothing.
test('keeps what is typed as a draft by itself, even when Keystone is closed straight after', async ({ app, screen, browser }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  await form.getByRole('combobox', 'Bill to').fill('Springfield Properties Inc.');
  await form.getByRole('combobox', 'Line 1 description').fill('Property management, November');
  await form.getByRole('textbox', 'Line 1 unit price').fill('25000');
  // Typing rests: the form says its draft is saved, without a word in a notice.
  await expect(form.getByText(/^Draft saved \d\d:\d\d$/)).toBeVisible();
  await expect(screen.getByRole('dialog', 'Draft saved. Open it again from Drafts.')).toBeHidden();

  // More typing, and closed in the same instant: no pause, no Save draft.
  await form.getByRole('textbox', 'Address').fill('12 Evergreen Terrace, Pasig City');
  await browser.evaluate(() => { location.reload(); });

  await screen.getByRole('tab', /^Statements issued/).tap();
  const draft = screen.getByRole('list', 'Drafts').getByRole('listitem', 'Springfield Properties Inc. · ₱25,000.00');

  await draft.getByRole('button', 'Open').tap();
  await expect(screen.getByRole('form', 'New statement').getByRole('textbox', 'Address')).toHaveValue('12 Evergreen Terrace, Pasig City');
});

// A force close (taskkill /F, Force Quit, or the desktop window destroyed) warns the page of nothing: no pagehide, no
// visibilitychange. So a draft is written while the person types, at most a second after an edit, and killing Keystone
// mid-typing loses no more than that second.
test('keeps what is typed when Keystone is killed mid-typing, with no warning to the page', async ({ app, screen, browser }) => {
  // Killed, the page hears nothing (e2e/support/force-close.ts).
  await deafToLeaving(browser);
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  // Typed steadily for about three seconds, never resting, and killed straight after the last key.
  await form.getByRole('combobox', 'Bill to').pressSequentially('Springfield Properties Inc.', { delay: 110 });
  await browser.evaluate(() => { location.reload(); });

  // All but the last second or so of it is there.
  await screen.getByRole('tab', /^Statements issued/).tap();
  await screen.getByRole('list', 'Drafts').getByRole('listitem', /^Springfield Prop/).getByRole('button', 'Open').tap();
  await expect(screen.getByRole('form', 'New statement').getByRole('combobox', 'Bill to')).toHaveValue(/^Springfield Prop/);
});

test('ticks several statements and marks them paid together, then voids them after asking', async ({ app, screen }) => {
  await app.open('/#billing');
  const register = screen.getByRole('table', 'Statements issued');
  const bar = screen.getByRole('toolbar', 'Statements issued: selected');
  const ask = screen.getByRole('alertdialog', 'Void 2 statements?');
  const cell = (no: string, status: string) => register.getByRole('row').filter({ hasText: no }).getByRole('cell', status);

  // 010098 is overdue, 010099 sent.
  await register.getByRole('checkbox', 'Select 010098-2026').tap();
  await register.getByRole('checkbox', 'Select 010099-2026').tap();
  await expect(bar.getByText('2 selected')).toBeVisible();
  await bar.getByRole('button', 'Mark paid (2)').tap();
  await expect(cell('010098-2026', 'Paid')).toBeVisible();
  await expect(cell('010099-2026', 'Paid')).toBeVisible();
  await expect(bar).toBeHidden();

  await register.getByRole('checkbox', 'Select 010098-2026').tap();
  await register.getByRole('checkbox', 'Select 010099-2026').tap();
  await bar.getByRole('button', 'Void (2)…').tap();
  await expect(ask).toContainText('A void statement stays in the register and cannot be reopened.');
  await ask.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await ask.getByRole('button', 'Void statements').tap();
  await expect(cell('010098-2026', 'Void')).toBeVisible();
  await expect(cell('010099-2026', 'Void')).toBeVisible();
  await expect(cell('010097-2026', 'Paid')).toBeVisible();
});

test('bills a client every month on the 27th, due the 1st: filled in, sent, and the next one waits for its day', async ({ app, screen }) => {
  await app.open('/#billing');
  const register = screen.getByRole('table', 'Statements issued');

  // Novatek's October statement, paid already, starts it: their contract ends on Dec 1.
  await register.getByRole('button', 'Actions for 010097-2026').tap();
  await screen.getByRole('menuitem', 'Bill every month…').tap();
  const sheet = screen.getByRole('dialog', 'Bill Novatek BPO Solutions Inc. every month');

  await sheet.getByRole('textbox', 'Contract ends').fill('2026-12-01');
  await sheet.getByRole('button', 'Bill every month').tap();
  await expect(sheet).toBeHidden();

  // October 27's is ready, here and on Overview.
  const ready = screen.getByRole('list', 'Ready to send').getByRole('listitem', 'Novatek BPO Solutions Inc., Oct 27, 2026');

  await expect(ready).toContainText('Dated Oct 27, 2026 · ₱426,930.00 · due Nov 1, 2026');
  await app.open('/#overview');
  await expect(screen.getByText('Novatek BPO Solutions Inc. · dated Oct 27, 2026, to send').first()).toBeVisible();
  await app.open('/#billing');
  await ready.getByRole('button', 'Open').tap();

  // Everything on it is last month's, a month on.
  const form = screen.getByRole('form', 'New statement');

  await expect(form.getByRole('textbox', 'Invoice No.')).toHaveValue('888102726');
  await expect(form.getByRole('textbox', 'Invoice date')).toHaveValue('2026-10-27');
  await expect(form.getByRole('textbox', 'Due date')).toHaveValue('2026-11-01');
  await expect(form.getByRole('combobox', 'Bill to')).toHaveValue('Novatek BPO Solutions Inc.');
  await expect(form.getByRole('combobox', 'Line 1 description')).toHaveValue('Monthly rent – 18/F, 420 sqm (November 2026)');
  await expect(form.getByRole('combobox', 'Line 2 description')).toHaveValue('Association dues (November 2026)');
  await expect(form.getByRole('textbox', 'Contract ends')).toHaveValue('2026-12-01');
  await expect(screen.getByRole('article', 'Billing statement 888102726').getByRole('row', 'Total amount due ₱426,930.00').first()).toBeVisible();
  await form.getByRole('button', 'Save and mark as sent').tap();
  await expect(screen.getByRole('dialog', '888102726 saved and marked as sent.')).toBeVisible();

  // November 27's waits for its day, and can be filled in before it.
  await screen.getByRole('tab', /^Statements issued/).tap();
  await expect(screen.getByRole('list', 'Ready to send')).toBeHidden();
  await screen.getByRole('tab', /^Monthly clients/).tap();
  const clients = screen.getByRole('table', 'Clients billed every month');

  await expect(clients.getByRole('row', /^Novatek BPO Solutions Inc\. Oct 27, 2026 Nov 27, 2026 Dec 1, 2026 ₱426,930\.00 Up to date/)).toBeVisible();
  await clients.getByRole('button', /^Actions for /).tap();
  await screen.getByRole('menuitem', 'Fill in Nov 27, 2026').tap();
  await expect(form.getByRole('textbox', 'Due date')).toHaveValue('2026-12-01');
  await form.getByRole('button', 'Save and mark as sent').tap();
  await expect(screen.getByRole('dialog', '888112726 saved and marked as sent.')).toBeVisible();

  // The contract is over, until it is renewed.
  await screen.getByRole('tab', /^Monthly clients/).tap();
  await expect(clients.getByRole('row', /^Novatek BPO Solutions Inc\. Nov 27, 2026 None Dec 1, 2026 ₱426,930\.00 Ended/)).toBeVisible();
  await clients.getByRole('button', /^Actions for /).tap();
  await screen.getByRole('menuitem', 'Change contract end…').tap();
  const contract = screen.getByRole('dialog', 'Novatek BPO Solutions Inc.’s contract');

  await contract.getByRole('textbox', 'Contract ends').fill('2027-12-31');
  await contract.getByRole('button', 'Save').tap();
  await expect(clients.getByRole('row', /^Novatek BPO Solutions Inc\. Nov 27, 2026 Dec 27, 2026 Dec 31, 2027 /)).toBeVisible();
});

test('ticks Bill every month on a new statement, skips a month, and stops', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  await form.getByRole('combobox', 'Bill to').fill('Sunrise Bakeshop Co.');
  await form.getByRole('combobox', 'Line 1 description').fill('Virtual office, November 2026');
  await form.getByRole('textbox', 'Line 1 unit price').fill('2500');
  await form.getByRole('checkbox', 'Bill every month').tap();

  // It goes on the company's billing day, and is due the 1st after it.
  await expect(form.getByRole('textbox', 'Invoice No.')).toHaveValue('888112726');
  await expect(form.getByRole('textbox', 'Invoice date')).toHaveValue('2026-11-27');
  await expect(form.getByRole('textbox', 'Due date')).toHaveValue('2026-12-01');
  await form.getByRole('textbox', 'Contract ends').fill('2026-11-01');
  await form.getByRole('button', 'Save and mark as sent').tap();
  await expect(form.getByRole('alert')).toHaveText('The contract ends before the date of the statement.');
  await expect(form.getByRole('textbox', 'Contract ends')).toBeFocused();
  await form.getByRole('textbox', 'Contract ends').fill('2027-11-01');
  await form.getByRole('button', 'Save and mark as sent').tap();
  await expect(form.getByRole('checkbox', 'Bill every month')).not.toBeChecked();

  await screen.getByRole('tab', /^Monthly clients/).tap();
  const clients = screen.getByRole('table', 'Clients billed every month');

  await expect(clients.getByRole('row', /^Sunrise Bakeshop Co\. Nov 27, 2026 Dec 27, 2026 Nov 1, 2027 ₱2,500\.00 Up to date/)).toBeVisible();
  await clients.getByRole('button', /^Actions for /).tap();
  await screen.getByRole('menuitem', 'Skip Dec 27, 2026').tap();
  await screen.getByRole('alertdialog', 'Skip Dec 27, 2026 for Sunrise Bakeshop Co.?').getByRole('button', 'Skip the month').tap();
  await expect(clients.getByRole('row', /^Sunrise Bakeshop Co\. Nov 27, 2026 Jan 27, 2027 /)).toBeVisible();

  await clients.getByRole('button', /^Actions for /).tap();
  await screen.getByRole('menuitem', 'Stop monthly billing…').tap();
  await screen.getByRole('alertdialog', 'Stop billing Sunrise Bakeshop Co. every month?').getByRole('button', 'Stop monthly billing').tap();
  await expect(screen.getByText(/^No client is billed every month yet\./)).toBeVisible();
});

test('goes back to the 27th and the 1st after a month whose dates were changed by hand', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('table', 'Statements issued').getByRole('button', 'Actions for 010097-2026').tap();
  await screen.getByRole('menuitem', 'Bill every month…').tap();
  await screen.getByRole('dialog', 'Bill Novatek BPO Solutions Inc. every month').getByRole('button', 'Bill every month').tap();
  await screen.getByRole('list', 'Ready to send').getByRole('button', 'Open').tap();
  const form = screen.getByRole('form', 'New statement');

  // October 27's goes out late, on Nov 2, due the 10th.
  await form.getByRole('textbox', 'Date').fill('2026-11-02');
  await form.getByRole('textbox', 'Invoice date').fill('2026-11-02');
  await form.getByRole('textbox', 'Due date').fill('2026-11-10');
  await form.getByRole('button', 'Save and mark as sent').tap();
  await expect(screen.getByRole('dialog', '888110226 saved and marked as sent.')).toBeVisible();

  await screen.getByRole('tab', /^Monthly clients/).tap();
  const clients = screen.getByRole('table', 'Clients billed every month');

  await expect(clients.getByRole('row', /^Novatek BPO Solutions Inc\. Nov 2, 2026 Nov 27, 2026 Not set /)).toBeVisible();
  await clients.getByRole('button', /^Actions for /).tap();
  await screen.getByRole('menuitem', 'Fill in Nov 27, 2026').tap();
  await expect(form.getByRole('textbox', 'Invoice date')).toHaveValue('2026-11-27');
  await expect(form.getByRole('textbox', 'Due date')).toHaveValue('2026-12-01');
  await expect(form.getByRole('combobox', 'Line 1 description')).toHaveValue('Monthly rent – 18/F, 420 sqm (December 2026)');
});
