import { test, type WebApp } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';

// Directory (packages/modules/directory; the records and their rules are in @keystone/core). The sample data has 4
// vendors, 3 clients and 4 employees. Meralco (V-001) is paid by a voucher; Manila Water (V-002) is used by nothing.
// Novatek (C-001), the client a new statement starts with, is VAT-registered and withholds 5%.

/** Shows one type of record, or all of them: the Directory opens on the clients. */
const show = (screen: Screen, chip: string) => screen.getByRole('group', 'Show').getByRole('button', chip).tap();

/** The Activity Log's entries written by the Directory. */
async function directoryLog(screen: Screen) {
  await screen.getByRole('group', 'Module').getByRole('button', 'Directory').tap();

  return screen.getByRole('region', 'Entries');
}

test('adds a vendor, who can then be paid by a request for funds', async ({ app, screen }) => {
  await app.open('/#directory');
  await show(screen, 'Vendors 4');
  await screen.getByRole('button', 'Add record').tap();
  const dialog = screen.getByRole('dialog', 'Add record');

  await expect(dialog.getByText('Gets code V-005.')).toBeVisible();
  await dialog.getByRole('textbox', 'Name').fill('Pasig Office Depot');
  await dialog.getByRole('textbox', 'TIN').fill('123-456-789-000');
  await dialog.getByRole('textbox', 'Address').fill('Shaw Blvd., Pasig City');
  await dialog.getByRole('button', 'Add record').tap();

  await expect(screen.getByRole('dialog', 'V-005 added. It is now selectable in Requests for Funds.')).toBeVisible();
  await expect(screen.getByRole('table', 'Directory').getByRole('row', /^V-005 Vendor Pasig Office Depot 123-456-789-000 Shaw Blvd\., Pasig City/)).toBeVisible();
  await expect(screen.getByRole('button', 'Vendors 5')).toBeVisible();

  await app.open('/#funds');
  await screen.getByRole('tab', /^Request entry/).tap();
  const request = screen.getByRole('form', 'New request');

  await request.getByRole('combobox', 'Paid by').tap();
  await screen.getByRole('option', 'Check').tap();
  // The payee is typed, with the directory's offered; the request's paper names them.
  await request.getByRole('combobox', 'Payee').fill('Pasig Office Depot');
  await expect(screen.getByRole('article', 'Request for funds RF-2026-0001')).toContainText(/Pasig Office Depot/i);

  await app.open('/');
  await expect(screen.getByRole('button', /^Directory Records 12$/)).toBeVisible();

  await app.open('/#activity');
  const entries = await directoryLog(screen);

  await expect(entries.getByRole('listitem')).toHaveCount(1);
  await expect(entries.getByText('V-005 Pasig Office Depot added to the directory as vendor.')).toBeVisible();
});

