import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { dayOf, JUAN, openWith, payOf } from '../support/employee-days';
import { layoutProblems } from '../support/mobile';

// Timekeeping and Payroll worked by a finger with something on them: the empty screens are walked in layout.e2e.ts.

test('times an employee out with their ID card, and corrects the day, from a phone or tablet', async ({ app, screen, browser }) => {
  await openWith(app, browser, 'timekeeping', { days: [dayOf(JUAN, '2026-11-02', '08:00', '')], cards: [{ emp: JUAN, card: '04A1B2C3' }] });
  expect(await layoutProblems(browser)).toEqual([]);
  const reader = screen.getByRole('form', 'Tap an ID card');

  await reader.getByRole('textbox', 'ID card').fill('04A1B2C3');
  await reader.getByRole('button', 'Time in or out').tap();
  await expect(reader.getByRole('status')).toHaveText('Juan Miguel P. Reyes timed out at 10:00 AM.');

  await screen.getByRole('button', 'Correct Juan Miguel P. Reyes\'s day').tap();
  const form = screen.getByRole('form', 'Correct Nov 2, 2026');

  await form.getByRole('textbox', 'Time out').fill('09:30');
  await form.getByRole('button', 'Save day').tap();
  await expect(form).toBeHidden();
  await expect(screen.getByRole('table', 'Today').getByRole('row', /^Juan Miguel P\. Reyes /)).toContainText('9:30 AM');
});

test('changes someone\'s pay for a cut-off, closes it and opens their payslip, from a phone or tablet', async ({ app, screen, browser }) => {
  await openWith(app, browser, 'payroll', {
    days: [dayOf(JUAN, '2026-10-30', '08:00', '17:00')],
    pay: [payOf(JUAN, 760, { sss: 0, philhealth: 0, pagibig: 0 })],
  });
  expect(await layoutProblems(browser)).toEqual([]);
  const actions = screen.getByRole('table', 'Cut-off').getByRole('button', 'Actions for Juan Miguel P. Reyes');

  await actions.tap();
  await screen.getByRole('menuitem', 'Edit pay for this cut-off…').tap();
  const form = screen.getByRole('form', 'Pay of Juan Miguel P. Reyes');

  await form.getByRole('textbox', 'Amount').fill('500');
  await form.getByRole('textbox', 'Reason').fill('Holiday bonus');
  await form.getByRole('button', 'Save changes').tap();
  await expect(form).toBeHidden();
  await screen.getByRole('button', 'Close cut-off').tap();
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱1,260.00 net, closed.')).toBeVisible();

  await actions.tap();
  await screen.getByRole('menuitem', 'Show payslip').tap();
  await expect(screen.getByRole('article', 'Payslip, Juan Miguel P. Reyes, Oct 16–31, 2026')).toContainText('Holiday bonus');
});
