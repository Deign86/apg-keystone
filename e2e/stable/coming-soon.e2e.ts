import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { dayOf, JUAN, openWith, payOf } from '../support/employee-days';
import { openSettings, settingsList } from '../support/rail';

// A release that is not a beta (e2e.stable.config.ts, docs/adr/0017): Home, with the connected systems, Check Vouchers,
// Requests for Funds (docs/adr/0021), Billing Statements and the Directory its clients come from, Statements of
// Account (docs/adr/0040), Budget Proposals (docs/adr/0059), Excuse Letters (docs/adr/0084), Timekeeping and Payroll (docs/adr/0090), Property Leads (docs/adr/0096), Settings (docs/adr/0081) with My Profile, This Device, Appearance, Preferences, User Accounts, and Bank Accounts and Company Details, which vouchers print from
// (docs/adr/0018), open; every other screen keeps its place in the rail and its tile on Home, marked, and shows
// behind "Coming soon" (docs/adr/0019).

test('opens Home with every tile, those coming soon marked, and the connected systems', async ({ app, screen }) => {
  await app.open('/');
  const tiles = screen.getByRole('main');

  // One per screen on Home. Interns and the Daily Progress Report are hidden (docs/adr/0082).
  await expect(screen.getByRole('list', 'Main screens').getByRole('listitem')).toHaveCount(2);
  await expect(screen.getByRole('region', 'Finance').getByRole('listitem')).toHaveCount(6);
  await expect(screen.getByRole('region', 'People').getByRole('listitem')).toHaveCount(5);
  await expect(tiles.getByRole('button', /^Budget Proposals Your proposals 0$/)).not.toContainText('Coming soon');
  await expect(tiles.getByRole('button', /^Interns /)).toBeHidden();
  await expect(tiles.getByRole('button', /^Daily Progress Report /)).toBeHidden();
  await expect(tiles.getByRole('button', /^Acknowledgement Receipts Issued 0$/)).not.toContainText('Coming soon');
  await expect(tiles.getByRole('button', /^Check Vouchers Awaiting approval 1$/)).toBeVisible();
  await expect(tiles.getByRole('button', /^Requests for Funds Waiting for a decision 0$/)).toBeVisible();
  await expect(tiles.getByRole('button', /^Billing Statements Outstanding/)).not.toContainText('Coming soon');
  await expect(tiles.getByRole('button', /^Timekeeping In today 0 of 4$/)).toBeVisible();
  await expect(tiles.getByRole('button', /^Payroll On payroll 0$/)).toBeVisible();
  await expect(tiles.getByRole('button', /^Overview Coming soon$/)).toBeVisible();
  await expect(tiles.getByRole('button', /^Excuse Letters Waiting for HR 0$/)).not.toContainText('Coming soon');
  await expect(tiles.getByRole('button', /^Property Leads To call 0$/)).toBeVisible();
  await expect(screen.getByText('Connected systems')).toBeVisible();
  await expect(screen.getByRole('button', 'Open Attendance Tracker')).toBeVisible();
});

test('marks every other screen in the rail and opens it on "Coming soon"', async ({ app, screen }) => {
  await app.open('/');
  const rail = screen.getByRole('navigation', 'Keystone');

  await rail.getByRole('button', 'Overview, coming soon').tap();

  await expect(screen.getByRole('heading', { name: 'Overview', level: 1 })).toBeVisible();
  await expect(screen.getByRole('heading', { name: 'Coming soon', level: 2 })).toBeVisible();
  await expect(screen.getByText('This screen hit a problem')).toBeHidden();

  await rail.getByRole('button', 'Activity Log, coming soon').tap();

  await expect(screen.getByRole('heading', { name: 'Activity Log', level: 1 })).toBeVisible();
  await expect(screen.getByRole('heading', { name: 'Coming soon', level: 2 })).toBeVisible();
});