test('adds a client with the VAT setup Billing Statements then follows', async ({ app, screen }) => {
  await app.open('/#directory');
  await screen.getByRole('button', 'Add record').tap();
  const dialog = screen.getByRole('dialog', 'Add record');

  // The Directory opens on its clients, so a new record is one. The Type list opens in front of the dialog.
  await expect(dialog.getByRole('combobox', 'Type')).toHaveText('Client');
  await dialog.getByRole('combobox', 'Type').tap();
  await screen.getByRole('option', 'Vendor').tap();
  await dialog.getByRole('combobox', 'Type').tap();
  await screen.getByRole('option', 'Client').tap();
  await expect(dialog.getByRole('combobox', 'Type')).toHaveText('Client');

  // A client is billed, so it gets an Attention line and its own VAT and withholding; VAT is on to start with.
  await expect(dialog.getByText('Gets code C-004.')).toBeVisible();
  await expect(dialog.getByRole('checkbox', 'VAT-registered (statements add 12% VAT)')).toBeChecked();
  await expect(dialog.getByRole('checkbox', 'Withholds EWT')).not.toBeChecked();
  await dialog.getByRole('textbox', 'Name').fill('Bayside Realty Corp.');
  await dialog.getByRole('textbox', 'TIN').fill('009-412-776-000');
  await dialog.getByRole('textbox', 'Address').fill('12/F Bayside Tower, Pasay City');
  await dialog.getByRole('textbox', 'Attention').fill('Nina Ocampo');
  await dialog.getByRole('button', 'Add record').tap();

  await expect(screen.getByRole('dialog', 'C-004 added. It is now selectable in Billing Statements.')).toBeVisible();
  // The client just added opens, for their contract and documents.
  await screen.getByRole('dialog', 'C-004 · Bayside Realty Corp.').getByRole('button', 'Close').tap();
  await show(screen, 'All 12');
  await expect(screen.getByRole('table', 'Directory').getByRole('row', /^C-004 Client Bayside Realty Corp\. 009-412-776-000 12\/F Bayside Tower, Pasay City · VAT — /)).toBeVisible();

  // Billing it by its name takes the Attention and the setup: VAT, but no withholding, unlike Novatek.
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  await form.getByRole('combobox', 'Bill to').fill('Bayside Realty Corp.');

  await expect(form.getByRole('textbox', 'Address')).toHaveValue('12/F Bayside Tower, Pasay City');
  await expect(form.getByRole('combobox', 'Attention')).toHaveValue('Nina Ocampo');
  await expect(form.getByRole('checkbox', 'Add 12% VAT')).toBeChecked();
  await expect(form.getByRole('checkbox', 'Less 2% expanded withholding tax')).not.toBeChecked();
});

test('adds an employee, who can then be timed in and is counted on Home and Overview', async ({ app, screen }) => {
  await app.open('/#directory');

  // While the list shows employees, a new record is an employee.
  await screen.getByRole('group', 'Show').getByRole('button', 'Employees 4').tap();
  await screen.getByRole('button', 'Add record').tap();
  const dialog = screen.getByRole('dialog', 'Add record');

  // An employee has a position and a department instead of an address.
  await expect(dialog.getByRole('combobox', 'Type')).toHaveText('Employee');
  await expect(dialog.getByText('Gets code E-005.')).toBeVisible();
  await dialog.getByRole('textbox', 'Name').fill('Paolo R. Santiago');
  await dialog.getByRole('textbox', 'Position').fill('Security Officer');
  await dialog.getByRole('textbox', 'Department').fill('Administration');
  await dialog.getByRole('button', 'Add record').tap();

  // No installed screen picks an employee from here now that the ID Maker is not installed (docs/adr/0046), so the
  // message names none.
  await expect(screen.getByRole('dialog', 'E-005 added.')).toBeVisible();
  await expect(screen.getByRole('table', 'Directory').getByRole('row', /^E-005 Employee Paolo R\. Santiago — Security Officer · Administration — /)).toBeVisible();
  await expect(screen.getByRole('button', 'Employees 5')).toBeVisible();

  await app.open('/#timekeeping');
  await expect(screen.getByRole('table', 'Today').getByRole('button', 'Time in Paolo R. Santiago')).toBeVisible();

  await app.open('/');
  await expect(screen.getByRole('button', /^Directory Records 12$/)).toBeVisible();
  await expect(screen.getByRole('button', /^Timekeeping In today 0 of 5$/)).toBeVisible();
});

