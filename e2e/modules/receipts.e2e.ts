import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { pickSignatory, typeSignatory } from '../support/signatory';

// Acknowledgement Receipts (packages/modules/receipts, docs/adr/0054): a payment received, issued on the company's
// form, kept in the register, and printed as the template lays it out. The sample records have no receipts.

test('issues a receipt for a payment by check, and prints it as the company form lays it out', async ({ app, screen }) => {
  await app.open('/#receipts');

  await expect(screen.getByRole('heading', { name: 'Acknowledgement Receipts', level: 1 })).toBeVisible();
  await expect(screen.getByText('No receipts yet.')).toBeVisible();
  await screen.getByRole('tab', /^Receipt entry/).tap();
  const form = screen.getByRole('form', 'New receipt');

  await expect(form.getByRole('textbox', 'Receipt No.')).toHaveValue('AR-2026-0001');
  await form.getByRole('combobox', 'Client / Payor name').fill('Juan Dela Cruz');
  await form.getByRole('combobox', 'Company name').fill('Sunrise Bakeshop Co.');
  await form.getByRole('textbox', 'Contact number').fill('0917 123 4567');
  await form.getByRole('textbox', 'Email').fill('juan@sunrise.ph');
  await form.getByRole('combobox', 'Line 1 description').fill('Virtual office, December 2026');
  await form.getByRole('textbox', 'Line 1 amount').fill('2,299');
  await form.getByRole('button', 'Add line').tap();
  await form.getByRole('combobox', 'Line 2 description').fill('Mail handling');
  await form.getByRole('textbox', 'Line 2 amount').fill('500');
  await expect(form.getByText('Total amount received ₱2,799.00')).toBeVisible();

  await form.getByRole('combobox', 'Paid by').tap();
  await screen.getByRole('option', 'Check').tap();
  await form.getByRole('combobox', 'Bank / Payment channel').fill('BPI');
  await form.getByRole('textbox', 'Check No.').fill('0004512');
  await form.getByRole('textbox', 'Check date').fill('2026-11-30');
  await form.getByRole('textbox', 'Transaction remarks').fill('Paid in full.');
  await typeSignatory(screen, form, 'Received by', 'Rosa Lim');
  await form.getByRole('combobox', "Receiver's position").fill('Cashier');

  // The paper, as the template: the numbers, who paid, the particulars and total in words, the mode ticked, who received.
  const paper = screen.getByRole('article', 'Acknowledgement receipt AR-2026-0001');

  await expect(paper).toContainText(/Acknowledgement Receipt/i);
  await expect(paper).toContainText(/Client \/ Payor name\s*Juan Dela Cruz/i);
  await expect(paper).toContainText('VIRTUAL OFFICE, DECEMBER 2026 ₱2,299.00');
  await expect(paper).toContainText(/Total amount received ₱2,799\.00/i);
  await expect(paper).toContainText('Two Thousand Seven Hundred Ninety-Nine Pesos Only');
  await expect(paper.getByRole('list', 'Mode of payment')).toContainText(/Cash\s*Bank transfer\s*CHECK/);
  // Numbered by itself: 888 and the date, then that day's count. Two sign: the company that received it, and the client.
  await expect(form.getByRole('textbox', 'Transaction No.')).toHaveValue('888110226');
  await expect(paper).toContainText(/Reference\s*888110226-1/i);
  await expect(paper).toContainText(/Sunrise Bakeshop Co\.\s*Authorized representative\s*Client \/ Payor/i);
  await expect(paper).toContainText(/Check No\.\s*0004512/i);
  await expect(paper).toContainText(/Rosa Lim\s*Cashier\s*Received by/i);
  await expect(paper).toContainText('is not, by itself, an Official Receipt or Invoice for tax purposes.');
  // The receiver is a signatory as on every signed paper (docs/adr/0060, 0061): their e-signature is ticked, but with
  // none kept for Rosa Lim, her line is left to sign by hand, and the form says so.
  await expect(form.getByRole('checkbox', 'E-signature for Received by')).toBeChecked();
  await expect(form.getByText('None on file, so it is signed by hand.')).toBeVisible();
  await expect(paper.getByRole('img', /signature/i)).toBeHidden();

  await form.getByRole('button', 'Save receipt').tap();
  await expect(screen.getByRole('dialog', 'AR-2026-0001 saved.')).toBeVisible();
  await screen.getByRole('tab', /^Receipts issued/).tap();
  const register = screen.getByRole('table', 'Receipts issued');

  await expect(register.getByRole('row', /^AR-2026-0001 Nov 2, 2026 Juan Dela Cruz Sunrise Bakeshop Co\. Check ₱2,799\.00/)).toBeVisible();
  await expect(screen.getByText('1 receipt issued, for ₱2,799.00 received.')).toBeVisible();

  // The next receipt from Juan brings his company, contact and email (docs/adr/0053), and is received by the same cashier.
  await screen.getByRole('tab', /^Receipt entry/).tap();
  const next = screen.getByRole('form', 'New receipt');

  await expect(next.getByRole('textbox', 'Receipt No.')).toHaveValue('AR-2026-0002');
  await expect(next.getByRole('combobox', 'Received by')).toHaveText('Rosa Lim');
  await next.getByRole('combobox', 'Client / Payor name').fill('Juan Dela Cruz');
  await expect(next.getByRole('combobox', 'Company name')).toHaveValue('Sunrise Bakeshop Co.');
  await expect(next.getByRole('textbox', 'Email')).toHaveValue('juan@sunrise.ph');
  await next.getByRole('combobox', 'Line 1 description').fill('Virtual office, December 2026');
  await expect(next.getByRole('textbox', 'Line 1 amount')).toHaveValue('2299');

  await app.open('/#activity');
  await expect(screen.getByRole('region', 'Entries').getByRole('listitem').first()).toContainText('AR-2026-0001 from Juan Dela Cruz, ₱2,799.00 by check received.');
});