test('opens Requests for Funds, Billing Statements, Statements of Account, Acknowledgement Receipts, the Directory, Excuse Letters, Timekeeping, Payroll, Property Leads and the pages of Settings but Backup and Data, unmarked', async ({ app, screen }) => {
  await app.open('/');
  const rail = screen.getByRole('navigation', 'Keystone');

  for (const title of ['Requests for Funds', 'Billing Statements', 'Statements of Account', 'Acknowledgement Receipts', 'Directory', 'Excuse Letters', 'Timekeeping', 'Payroll', 'Property Leads']) {
    await rail.getByRole('button', new RegExp(`${title}$`)).tap();

    await expect(screen.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    await expect(screen.getByRole('heading', { name: 'Coming soon', level: 2 })).toBeHidden();
  }

  for (const title of ['My Profile', 'This Device', 'Appearance', 'Preferences', 'Company Details', 'Bank Accounts', 'User Accounts']) {
    await openSettings(screen, title);

    await expect(screen.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    await expect(screen.getByRole('heading', { name: 'Coming soon', level: 2 })).toBeHidden();
  }

  await expect(settingsList(screen).last()).toHaveAccessibleName('Backup and Data, coming soon');
});

test('asks for funds, listing the expenses to be paid back by transfer', async ({ app, screen }) => {
  await app.open('/#funds');
  await screen.getByRole('tab', /^Request entry/).tap();
  const form = screen.getByRole('form', 'New request');

  await form.getByRole('textbox', 'What it is for').fill('Revolving fund, Nov 1 to 15');
  await form.getByRole('combobox', 'Line 1 description').fill('Pantry groceries');
  await form.getByRole('textbox', 'Line 1 amount').fill('3250.75');
  await form.getByRole('textbox', 'Bank').fill('BDO');
  await form.getByRole('textbox', 'Account name').fill('Liza Ramos');
  await form.getByRole('textbox', 'Account number').fill('0012 3456 7890');
  await form.getByRole('textbox', 'Requested by').fill('Ana Cruz');
  await form.getByRole('button', 'Send for approval').tap();

  await expect(screen.getByRole('dialog', 'RF-2026-0001 sent to the CEO for approval.')).toBeVisible();
});

test('saves a check voucher as before', async ({ app, screen }) => {
  await app.open('/#vouchers');
  // The form is on its own tab, beside the register.
  await screen.getByRole('tab', /^Voucher entry/).tap();
  const form = screen.getByRole('form', 'New voucher');

  await form.getByRole('combobox', 'Payee').fill('Manila Electric Company (Meralco)');
  await form.getByRole('combobox', 'Line 1 description').fill('Office supplies for November');
  await form.getByRole('textbox', 'Line 1 amount').fill('1250.50');
  await form.getByRole('button', 'Save and route for approval').tap();

  await expect(screen.getByRole('dialog', '888001 saved and routed for approval.')).toBeVisible();
});

test('issues a billing statement to a client the Directory keeps', async ({ app, screen }) => {
  await app.open('/#billing');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement');

  await form.getByRole('combobox', 'Bill to').fill('Novatek BPO Solutions Inc.');
  await form.getByRole('combobox', 'Line 1 description').fill('Virtual office, November');
  await form.getByRole('textbox', 'Line 1 unit price').fill('10000');
  await form.getByRole('button', 'Save and mark as sent').tap();
  await expect(screen.getByRole('dialog', '888110226 saved and marked as sent.')).toBeVisible();

  await screen.getByRole('tab', /^Statements issued/).tap();
  await expect(screen.getByRole('table', 'Statements issued').getByRole('row', /^888110226 Novatek BPO Solutions Inc\. .* Sent/)).toBeVisible();
});

test('times an employee in and closes a payroll in a release', async ({ app, screen, browser }) => {
  await openWith(app, browser, 'timekeeping', {
    days: [dayOf(JUAN, '2026-10-30', '08:00', '17:00')],
    pay: [payOf(JUAN, 760, { sss: 0, philhealth: 0, pagibig: 0 })],
  });
  await screen.getByRole('table', 'Today').getByRole('button', 'Time in Juan Miguel P. Reyes').tap();
  await screen.getByRole('form', 'Time in Juan Miguel P. Reyes').getByRole('button', 'Time in').tap();
  await expect(screen.getByText(/^1 of 4 employees timed in today\./)).toBeVisible();

  await screen.getByRole('navigation', 'Keystone').getByRole('button', /Payroll$/).tap();
  await screen.getByRole('button', 'Close cut-off').tap();
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱760.00 net, closed.')).toBeVisible();
});