test('starts each word of a name with a capital as it is typed, here and on the documents', async ({ app, screen }) => {
  await app.open('/#directory');
  await show(screen, 'Vendors 4');
  await screen.getByRole('button', 'Add record').tap();
  const dialog = screen.getByRole('dialog', 'Add record');

  await dialog.getByRole('textbox', 'Name').fill('pasig office depot');
  await expect(dialog.getByRole('textbox', 'Name')).toHaveValue('Pasig Office Depot');

  // Capitals already typed stay: an initialism or a name like McDonald is never lowered.
  await dialog.getByRole('textbox', 'Name').fill('ALPHA PREMIER mcDonald opc');
  await expect(dialog.getByRole('textbox', 'Name')).toHaveValue('ALPHA PREMIER McDonald Opc');

  // Joining words stay small inside a name.
  await dialog.getByRole('textbox', 'Name').fill('alpha premier group of companies');
  await expect(dialog.getByRole('textbox', 'Name')).toHaveValue('Alpha Premier Group of Companies');

  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  await form.getByRole('combobox', 'Bill to').fill('springfield properties inc.');
  await form.getByRole('combobox', 'Attention').fill('ned flanders');
  await expect(form.getByRole('combobox', 'Bill to')).toHaveValue('Springfield Properties Inc.');
  await expect(form.getByRole('combobox', 'Attention')).toHaveValue('Ned Flanders');
});

test('needs a name for a new record', async ({ app, screen }) => {
  await app.open('/#directory');
  await show(screen, 'Vendors 4');
  await screen.getByRole('button', 'Add record').tap();
  const dialog = screen.getByRole('dialog', 'Add record');

  await dialog.getByRole('button', 'Add record').tap();

  await expect(dialog.getByRole('alert')).toHaveText('Enter a name for the record.');
  // The field it is about is marked and has the focus, and typing in it clears the mark.
  const name = dialog.getByRole('textbox', 'Name');

  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toBeFocused();
  await expect(dialog.getByRole('textbox', 'TIN')).not.toHaveAttribute('aria-invalid', 'true');
  await name.fill('Ortigas Dental Clinic');
  await expect(name).not.toHaveAttribute('aria-invalid', 'true');
});

test('refuses a second vendor with a name already in use', async ({ app, screen }) => {
  await app.open('/#directory');
  await show(screen, 'Vendors 4');
  await screen.getByRole('button', 'Add record').tap();
  const dialog = screen.getByRole('dialog', 'Add record');

  // Names are compared without regard to case.
  await dialog.getByRole('textbox', 'Name').fill('manila electric company (meralco)');
  await dialog.getByRole('button', 'Add record').tap();

  await expect(dialog.getByRole('alert')).toHaveText('V-001 already has that name.');
  await expect(dialog.getByRole('textbox', 'Name')).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByRole('textbox', 'Name')).toBeFocused();
  await dialog.getByRole('button', 'Cancel').tap();
  await expect(screen.getByRole('button', 'Vendors 4')).toBeVisible();
});

test('edits a record', async ({ app, screen }) => {
  await app.open('/#directory');
  await show(screen, 'Vendors 4');
  const row = screen.getByRole('table', 'Directory').getByRole('row', /^V-002 /);

  await row.getByRole('button', 'Actions for V-002').tap();
  await screen.getByRole('menuitem', 'Edit…').tap();
  const dialog = screen.getByRole('dialog', /V-002/);

  await dialog.getByRole('textbox', 'Address').fill('Katipunan Road, Quezon City');
  await dialog.getByRole('button', /^Save/).tap();

  await expect(row).toContainText('Katipunan Road, Quezon City');
});

test('opens a record from its row, saves it under the same code and type, and logs the change', async ({ app, screen }) => {
  await app.open('/#directory');
  await show(screen, 'Vendors 4');
  const row = screen.getByRole('table', 'Directory').getByRole('row', /^V-002 /);

  await row.tap();
  const dialog = screen.getByRole('dialog', 'Edit V-002');

  await expect(dialog.getByText('Keeps code V-002.')).toBeVisible();
  await expect(dialog.getByRole('textbox', 'Name')).toHaveValue('Manila Water Company');
  await dialog.getByRole('textbox', 'Address').fill('Katipunan Road, Quezon City');
  await dialog.getByRole('button', 'Save changes').tap();

  await expect(screen.getByRole('dialog', 'V-002 updated.')).toBeVisible();
  await expect(row).toContainText('Katipunan Road, Quezon City');

  // A record keeps its type: a vendor cannot become a client.
  await row.tap();
  const again = screen.getByRole('dialog', 'Edit V-002');

  await again.getByRole('combobox', 'Type').tap();
  await screen.getByRole('option', 'Client').tap();
  await again.getByRole('button', 'Save changes').tap();
  // Not about one field: the sentence is said, and no field is marked.
  await expect(again.getByRole('alert')).toHaveText('V-002 is a vendor; add a new record to change its type.');
  await expect(again.getByRole('textbox', 'Name')).not.toHaveAttribute('aria-invalid', 'true');
  await again.getByRole('button', 'Cancel').tap();
  await expect(row).toContainText('Vendor');

  await app.open('/#activity');
  const entries = await directoryLog(screen);

  await expect(entries.getByRole('listitem')).toHaveCount(1);
  await expect(entries.getByText('V-002 Manila Water Company updated.')).toBeVisible();
});

