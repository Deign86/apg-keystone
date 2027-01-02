import { basename } from 'node:path';
import { test, type Browser } from '@e2e-dev/web';
import { expect } from 'e2e';
import { tappedOn } from '../support/messages';
import { layoutProblems } from '../support/mobile';
import { pickSignatory } from '../support/signatory';

// Working the records on a phone and a tablet, as on the desktop: pickers and the options they open, dialogs that
// ask first, a file picked from the device and one saved to it, and a tap on today's board.

/** Whether the first element `selector` finds lies wholly on the screen. */
function onScreen(browser: Browser, selector: string) {
  return browser.evaluate((css: string) => {
    const box = document.querySelector(css)?.getBoundingClientRect();

    return !!box && box.left >= 0 && box.top >= 0 && box.right <= innerWidth + 0.5 && box.bottom <= innerHeight + 0.5;
  }, selector);
}

test('picks from a list that opens on the screen, each option big enough for a finger, and a date from the device’s picker', async ({ app, screen, browser }) => {
  await app.open('/#timekeeping');
  await screen.getByRole('combobox', 'Employee').tap();
  const options = screen.getByRole('listbox');

  await expect(options).toBeVisible();
  expect(await onScreen(browser, '[role="listbox"]')).toBe(true);
  const option = (await screen.getByRole('option', 'Angelica S. Bautista').boundingBox())!;

  expect(option.height).toBeGreaterThanOrEqual(44);
  await screen.getByRole('option', 'Angelica S. Bautista').tap();
  await expect(screen.getByRole('combobox', 'Employee')).toHaveText(/Angelica S\. Bautista/);

  // A date is typed in the device's own date picker, as a plain date field.
  const holiday = screen.getByRole('form', 'Add a holiday');

  await holiday.getByRole('textbox', 'Date').fill('2026-11-30');
  await holiday.getByRole('textbox', 'Holiday').fill('Bonifacio Day');
  await holiday.getByRole('button', 'Add holiday').tap();
  await expect(screen.getByRole('table', 'Holidays').getByRole('row', /^Nov 30, 2026 Bonifacio Day Kind Regular holiday/)).toBeVisible();
});

test('asks before voiding a voucher, in a dialog that fits the screen', async ({ app, screen, browser }) => {
  await app.open('/#vouchers');
  await screen.getByRole('table', 'Voucher register').getByRole('button', 'Actions for CV-2026-0141').tap();
  await screen.getByRole('menuitem', /^Void/).tap();
  const confirm = screen.getByRole('alertdialog');

  await expect(confirm).toBeVisible();
  expect(await onScreen(browser, '[role="alertdialog"]')).toBe(true);
  await confirm.getByRole('button', 'Cancel').tap();
  await expect(confirm).toBeHidden();
  await expect(screen.getByRole('table', 'Voucher register').getByRole('row', /^CV-2026-0141 .*For Approval/)).toBeVisible();
});

test('keeps the boxes to tick out of the way until Select, then a tap on a row ticks it', async ({ app, screen }) => {
  await app.open('/#billing');
  const register = screen.getByRole('table', 'Statements issued');

  await expect(register.getByRole('row', /^010099-2026 /)).toBeVisible();
  await expect(register.getByRole('checkbox')).toHaveCount(0);
  await screen.getByRole('button', 'Select in Statements issued').tap();
  await register.getByText('Harbor Point Logistics Corp.').first().tap();
  // Ticked, not opened in the form.
  await expect(register.getByRole('checkbox', 'Select 010099-2026')).toBeChecked();
  await expect(screen.getByRole('toolbar', 'Statements issued: selected')).toContainText('1 selected');
  await screen.getByRole('button', 'Done selecting in Statements issued').tap();
  await expect(register.getByRole('checkbox')).toHaveCount(0);
  await expect(screen.getByRole('toolbar', 'Statements issued: selected')).toBeHidden();
});

test('marks a statement paid by touch with a proof picked on the device, in a dialog that fits the screen', async ({ app, screen, browser }) => {
  await app.open('/#billing');
  const register = screen.getByRole('table', 'Statements issued');

  await register.getByRole('button', 'Actions for 010098-2026').tap();
  await screen.getByRole('menuitem', 'Mark paid…').tap();
  const asked = screen.getByRole('dialog', 'Mark 010098-2026 paid');

  await asked.getByRole('textbox', 'Amount received').fill('90000');
  await asked.getByRole('combobox', 'Why less than billed').fill('Bank charges');
  await asked.getByRole('button', 'Choose proof of payment…').setInputFiles('shared/logo.png');
  await expect(asked.getByText('logo.png')).toBeVisible();
  expect(await onScreen(browser, '[role="dialog"]')).toBe(true);
  await asked.getByRole('button', 'Mark paid').tap();
  await expect(asked).toBeHidden();
  await expect(register.getByRole('row', /^010098-2026 .*Paid/)).toBeVisible();
});

