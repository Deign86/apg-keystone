import { test } from '@e2e-dev/web';
import { expect } from 'e2e';

// Overview (packages/modules/overview). It shows only what the other screens contribute (waiting items, figures,
// findings, what "New" makes), so these tests also guard the contributions of Vouchers, Billing, Timekeeping and Payroll. The ID Maker is no longer installed (docs/adr/0046): nothing of it shows here, though its IDs stay saved.

test('says how the money is, and leaves out what other screens already count', async ({ app, screen }) => {
  await app.open('/#overview');

  await expect(screen.getByRole('heading', { name: 'Overview', level: 1 })).toBeVisible();
  await expect(screen.getByText('₱91,000.00 from Dela Cruz, Maria Teresa has been overdue since Oct 10, 2026.')).toBeVisible();
  const owed = screen.getByRole('region', 'Receivables outstanding');

  await expect(owed.getByText('₱677,627.50', { exact: true })).toBeVisible();
  await expect(owed.getByText('2 statements open · 1 overdue')).toBeVisible();
  await expect(owed).toContainText('Overdue ₱91,000.00');
  await expect(owed).toContainText('Not yet due ₱586,627.50');
  // What waits is listed, not counted again; the directory and the log have screens of their own.
  await expect(screen.getByText('Vouchers awaiting approval')).toBeHidden();
  await expect(screen.getByText('Directory records')).toBeHidden();
  await expect(screen.getByText('Recent activity')).toBeHidden();

  await owed.getByRole('button', 'Open Billing Statements').tap();
  await expect(screen.getByRole('heading', { name: 'Billing Statements', level: 1 })).toBeVisible();
});

test('lists what waits on you, and opens each one in its own screen', async ({ app, screen }) => {
  // Home counts the same items: the sample's voucher for approval and its two open statements. Its ID
  // card for printing waited in the ID Maker, which is no longer installed (docs/adr/0046).
  await app.open('/#home');
  await expect(screen.getByRole('heading', 'Waiting on you 3')).toBeVisible();

  await app.open('/#overview');
  const waiting = screen.getByRole('region', 'Waiting on you');

  await expect(waiting.getByRole('listitem')).toHaveCount(3);
  await waiting.getByRole('button', 'CV-2026-0141 Vergara & Associates Law Office · voucher ₱35,000.00 For Approval').tap();

  await expect(screen.getByRole('heading', { name: 'Check Vouchers', level: 1 })).toBeVisible();
  await expect(screen.getByRole('form', 'Editing CV-2026-0141')).toBeVisible();
});

test('starts any new document from the one New button', async ({ app, screen }) => {
  await app.open('/#overview');
  await screen.getByRole('button', { name: 'New', exact: true }).tap();
  await expect(screen.getByRole('menuitem')).toHaveText(['Check voucher', 'Request for funds', 'Budget proposal', 'Statement', 'Statement of account', 'Acknowledgement receipt', 'Excuse letter', 'Lead']);
  await screen.getByRole('menuitem', { name: 'Statement', exact: true }).tap();

  await expect(screen.getByRole('heading', { name: 'Billing Statements', level: 1 })).toBeVisible();
  await expect(screen.getByRole('form', 'New statement')).toBeVisible();
});

test('follows new work: an approved voucher leaves the waiting list', async ({ app, screen }) => {
  await app.open('/#vouchers');
  await screen.getByRole('button', 'Actions for CV-2026-0141').tap();
  await screen.getByRole('menuitem', 'Mark approved').tap();
  await expect(screen.getByRole('table', 'Voucher register').getByRole('row', /^CV-2026-0141 /).getByRole('cell', 'Approved')).toBeVisible();

  await app.open('/#overview');
  const waiting = screen.getByRole('region', 'Waiting on you');

  // The three the sample starts with, less the voucher approved.
  await expect(waiting.getByRole('listitem')).toHaveCount(2);
  await expect(waiting.getByRole('button', /^CV-2026-0141 /)).toBeHidden();
});

test('lists the five most urgent, and the rest in place', async ({ app, screen }) => {
  // Three wait in the sample; three vouchers more make six.
  await app.open('/#vouchers');
  await screen.getByRole('tab', /^Voucher entry/).tap();

  for (const no of ['888001', '888002', '888003']) {
    const form = screen.getByRole('form', 'New voucher');

    await expect(form.getByRole('textbox', 'CV No.')).toHaveValue(no);
    await form.getByRole('combobox', 'Payee').fill('Manila Electric Company (Meralco)');
    await form.getByRole('combobox', 'Line 1 description').fill('Office supplies');
    await form.getByRole('textbox', 'Line 1 amount').fill('100');
    await form.getByRole('button', 'Save and route for approval').tap();
    await expect(screen.getByRole('dialog', `${no} saved and routed for approval.`)).toBeVisible();
  }

  await app.open('/#overview');
  const waiting = screen.getByRole('region', 'Waiting on you');

  await expect(waiting.getByRole('listitem')).toHaveCount(5);
  await expect(waiting.getByRole('listitem').first()).toContainText('010098-2026');
  await waiting.getByRole('button', 'See all').tap();
  await expect(waiting.getByRole('listitem')).toHaveCount(6);
  await waiting.getByRole('button', 'Show the first 5').tap();
  await expect(waiting.getByRole('listitem')).toHaveCount(5);
});