test('removes an unused record after asking, and one a document uses after saying which documents name it', async ({ app, screen }) => {
  await app.open('/#directory');
  await show(screen, 'Vendors 4');
  const directory = screen.getByRole('table', 'Directory');

  await directory.getByRole('button', 'Actions for V-002').tap();
  await screen.getByRole('menuitem', 'Remove…').tap();
  await screen.getByRole('alertdialog', /V-002/).getByRole('checkbox', 'I understand this can’t be undone').tap();
  await screen.getByRole('alertdialog', /V-002/).getByRole('button', /^Remove/).tap();

  await expect(directory.getByRole('row', /^V-002 /)).toBeHidden();
  await expect(screen.getByRole('button', 'Vendors 3')).toBeVisible();

  // A voucher names V-001: it can still go, once the person is told what keeps naming it.
  await directory.getByRole('button', 'Actions for V-001').tap();
  await screen.getByRole('menuitem', 'Remove…').tap();
  const used = screen.getByRole('alertdialog', 'Remove V-001?');

  await expect(used.getByText(/It is named on CV records: they keep what was saved on them/)).toBeVisible();
  await used.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await used.getByRole('button', 'Remove record').tap();
  await expect(screen.getByRole('dialog', 'V-001 removed.')).toBeVisible();
  await expect(directory.getByRole('row', /^V-001 /)).toBeHidden();
  await expect(screen.getByRole('button', 'Vendors 2')).toBeVisible();
});

test('says what removing a record does, keeps it on cancel, and logs the removal', async ({ app, screen }) => {
  await app.open('/#directory');
  await show(screen, 'Vendors 4');
  const directory = screen.getByRole('table', 'Directory');

  await directory.getByRole('button', 'Actions for V-002').tap();
  await screen.getByRole('menuitem', 'Remove…').tap();
  const confirm = screen.getByRole('alertdialog', 'Remove V-002?');

  await expect(confirm.getByText('Manila Water Company is removed from the directory. Nothing refers to it yet, so no document changes.')).toBeVisible();
  await confirm.getByRole('button', 'Cancel').tap();
  await expect(directory.getByRole('row', /^V-002 /)).toBeVisible();

  await directory.getByRole('button', 'Actions for V-002').tap();
  await screen.getByRole('menuitem', 'Remove…').tap();
  await screen.getByRole('alertdialog', 'Remove V-002?').getByRole('checkbox', 'I understand this can’t be undone').tap();
  await screen.getByRole('alertdialog', 'Remove V-002?').getByRole('button', 'Remove record').tap();
  await expect(screen.getByRole('dialog', 'V-002 removed.')).toBeVisible();

  await app.open('/');
  await expect(screen.getByRole('button', /^Directory Records 10$/)).toBeVisible();

  await app.open('/#activity');
  const entries = await directoryLog(screen);

  await expect(entries.getByRole('listitem')).toHaveCount(1);
  await expect(entries.getByText('V-002 Manila Water Company removed from the directory.')).toBeVisible();
});