test('refuses a receipt it cannot issue, and says why on the field', async ({ app, screen }) => {
  await app.open('/#receipts');
  await screen.getByRole('tab', /^Receipt entry/).tap();
  const form = screen.getByRole('form', 'New receipt');

  await form.getByRole('button', 'Save receipt').tap();
  await expect(form.getByRole('alert')).toHaveText('Enter who paid.');
  await expect(form.getByRole('combobox', 'Client / Payor name')).toHaveAttribute('aria-invalid', 'true');

  await form.getByRole('combobox', 'Client / Payor name').fill('Juan Dela Cruz');
  await form.getByRole('button', 'Save receipt').tap();
  await expect(form.getByRole('alert')).toHaveText('List what was paid for, each with its amount.');

  await form.getByRole('combobox', 'Line 1 description').fill('Virtual office');
  await form.getByRole('textbox', 'Line 1 amount').fill('2299');
  await form.getByRole('combobox', 'Paid by').tap();
  await screen.getByRole('option', 'Check').tap();
  await form.getByRole('button', 'Save receipt').tap();
  await expect(form.getByRole('alert')).toHaveText('Enter the check number.');
  await expect(form.getByRole('textbox', 'Check No.')).toBeFocused();
});

test('opens a saved receipt, changes it, and removes it after asking', async ({ app, screen }) => {
  await app.open('/#receipts');
  await screen.getByRole('tab', /^Receipt entry/).tap();
  const form = screen.getByRole('form', 'New receipt');

  await form.getByRole('combobox', 'Client / Payor name').fill('Maria Santos');
  await form.getByRole('combobox', 'Line 1 description').fill('Event deposit');
  await form.getByRole('textbox', 'Line 1 amount').fill('10000');
  await form.getByRole('button', 'Save receipt').tap();
  await screen.getByRole('tab', /^Receipts issued/).tap();
  const register = screen.getByRole('table', 'Receipts issued');

  await register.getByRole('cell', 'AR-2026-0001').tap();
  const editing = screen.getByRole('form', 'Editing AR-2026-0001');

  await editing.getByRole('textbox', 'Transaction remarks').fill('Balance due on the day.');
  await editing.getByRole('button', 'Save changes').tap();
  await expect(screen.getByRole('dialog', 'AR-2026-0001 updated.')).toBeVisible();
  await screen.getByRole('tab', /^Receipts issued/).tap();

  await register.getByRole('button', 'Actions for AR-2026-0001').tap();
  await screen.getByRole('menuitem', 'Remove…').tap();
  const ask = screen.getByRole('alertdialog', 'Remove AR-2026-0001?');

  await ask.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await ask.getByRole('button', 'Remove receipt').tap();
  await expect(screen.getByText('No receipts yet.')).toBeVisible();
});