test('starts a check voucher from New, putting away what was open', async ({ app, screen }) => {
  await app.open('/#vouchers');
  await screen.getByRole('table', 'Voucher register').getByRole('cell', 'CV-2026-0141').tap();
  await expect(screen.getByRole('form', 'Editing CV-2026-0141')).toBeVisible();

  // A form keeps its draft across screens, so only the button puts CV-2026-0141 away.
  await app.open('/#overview');
  await screen.getByRole('button', { name: 'New', exact: true }).tap();
  await screen.getByRole('menuitem', 'Check voucher').tap();

  await expect(screen.getByRole('heading', { name: 'Check Vouchers', level: 1 })).toBeVisible();
  await expect(screen.getByRole('form', 'New voucher').getByRole('textbox', 'CV No.')).toHaveValue('888001');

});

test('opens a statement from what waits on you', async ({ app, screen }) => {
  await app.open('/#overview');
  const waiting = screen.getByRole('region', 'Waiting on you');

  await waiting.getByRole('button', '010098-2026 Dela Cruz, Maria Teresa · due Oct 10, 2026 ₱91,000.00 Overdue').tap();

  await expect(screen.getByRole('heading', { name: 'Billing Statements', level: 1 })).toBeVisible();
  await expect(screen.getByRole('form', 'Editing 010098-2026')).toBeVisible();
});

test('says nothing is waiting once every voucher and statement is dealt with', async ({ app, screen }) => {
  await app.open('/#vouchers');
  await screen.getByRole('button', 'Actions for CV-2026-0141').tap();
  await screen.getByRole('menuitem', 'Mark approved').tap();
  await expect(screen.getByRole('table', 'Voucher register').getByRole('row', /^CV-2026-0141 /).getByRole('cell', 'Approved')).toBeVisible();

  await app.open('/#billing');

  for (const no of ['010098-2026', '010099-2026']) {
    await screen.getByRole('button', `Actions for ${no}`).tap();
    await screen.getByRole('menuitem', 'Mark paid…').tap();
    await screen.getByRole('dialog', /^Mark .* paid$/).getByRole('button', 'Mark paid').tap();
    await expect(screen.getByRole('table', 'Statements issued').getByRole('row', new RegExp(`^${no} `)).getByRole('cell', 'Paid')).toBeVisible();
  }

  await app.open('/#overview');
  const waiting = screen.getByRole('region', 'Waiting on you');

  await expect(waiting.getByRole('listitem')).toHaveCount(0);
  await expect(waiting.getByText('Nothing is waiting on you.')).toBeVisible();
  // With no finding left, the line under the title says the same.
  await expect(screen.getByText('Nothing is waiting on you.')).toHaveCount(2);
  await expect(screen.getByRole('region', 'Receivables outstanding').getByText('0 statements open · 0 overdue')).toBeVisible();

  await app.open('/');
  await expect(screen.getByRole('region', 'Waiting on you').getByRole('listitem')).toHaveCount(0);
});

test('shows who is in today and the last payroll among the figures', async ({ app, screen }) => {
  await app.open('/#overview');

  await expect(screen.getByRole('term').filter({ hasText: 'Employees in today' })).toBeVisible();
  await expect(screen.getByRole('definition').filter({ hasText: '0 of 4' })).toBeVisible();
  await expect(screen.getByRole('definition').filter({ hasText: '0 late' })).toBeVisible();
  await expect(screen.getByRole('term').filter({ hasText: 'Last payroll' })).toBeVisible();
  await expect(screen.getByRole('definition').filter({ hasText: 'No cut-off closed yet' })).toBeVisible();

  // The clock starts at 10:00, so anyone timed in now is late.
  await app.open('/#timekeeping');
  await screen.getByRole('table', 'Today').getByRole('button', 'Time in Angelica S. Bautista').tap();
  await screen.getByRole('form', 'Time in Angelica S. Bautista').getByRole('button', 'Time in').tap();
  await expect(screen.getByText(/^1 of 4 employees timed in today\./)).toBeVisible();

  await app.open('/#overview');
  await expect(screen.getByRole('definition').filter({ hasText: '1 of 4' })).toBeVisible();
  await expect(screen.getByRole('definition').filter({ hasText: '1 late' })).toBeVisible();
});