test('filters by type and searches', async ({ app, screen }) => {
  await app.open('/#directory');
  const directory = screen.getByRole('table', 'Directory');

  // It opens on the clients, with where each one's contract stands.
  await expect(directory.getByRole('row')).toHaveCount(4);
  await expect(directory.getByRole('row', /^C-002 Dela Cruz, Maria Teresa .*No contract/)).toBeVisible();

  await screen.getByRole('group', 'Show').getByRole('button', 'All 11').tap();
  await screen.getByRole('textbox', 'Search').fill('Pasig');

  await expect(directory.getByRole('row')).toHaveCount(2);
  await expect(directory.getByRole('row', /^V-001 Vendor Manila Electric Company \(Meralco\)/)).toBeVisible();
});

test('says when a search matches nothing, and clears it', async ({ app, screen }) => {
  await app.open('/#directory');
  const directory = screen.getByRole('table', 'Directory');

  await screen.getByRole('textbox', 'Search').fill('zzz');
  await expect(screen.getByText('Nothing matches “zzz”.')).toBeVisible();

  await screen.getByRole('button', 'Clear search').tap();
  await expect(screen.getByRole('textbox', 'Search')).toHaveValue('');
  await expect(directory.getByRole('row')).toHaveCount(4);
});

test('ticks several records and removes them together, after asking', async ({ app, screen }) => {
  await app.open('/#directory');
  await show(screen, 'Vendors 4');
  const directory = screen.getByRole('table', 'Directory');

  // V-001 is on a voucher, V-002 on nothing.
  await directory.getByRole('checkbox', 'Select V-001').tap();
  await directory.getByRole('checkbox', 'Select V-002').tap();
  await screen.getByRole('toolbar', 'Directory: selected').getByRole('button', 'Remove (2)…').tap();
  const asking = screen.getByRole('alertdialog', 'Remove 2 records?');

  await expect(asking).toContainText('V-001 is named on CV records: they keep what was saved on them');
  await asking.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await asking.getByRole('button', 'Remove records').tap();

  await expect(screen.getByRole('dialog', '2 records removed.')).toBeVisible();
  await expect(directory.getByRole('row', /^V-00[12] /)).toHaveCount(0);
  await expect(screen.getByRole('button', 'Vendors 2')).toBeVisible();
  await expect(screen.getByRole('toolbar', 'Directory: selected')).toBeHidden();
});

/** Opens a client's record from the register. */
async function openClient(app: WebApp, screen: Screen, title: string) {
  await app.open('/#directory');
  await screen.getByRole('table', 'Directory').getByRole('row', new RegExp(`^${title.slice(0, 5)} `)).tap();

  return screen.getByRole('dialog', title);
}

const NOVATEK = 'C-001 · Novatek BPO Solutions Inc.';

