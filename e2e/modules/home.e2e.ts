import { test } from '@e2e-dev/web';
import { expect } from 'e2e';

// Home (packages/modules/home): the hub, with the greeting, the date and the clock, what waits on you, a tile per screen
// that is on Home in the rail's groups, and a shortcut per connected system. Findings show on Overview and on their own
// screens, not here.

test('greets with the date and the time of day, and no finding under the greeting', async ({ app, screen }) => {
  await app.open('/');

  await expect(screen.getByText('Monday, November 2, 2026')).toBeVisible();
  await expect(screen.getByRole('heading', { name: 'Good morning', level: 1 })).toBeVisible();
  await expect(screen.getByText('₱91,000.00 from Dela Cruz, Maria Teresa has been overdue since Oct 10, 2026.')).toBeHidden();
  await app.open('/#overview');
  await expect(screen.getByText('₱91,000.00 from Dela Cruz, Maria Teresa has been overdue since Oct 10, 2026.')).toBeVisible();
});

test('shows what waits on you first, and opens it in its own screen', async ({ app, screen }) => {
  await app.open('/');
  const waiting = screen.getByRole('region', 'Waiting on you');

  await expect(waiting.getByRole('listitem')).toHaveCount(3);
  await expect(waiting.getByRole('listitem').first()).toContainText('010098-2026 Overdue ₱91,000.00 Dela Cruz, Maria Teresa · due Oct 10, 2026');
  await waiting.getByRole('button', /^CV-2026-0141 /).tap();

  await expect(screen.getByRole('form', 'Editing CV-2026-0141')).toBeVisible();
});

test('has a tile for each screen, in the rail\'s groups, with its figure, that opens it', async ({ app, screen }) => {
  await app.open('/');
  const main = screen.getByRole('list', 'Main screens');
  const finance = screen.getByRole('region', 'Finance');
  const people = screen.getByRole('region', 'People');

  // One per screen on Home, Acknowledgement Receipts' among them (docs/adr/0054). Interns and the Daily Progress Report
  // are hidden (docs/adr/0082) and IDs have no screen (docs/adr/0079): their desktop apps are among the connected
  // systems. Budget Proposals' shows
  // here, where nobody signs in; signed in, only for a member the CEO gives it to (docs/adr/0059).
  await expect(main.getByRole('listitem')).toHaveCount(2);
  await expect(finance.getByRole('listitem')).toHaveCount(6);
  await expect(people.getByRole('listitem')).toHaveCount(5);
  await expect(finance.getByRole('button', /^Budget Proposals Your proposals 0$/)).toBeVisible();
  await expect(finance.getByRole('button', /^Acknowledgement Receipts Issued 0$/)).toBeVisible();
  await expect(finance.getByRole('button', /^Check Vouchers Awaiting approval 1$/)).toBeVisible();
  await expect(finance.getByRole('button', /^Requests for Funds Waiting for a decision 0$/)).toBeVisible();
  await expect(finance.getByRole('button', /^Billing Statements Outstanding ₱677,627\.50$/)).toBeVisible();
  await expect(people.getByRole('button', /^ID Maker /)).toBeHidden();
  await expect(people.getByRole('button', /^Directory Records 11$/)).toBeVisible();
  await expect(people.getByRole('button', /^Timekeeping In today 0 of 4$/)).toBeVisible();
  await expect(people.getByRole('button', /^Excuse Letters Waiting for HR 0$/)).toBeVisible();
  await expect(people.getByRole('button', /^Payroll On payroll 0$/)).toBeVisible();
  await expect(people.getByRole('button', /^Property Leads To call 0$/)).toBeVisible();

  await finance.getByRole('button', /^Billing Statements /).tap();

  await expect(screen.getByRole('heading', { name: 'Billing Statements', level: 1 })).toBeVisible();
});

test('a tile follows the data: a voucher saved shows in its figure', async ({ app, screen }) => {
  await app.open('/#vouchers');
  // The form is on its own tab, beside the register.
  await screen.getByRole('tab', /^Voucher entry/).tap();
  const form = screen.getByRole('form', 'New voucher');

  await form.getByRole('combobox', 'Payee').fill('Manila Electric Company (Meralco)');
  await form.getByRole('combobox', 'Line 1 description').fill('Office supplies for November');
  await form.getByRole('textbox', 'Line 1 amount').fill('1250.50');
  await form.getByRole('button', 'Save and route for approval').tap();
  await expect(screen.getByRole('dialog', '888001 saved and routed for approval.')).toBeVisible();

  await app.open('/');

  await expect(screen.getByRole('button', /^Check Vouchers Awaiting approval 2$/)).toBeVisible();
});

test('Overview and the Activity Log are small links that open their screens', async ({ app, screen }) => {
  await app.open('/');
  const links = screen.getByRole('list', 'Main screens');

  await links.getByRole('button', { name: 'Overview', exact: true }).tap();

  await expect(screen.getByRole('heading', { name: 'Overview', level: 1 })).toBeVisible();

  await app.open('/');
  await links.getByRole('button', { name: 'Activity Log', exact: true }).tap();

  await expect(screen.getByRole('heading', { name: 'Activity Log', level: 1 })).toBeVisible();
  await expect(screen.getByText('6 entries. The last was on Oct 26, 2026.')).toBeVisible();
});

test('has a shortcut to each connected system', async ({ app, screen }) => {
  await app.open('/');
  const shortcuts = screen.getByRole('region', 'Connected systems');

  await expect(screen.getByRole('heading', { name: 'Connected systems', level: 2 })).toBeVisible();
  await expect(screen.getByText('Shortcuts to the other APG apps.')).toBeVisible();
  await expect(shortcuts.getByRole('listitem')).toHaveCount(8);
  await expect(shortcuts.getByRole('button', 'Open Attendance Tracker')).toBeVisible();
  await expect(shortcuts.getByRole('button', 'Open Alpha Premier ID Maker')).toBeVisible();
  await expect(shortcuts.getByRole('button', 'Open Alpha Branding Studio')).toBeVisible();
  await expect(shortcuts.getByRole('button', 'Open APG Website')).toBeVisible();
  await expect(shortcuts.getByRole('button', 'Open Intern Systems')).toBeVisible();
  await expect(shortcuts.getByRole('button', 'Open APG List-It')).toBeVisible();
  await expect(shortcuts.getByRole('button', 'Open APG Map')).toBeVisible();
  await expect(shortcuts.getByRole('button', 'Open APG Post-It')).toBeVisible();
});