test('uploads a signature picked on the device, and saves a backup to the device and restores it from there', async ({ app, screen, browser }) => {
  await app.open('/#company');
  const panel = screen.getByRole('region', 'Signatures');

  await pickSignatory(screen, panel, 'Whose signature', 'D. Lazaro');
  await panel.getByRole('button', 'Upload signature…').setInputFiles('shared/logo.png');
  await expect(panel.getByRole('list', 'Signatures kept').getByRole('img', 'Signature of D. LAZARO')).toBeVisible();

  await app.open('/#data');
  const backup = await browser.waitForDownload(() => screen.getByRole('region', 'Back up').getByRole('button', 'Back up data…').tap());

  expect(backup.suggestedFilename).toBe('keystone-backup-2026-11-02.json');
  await screen.getByRole('region', 'Restore').getByRole('button', 'Restore from backup…').setInputFiles(backup.absolutePath);
  const ask = screen.getByRole('alertdialog', `Restore ${basename(backup.absolutePath)}?`);

  await expect(ask).toBeVisible();
  expect(await onScreen(browser, '[role="alertdialog"]')).toBe(true);
  await ask.getByRole('button', 'Cancel').tap();
  await expect(ask).toBeHidden();
});

test('times an employee in with a tap on today\'s board', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  await screen.getByRole('button', 'Time in Juan Miguel P. Reyes').tap();
  await screen.getByRole('form', 'Time in Juan Miguel P. Reyes').getByRole('button', 'Time in').tap();

  await expect(screen.getByText(/^1 of 4 employees timed in today/)).toBeVisible();
});

test('keeps its messages off the form being filled in, so the next tap reaches its button', async ({ app, screen, browser }) => {
  await app.open('/#timekeeping');
  const holiday = screen.getByRole('form', 'Add a holiday');

  // Each refusal is a message. Three would stack over Add holiday where a finger scrolls it to, at the foot of the screen.
  await holiday.getByRole('button', 'Add holiday').tap();
  await holiday.getByRole('button', 'Add holiday').tap();
  await holiday.getByRole('button', 'Add holiday').tap();
  await expect(holiday.getByRole('alert')).toHaveText('Enter the holiday\'s name.');
  expect(await tappedOn(browser, 'Add holiday')).toBe('Add holiday');
  await holiday.getByRole('textbox', 'Holiday').fill('Bonifacio Day');
  await holiday.getByRole('button', 'Add holiday').tap();
  await expect(screen.getByRole('table', 'Holidays').getByRole('row', /^Nov 2, 2026 Bonifacio Day Kind Regular holiday/)).toBeVisible();
});

test('searches and filters the directory, and opens a record from its row in a dialog that fits the screen', async ({ app, screen, browser }) => {
  await app.open('/#directory');
  await screen.getByRole('group', 'Show').getByRole('button', /^Employees/).tap();
  await screen.getByRole('textbox', 'Search').fill('Bautista');
  const register = screen.getByRole('table', 'Directory');

  await expect(register.getByRole('row')).toHaveCount(2);
  await register.getByRole('row', /^E-002 /).tap();
  const dialog = screen.getByRole('dialog', 'Edit E-002');

  await expect(dialog).toBeVisible();
  expect(await onScreen(browser, '[role="dialog"]')).toBe(true);
});

test('keeps a client’s contract and a document by touch, in a dialog that fits the screen', async ({ app, screen, browser }) => {
  await app.open('/#directory');
  await screen.getByRole('table', 'Directory').getByRole('row', /^C-001 /).tap();
  const client = screen.getByRole('dialog', 'C-001 · Novatek BPO Solutions Inc.');

  await client.getByRole('button', 'Add contract').tap();
  const contract = client.getByRole('form', 'New contract');

  await contract.getByRole('textbox', 'Ends').fill('2026-11-20');
  await contract.getByRole('button', 'Choose signed copy…').setInputFiles('e2e/support/fixtures/medical-certificate.pdf');
  expect(await layoutProblems(browser)).toEqual([]);
  await contract.getByRole('button', 'Save contract').tap();
  await expect(client.getByRole('list', 'Contracts')).toContainText('Nov 2, 2026 to Nov 20, 2026');

  await client.getByRole('button', 'Add document').tap();
  const paper = client.getByRole('form', 'New document');

  await paper.getByRole('combobox', 'What it is').fill('Valid ID');
  await paper.getByRole('button', 'Choose file…').setInputFiles('shared/logo.png');
  await paper.getByRole('button', 'Save document').tap();
  await expect(client.getByRole('list', 'Documents')).toContainText('Valid ID');
  expect(await layoutProblems(browser)).toEqual([]);

  await client.getByRole('button', 'Close').tap();
  // A tap goes through once what dims the screen behind the dialog is gone.
  await screen.getByRole('group', 'Show').getByRole('button', /^Clients/).tap();
  await expect(screen.getByRole('table', 'Directory').getByRole('row', /^C-001 /)).toContainText('Ends soon');
  expect(await layoutProblems(browser)).toEqual([]);
});