test('keeps a client’s contract with its signed copy, opens it, and says on Overview when it is about to end, until it is renewed', async ({ app, screen, browser }) => {
  const client = await openClient(app, screen, NOVATEK);

  await expect(client.getByText('No contract yet.')).toBeVisible();
  await client.getByRole('button', 'Add contract').tap();
  const form = client.getByRole('form', 'New contract');

  // The clients are mostly for a virtual office, so a contract starts as one.
  await expect(form.getByRole('combobox', 'What it is for')).toHaveValue('Virtual Office');
  await form.getByRole('textbox', 'Starts').fill('2025-12-01');
  await form.getByRole('textbox', 'Ends').fill('2025-11-30');
  await form.getByRole('button', 'Choose signed copy…').setInputFiles('e2e/support/fixtures/medical-certificate.pdf');
  await expect(form.getByText('medical-certificate.pdf')).toBeVisible();
  await form.getByRole('button', 'Save contract').tap();
  await expect(form.getByRole('alert')).toHaveText('The contract ends before it starts.');
  await expect(form.getByRole('textbox', 'Ends')).toHaveAttribute('aria-invalid', 'true');
  await form.getByRole('textbox', 'Ends').fill('2026-11-30');
  await form.getByRole('button', 'Save contract').tap();

  const contract = client.getByRole('list', 'Contracts').getByRole('listitem').first();

  await expect(contract).toContainText('Dec 1, 2025 to Nov 30, 2026');
  await expect(contract).toContainText('Ends soon');

  // It is there after a reload, and its signed copy opens.
  await app.open('/?again#directory');
  await expect(screen.getByRole('table', 'Directory').getByRole('row', /^C-001 .*Nov 30, 2026 Ends soon/)).toBeVisible();
  await screen.getByRole('table', 'Directory').getByRole('row', /^C-001 /).tap();
  await expect(contract.getByRole('button', 'Open medical-certificate.pdf')).toBeVisible();
  expect(await browser.evaluate(`new Promise((done) => {
    const open = window.open;
    window.open = () => ({ location: { set href(url) { window.open = open; fetch(url).then((r) => r.text()).then((t) => done(t.slice(0, 5))); } }, close() {} });
    document.querySelector('[aria-label="Open medical-certificate.pdf"]').click();
  })`)).toBe('%PDF-');
  await client.getByRole('button', 'Close').tap();

  await app.open('/#overview');
  await screen.getByRole('button', /Virtual Office contract ends Nov 30, 2026/).tap();
  await expect(client).toBeVisible();

  // The renewal starts the day after, for as long again.
  await client.getByRole('button', 'Renew…').tap();
  await expect(form.getByRole('textbox', 'Starts')).toHaveValue('2026-12-01');
  await expect(form.getByRole('textbox', 'Ends')).toHaveValue('2027-11-30');
  await form.getByRole('button', 'Save contract').tap();
  await expect(client.getByRole('list', 'Contracts').getByRole('listitem')).toHaveCount(2);
  await expect(client.getByText('Ends soon')).toHaveCount(0);
  await expect(client.getByRole('button', 'Renew…')).toHaveCount(1);
  await client.getByRole('button', 'Close').tap();
  await app.open('/#overview');
  await expect(screen.getByText(/Virtual Office contract ends/)).toHaveCount(0);

  await app.open('/#activity');
  await expect((await directoryLog(screen)).getByText('C-001 Novatek BPO Solutions Inc.: Virtual Office contract added, Dec 1, 2026 to Nov 30, 2027.')).toBeVisible();
});

test('edits and removes a contract', async ({ app, screen }) => {
  const client = await openClient(app, screen, NOVATEK);
  const contracts = client.getByRole('list', 'Contracts');

  await client.getByRole('button', 'Add contract').tap();
  await client.getByRole('form', 'New contract').getByRole('button', 'Save contract').tap();
  await expect(contracts).toContainText('from Nov 2, 2026');
  await expect(contracts).toContainText('No signed copy yet.');

  await client.getByRole('button', 'Edit the Virtual Office contract').tap();
  const form = client.getByRole('form', 'Edit contract');

  await form.getByRole('textbox', 'Ends').fill('2027-11-01');
  await form.getByRole('textbox', 'Notes').fill('Two months paid ahead');
  await form.getByRole('button', 'Save contract').tap();
  await expect(contracts).toContainText('Nov 2, 2026 to Nov 1, 2027');
  await expect(contracts).toContainText('Two months paid ahead');

  await client.getByRole('button', 'Remove the Virtual Office contract').tap();
  const asking = screen.getByRole('alertdialog', 'Remove the Virtual Office contract?');

  await asking.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await asking.getByRole('button', 'Remove contract').tap();
  await expect(client.getByText('No contract yet.')).toBeVisible();
});