test('signs Received by with the signature Company Details keeps, as every signed paper does', async ({ app, screen }) => {
  // A signature kept for D. Lazaro on Company Details (docs/adr/0060).
  await app.open('/#company');
  const panel = screen.getByRole('region', 'Signatures');

  await pickSignatory(screen, panel, 'Whose signature', 'D. Lazaro');
  await panel.getByRole('button', 'Draw signature…').tap();
  const pad = screen.getByRole('dialog', 'Signature of D. Lazaro');

  await pad.getByRole('img', 'Sign here').dragTo(pad.getByRole('button', 'Clear'));
  await pad.getByRole('button', 'Save signature').tap();
  await expect(screen.getByRole('dialog', 'Signature for D. Lazaro added.')).toBeVisible();

  // Received by now lists whose signatures are kept, and the receipt prints the picked one over the line.
  await app.open('/#receipts');
  await screen.getByRole('tab', /^Receipt entry/).tap();
  const form = screen.getByRole('form', 'New receipt');

  await pickSignatory(screen, form, 'Received by', 'D. LAZARO');
  const signature = screen.getByRole('article', 'Acknowledgement receipt AR-2026-0001').getByRole('img', /^Signature of D\. Lazaro$/i);

  await expect(signature).toBeVisible();
  // Unticked, the line is left to sign by hand (docs/adr/0061).
  await form.getByRole('checkbox', 'E-signature for Received by').tap();
  await expect(signature).toBeHidden();
});

test('a payment by bank transfer prints its reference, and a line still to be paid prints Pending and stays out of the total', async ({ app, screen }) => {
  await app.open('/#receipts');
  await screen.getByRole('tab', /^Receipt entry/).tap();
  const form = screen.getByRole('form', 'New receipt');
  const paper = screen.getByRole('article', 'Acknowledgement receipt AR-2026-0001');

  await form.getByRole('combobox', 'Client / Payor name').fill('Maria Santos');
  await form.getByRole('combobox', 'Line 1 description').fill('Event deposit');
  await form.getByRole('button', 'Save receipt').tap();
  await expect(form.getByRole('alert')).toHaveText('Enter the amount for line 1, Event deposit, or Pending.');
  await form.getByRole('textbox', 'Line 1 amount').fill('10000');
  await form.getByRole('button', 'Add line').tap();
  await form.getByRole('textbox', 'Line 2 amount').fill('pending');
  await form.getByRole('button', 'Save receipt').tap();
  await expect(form.getByRole('alert')).toHaveText('Say what line 2 is for.');
  await form.getByRole('combobox', 'Line 2 description').fill('Event balance');
  await expect(paper).toContainText('EVENT BALANCE PENDING');
  await expect(form.getByText('Total amount received ₱10,000.00')).toBeVisible();

  // A transfer has a reference and a bank, and no check number.
  await form.getByRole('combobox', 'Paid by').tap();
  await screen.getByRole('option', 'Bank transfer').tap();
  await expect(form.getByRole('textbox', 'Check No.')).toBeHidden();
  await form.getByRole('textbox', 'Payment reference / Transaction ID').fill('BPI-778812');
  await form.getByRole('combobox', 'Bank / Payment channel').fill('BPI');
  await expect(paper).toContainText('BPI-778812');

  await form.getByRole('textbox', 'Email').fill('maria@santos');
  await form.getByRole('button', 'Save receipt').tap();
  await expect(form.getByRole('alert')).toHaveText('Enter a whole email address, like juan.delacruz@gmail.com, or leave it blank.');
  await expect(form.getByRole('textbox', 'Email')).toBeFocused();
  await form.getByRole('textbox', 'Email').fill('');
  await form.getByRole('button', 'Save receipt').tap();
  await expect(screen.getByRole('dialog', 'AR-2026-0001 saved.')).toBeVisible();
  await screen.getByRole('tab', /^Receipts issued/).tap();
  await expect(screen.getByRole('table', 'Receipts issued').getByRole('row', /^AR-2026-0001 Nov 2, 2026 Maria Santos Bank transfer ₱10,000\.00/)).toBeVisible();
});