test('keeps a client’s documents, says when one has expired, and removes one', async ({ app, screen }) => {
  const client = await openClient(app, screen, NOVATEK);

  await client.getByRole('button', 'Add document').tap();
  const form = client.getByRole('form', 'New document');

  await form.getByRole('button', 'Save document').tap();
  await expect(form.getByRole('alert')).toHaveText('Enter what the document is.');
  await form.getByRole('combobox', 'What it is').fill('Business Permit');
  await form.getByRole('textbox', 'Valid until').fill('2026-10-31');
  await form.getByRole('button', 'Save document').tap();
  await expect(form.getByRole('alert')).toHaveText('Choose the file to keep.');
  await form.getByRole('button', 'Choose file…').setInputFiles('shared/logo.png');
  await form.getByRole('button', 'Save document').tap();

  const permit = client.getByRole('list', 'Documents').getByRole('listitem', 'Business Permit');

  await expect(permit).toContainText('valid until Oct 31, 2026');
  await expect(permit).toContainText('Expired');
  await expect(permit.getByRole('button', 'Open logo.png')).toBeVisible();

  await permit.getByRole('button', 'Remove Business Permit').tap();
  const asking = screen.getByRole('alertdialog', 'Remove Business Permit?');

  await asking.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await asking.getByRole('button', 'Remove document').tap();
  await expect(client.getByText('IDs, permits and registrations go here.')).toBeVisible();
});

test('adds a client from what they were billed, with their statements and when monthly billing ends', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const statement = screen.getByRole('form', 'New statement');

  await statement.getByRole('combobox', 'Bill to').fill('Sunrise Bakeshop Co.');
  await statement.getByRole('textbox', 'Address').fill('12 Kalayaan Ave., Makati City');
  await statement.getByRole('combobox', 'Attention').fill('Rosa Lim');
  await statement.getByRole('combobox', 'Line 1 description').fill('Virtual office, November 2026');
  await statement.getByRole('textbox', 'Line 1 quantity').fill('1');
  await statement.getByRole('textbox', 'Line 1 unit price').fill('1500');
  await statement.getByRole('checkbox', 'Bill every month').tap();
  await statement.getByRole('textbox', 'Contract ends').fill('2026-12-31');
  await statement.getByRole('button', 'Save and mark as sent').tap();
  await expect(screen.getByRole('tab', 'Monthly clients 1')).toBeVisible();

  await app.open('/#directory');
  await screen.getByRole('button', 'Add Sunrise Bakeshop Co.').tap();
  const dialog = screen.getByRole('dialog', 'Add record');

  await expect(dialog.getByRole('textbox', 'Address')).toHaveValue('12 Kalayaan Ave., Makati City');
  await expect(dialog.getByRole('textbox', 'Attention')).toHaveValue('Rosa Lim');
  await dialog.getByRole('button', 'Add record').tap();

  const client = screen.getByRole('dialog', 'C-004 · Sunrise Bakeshop Co.');

  await expect(client.getByText(/^Billed every month until Dec 31, 2026/)).toBeVisible();
  await expect(client.getByRole('list', 'Latest statements')).toContainText('₱1,500.00');

  // Their first contract ends when billing them does. One that ends later says so, and moves billing with a tap.
  await client.getByRole('button', 'Add contract').tap();
  const form = client.getByRole('form', 'New contract');

  await expect(form.getByRole('textbox', 'Ends')).toHaveValue('2026-12-31');
  await form.getByRole('textbox', 'Ends').fill('2027-10-31');
  await form.getByRole('button', 'Save contract').tap();
  await expect(client.getByText('Their contract ends Oct 31, 2027.')).toBeVisible();
  await client.getByRole('button', 'Bill until Oct 31, 2027').tap();
  await expect(client.getByText(/^Billed every month until Oct 31, 2027/)).toBeVisible();
  await client.getByRole('button', 'Close').tap();
  await expect(screen.getByRole('button', 'Add Sunrise Bakeshop Co.')).toBeHidden();

  // Go to a screen finds the client by who to talk to.
  await screen.getByRole('navigation', 'Keystone').getByRole('button', /^Go to a screen/).tap();
  await screen.getByRole('combobox', 'Go to a screen').fill('Rosa');
  await screen.getByRole('option', /Sunrise Bakeshop/).tap();
  await expect(client).toBeVisible();
});