test('numbers each receipt of a day in turn, refuses a number in use, and saves a copy as a new receipt', async ({ app, screen }) => {
  await app.open('/#receipts');
  await screen.getByRole('tab', /^Receipt entry/).tap();
  const form = screen.getByRole('form', 'New receipt');

  await form.getByRole('combobox', 'Client / Payor name').fill('Maria Santos');
  await form.getByRole('combobox', 'Line 1 description').fill('Event deposit');
  await form.getByRole('textbox', 'Line 1 amount').fill('10000');
  await form.getByRole('button', 'Save receipt').tap();
  await expect(screen.getByRole('dialog', 'AR-2026-0001 saved.')).toBeVisible();

  // The second receipt of Nov 2, then one dated Nov 3, which starts that day's count.
  await expect(form.getByRole('textbox', 'Reference')).toHaveValue('888110226-2');
  await form.getByRole('textbox', 'Date', { exact: true }).fill('2026-11-03');
  await expect(form.getByRole('textbox', 'Reference')).toHaveValue('888110326-1');

  await form.getByRole('textbox', 'Receipt No.').fill('AR-2026-0001');
  await form.getByRole('combobox', 'Client / Payor name').fill('Juan Dela Cruz');
  await form.getByRole('combobox', 'Line 1 description').fill('Mail handling');
  await form.getByRole('textbox', 'Line 1 amount').fill('500');
  await form.getByRole('button', 'Save receipt').tap();
  await expect(form.getByRole('alert')).toHaveText('AR-2026-0001 is already used. The next free one is AR-2026-0002.');
  await form.getByRole('textbox', 'Receipt No.').fill('AR-2026-0002');
  await form.getByRole('button', 'Save receipt').tap();
  await expect(screen.getByRole('dialog', 'AR-2026-0002 saved.')).toBeVisible();

  await screen.getByRole('tab', /^Receipts issued/).tap();
  const register = screen.getByRole('table', 'Receipts issued');

  await register.getByRole('cell', 'AR-2026-0001').tap();
  await screen.getByRole('form', 'Editing AR-2026-0001').getByRole('button', 'Save as new').tap();
  await expect(screen.getByRole('dialog', 'AR-2026-0003 saved.')).toBeVisible();
  await screen.getByRole('tab', /^Receipts issued/).tap();
  await expect(register.getByRole('row', /^AR-2026-0003 Nov 2, 2026 Maria Santos/)).toBeVisible();
  await expect(screen.getByText('3 receipts issued, for ₱20,500.00 received.')).toBeVisible();
});

test('saves a draft of a receipt, opens it again, and takes it away once the receipt is saved', async ({ app, screen }) => {
  await app.open('/#receipts');
  await screen.getByRole('tab', /^Receipt entry/).tap();
  const form = screen.getByRole('form', 'New receipt');

  await form.getByRole('combobox', 'Client / Payor name').fill('Maria Santos');
  await form.getByRole('combobox', 'Line 1 description').fill('Event deposit');
  await form.getByRole('textbox', 'Line 1 amount').fill('10000');
  await form.getByRole('button', 'Save draft').tap();
  await expect(screen.getByRole('dialog', 'Draft saved. Open it again from Drafts.')).toBeVisible();
  await screen.getByRole('button', 'New receipt').tap();
  await expect(form.getByRole('combobox', 'Client / Payor name')).toHaveValue('');

  await screen.getByRole('tab', /^Receipts issued/).tap();
  await expect(screen.getByText('No receipts yet.', { exact: true })).toBeVisible();
  await screen.getByRole('list', 'Drafts').getByRole('listitem', 'Maria Santos · ₱10,000.00').getByRole('button', 'Open').tap();
  await expect(form.getByRole('textbox', 'Line 1 amount')).toHaveValue('10000');
  await form.getByRole('button', 'Save receipt').tap();
  await expect(screen.getByRole('dialog', 'AR-2026-0001 saved.')).toBeVisible();
  await screen.getByRole('tab', /^Receipts issued/).tap();
  await expect(screen.getByRole('table', 'Receipts issued').getByRole('row', /^AR-2026-0001 .* Maria Santos/)).toBeVisible();
  await expect(screen.getByRole('list', 'Drafts')).toBeHidden();
});
