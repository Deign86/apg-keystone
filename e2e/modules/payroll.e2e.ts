import { readFile } from 'node:fs/promises';
import { test } from '@e2e-dev/web';
import { expect, type Locator, type Screen } from 'e2e';
import { ANGELICA, dayOf, JUAN as JUAN_CODE, openWith, payOf, RAFAEL } from '../support/employee-days';
import { faintPaperText, PDF_MOST_BYTES_A_PAGE, tinyPaperText } from '../support/paper';
import { pickSignatory, typeSignatory } from '../support/signatory';

// Payroll (packages/modules/payroll). The clock starts at 10:00 on Monday, Nov 2, 2026, so the cut-off to close is
// Oct 16–31, 2026 (11 standard working days). The sample data has four employees and no pay setups. The cut-off
// tests follow days recorded in Timekeeping onto this screen, so they name both.
//
// The regression cut-off is the one the engine's own tests (packages/modules/payroll/test/pay.test.ts), Timekeeping's
// (packages/modules/timekeeping/test/rules.test.ts) and the app's (apps/keystone/src/test/payroll.test.tsx) pin down:
// Juan at ₱760 a day, every kind of day once, ₱9,031.38 net.

/** Fills in Juan Miguel P. Reyes's pay setup with these fields and saves it. */
async function fillPay(form: Locator, fields: Record<string, string>) {
  for (const [label, value] of Object.entries(fields)) await form.getByRole('textbox', label).fill(value);
  await form.getByRole('button', 'Save pay setup').tap();
}

/** Opens Juan Miguel P. Reyes's pay setup from the list. */
async function openJuansPay(screen: Screen) {
  await screen.getByRole('table', 'Pay setup').getByRole('row', /Juan Miguel P\. Reyes/).tap();

  return screen.getByRole('form', 'Pay setup for Juan Miguel P. Reyes');
}

const JUAN = { 'Employee no.': 'APGCO-0013', 'Daily rate': '760', 'Incentives allowance': '1000', 'Special allowance': '150' };

/** With Timekeeping open, corrects Juan's days on Oct 16–31: [row, date as the form names it, in, out, overtime]. */
async function recordDays(screen: Screen, days: [RegExp, string, string, string, string?][]) {
  await screen.getByRole('combobox', 'Cut-off').tap();
  await screen.getByRole('option', 'Oct 16–31, 2026').tap();

  for (const [row, date, timeIn, timeOut, overtime] of days) {
    await screen.getByRole('table', 'Daily time record').getByRole('row', row).tap();
    const form = screen.getByRole('form', `Correct ${date}`);

    await form.getByRole('textbox', 'Time in').fill(timeIn);
    await form.getByRole('textbox', 'Time out').fill(timeOut);

    if (overtime) await form.getByRole('textbox', 'Approved overtime (hours)').fill(overtime);
    // A past day added by hand says why.
    await form.getByRole('textbox', 'Note').fill('From the logbook');
    await form.getByRole('button', 'Save day').tap();
    await expect(form).toBeHidden();
  }
}

async function addHoliday(screen: Screen, date: string, name: string, kind: 'Regular holiday' | 'Special non-working day') {
  const form = screen.getByRole('form', 'Add a holiday');

  await form.getByRole('textbox', 'Date').fill(date);
  await form.getByRole('textbox', 'Holiday').fill(name);
  await form.getByRole('combobox', 'Kind').tap();
  await screen.getByRole('option', kind).tap();
  await form.getByRole('button', 'Add holiday').tap();
}

/** Where the column headed `name` ends on the right, and where the sheet's paper does, as drawn on screen. */
async function rightEdges(sheet: Locator, name: string) {
  const column = await sheet.getByRole('columnheader', name).boundingBox();
  const paper = await sheet.boundingBox();

  return { column: column ? column.x + column.width : Infinity, paper: paper ? paper.x + paper.width : 0 };
}

test('HR sets each employee\'s own pay, and it needs a daily rate', async ({ app, screen }) => {
  await app.open('/#payroll');
  await expect(screen.getByText('No employee has a pay setup yet, so there is no payroll to run.')).toBeVisible();
  // With no one on the cut-off there is nothing to print yet: no payroll sheet, Print or Export PDF, only where they'll be.
  await expect(screen.getByText('The payroll sheet and payslips show here, to print or save as a PDF, once someone has pay set up.')).toBeVisible();
  await expect(screen.getByRole('article', 'Payroll sheet, Oct 16–31, 2026')).toBeHidden();
  await expect(screen.getByRole('button', 'Export PDF')).toBeHidden();

  const form = await openJuansPay(screen);

  await form.getByRole('button', 'Save pay setup').tap();
  await expect(form.getByRole('alert')).toHaveText('Enter Juan Miguel P. Reyes\'s daily rate.');
  // The field it is about is marked and has the focus, and typing in it clears the mark.
  const daily = form.getByRole('textbox', 'Daily rate');

  await expect(daily).toHaveAttribute('aria-invalid', 'true');
  await expect(daily).toBeFocused();
  await expect(form.getByRole('textbox', 'Employee no.')).not.toHaveAttribute('aria-invalid', 'true');
  await daily.fill('760');
  await expect(daily).not.toHaveAttribute('aria-invalid', 'true');

  await fillPay(form, { ...JUAN, SSS: '450' });
  await expect(screen.getByRole('dialog', 'Pay setup saved for Juan Miguel P. Reyes.')).toBeVisible();
  await expect(screen.getByRole('region', 'Payroll documents').getByRole('article', 'Payroll sheet, Oct 16–31, 2026')).toBeVisible();

  const row = screen.getByRole('table', 'Pay setup').getByRole('row', /Juan Miguel P\. Reyes/);

  await expect(row.getByRole('cell', 'APGCO-0013')).toBeVisible();
  await expect(row.getByRole('cell', '₱760.00')).toBeVisible();
  await expect(row.getByRole('cell', '₱1,000.00 + ₱150.00 a day')).toBeVisible();
  // His own SSS of 450, and the tables' PhilHealth (206.62 for the 16th to the 31st) and Pag-IBIG (100).
  await expect(row.getByRole('cell', '₱756.62')).toBeVisible();
  await expect(row.getByRole('cell', 'Cash')).toBeVisible();
});

test('edits pay from the row menu, refuses a rate it cannot read and an employee number in use, and shows how each is paid', async ({ app, screen }) => {
  await app.open('/#payroll');
  const setups = screen.getByRole('table', 'Pay setup');

  // Cancel saves nothing.
  await setups.getByRole('button', 'Actions for E-001').tap();
  await screen.getByRole('menuitem', 'Edit pay…').tap();
  let form = screen.getByRole('form', 'Pay setup for Juan Miguel P. Reyes');

  await form.getByRole('textbox', 'Daily rate').fill('760');
  await form.getByRole('button', 'Cancel').tap();
  await expect(form).toBeHidden();
  await expect(setups.getByRole('row', /Juan Miguel P\. Reyes/).getByRole('cell', 'Not set up')).toBeVisible();

  form = await openJuansPay(screen);
  await form.getByRole('textbox', 'Daily rate').fill('seven hundred');
  await form.getByRole('button', 'Save pay setup').tap();
  await expect(form.getByRole('alert')).toHaveText('Enter the daily rate as an amount in pesos.');
  await expect(form.getByRole('textbox', 'Daily rate')).toHaveAttribute('aria-invalid', 'true');
  await expect(form.getByRole('textbox', 'Daily rate')).toBeFocused();

  await fillPay(form, { ...JUAN, Bank: 'BDO', 'Account no.': '0012-3456-7890' });
  await expect(setups.getByRole('row', /Juan Miguel P\. Reyes/).getByRole('cell', 'BDO')).toBeVisible();

  // His payslip names the bank and the account, under their labels in capitals.
  await screen.getByRole('combobox', 'Show').tap();
  await screen.getByRole('option', 'Payslip: Juan Miguel P. Reyes').tap();
  const slip = screen.getByRole('article', 'Payslip, Juan Miguel P. Reyes, Oct 16–31, 2026');

  await expect(slip).toContainText('BANK BDO');
  await expect(slip).toContainText('ACCOUNT NO. 0012-3456-7890');

  // Two employees cannot share a number.
  await setups.getByRole('row', /Angelica S\. Bautista/).tap();
  form = screen.getByRole('form', 'Pay setup for Angelica S. Bautista');
  const employeeNo = form.getByRole('textbox', 'Employee no.');

  await employeeNo.fill('APGCO-0013');
  await form.getByRole('textbox', 'Daily rate').fill('900');
  await form.getByRole('button', 'Save pay setup').tap();
  await expect(form.getByRole('alert')).toHaveText('APGCO-0013 is already the employee number of Juan Miguel P. Reyes.');
  await expect(employeeNo).toHaveAttribute('aria-invalid', 'true');
  await expect(employeeNo).toBeFocused();
  await expect(form.getByRole('textbox', 'Daily rate')).not.toHaveAttribute('aria-invalid', 'true');

  // Anyone without a bank is paid in cash.
  await employeeNo.fill('APGCO-0021');
  await expect(employeeNo).not.toHaveAttribute('aria-invalid', 'true');
  await form.getByRole('button', 'Save pay setup').tap();
  await expect(form).toBeHidden();
  await expect(setups.getByRole('row', /Angelica S\. Bautista/).getByRole('cell', 'Cash')).toBeVisible();
});

test('takes an employee off the payroll only after asking, and a closed cut-off keeps their pay', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  await recordDays(screen, [[/^Fri · Oct 30 /, 'Oct 30, 2026', '08:00', '17:00']]);
  await app.open('/#payroll');
  const setups = screen.getByRole('table', 'Pay setup');

  // There is nothing to take off before a pay setup.
  await setups.getByRole('button', 'Actions for E-001').tap();
  await expect(screen.getByRole('menuitem', 'Take off payroll…')).toBeDisabled();
  await screen.getByRole('menuitem', 'Edit pay…').tap();
  await fillPay(screen.getByRole('form', 'Pay setup for Juan Miguel P. Reyes'), JUAN);
  await screen.getByRole('button', 'Close cut-off').tap();
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱1,190.88 net, closed.')).toBeVisible();

  await setups.getByRole('button', 'Actions for E-001').tap();
  await screen.getByRole('menuitem', 'Take off payroll…').tap();
  await screen.getByRole('alertdialog', 'Take Juan Miguel P. Reyes off the payroll?').getByRole('checkbox', 'I understand this can’t be undone').tap();
  await screen.getByRole('alertdialog', 'Take Juan Miguel P. Reyes off the payroll?').getByRole('button', 'Take off payroll').tap();
  await expect(screen.getByRole('dialog', 'Juan Miguel P. Reyes taken off the payroll. Closed cut-offs keep their pay.')).toBeVisible();
  await expect(setups.getByRole('row', /Juan Miguel P\. Reyes/).getByRole('cell', 'Not set up')).toBeVisible();

  // The closed cut-off still pays him what it did.
  await expect(screen.getByRole('table', 'Cut-off').getByRole('row', /^Juan Miguel P\. Reyes 1\/11 /)).toBeVisible();
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱1,190.88 net, closed.')).toBeVisible();

  await app.open('/#home');
  await expect(screen.getByRole('button', /^Payroll /)).toContainText('On payroll 0');

  await app.open('/#activity');
  await screen.getByRole('group', 'Module').getByRole('button', 'Payroll').tap();
  const entries = screen.getByRole('region', 'Entries').getByRole('listitem');

  await expect(entries).toHaveCount(3);
  await expect(entries).toContainText([
    'PAY Juan Miguel P. Reyes taken off the payroll. Closed cut-offs keep their pay.',
    'PAY Payroll for Oct 16–31, 2026 closed: 1 employee.',
    'PAY Pay set up for Juan Miguel P. Reyes.',
  ]);
});

test('refuses to close a cut-off with no one on it or before it ends, and sets up pay from the empty cut-off', async ({ app, screen }) => {
  await app.open('/#payroll');
  const cutoff = screen.getByRole('table', 'Cut-off');

  await screen.getByRole('button', 'Close cut-off').tap();
  await expect(screen.getByRole('dialog', 'Set up pay for at least one employee first.')).toBeVisible();

  await expect(screen.getByText('No one has a pay setup yet.')).toBeVisible();
  await screen.getByRole('button', 'Set up pay').tap();
  await fillPay(screen.getByRole('form', 'Pay setup for Juan Miguel P. Reyes'), JUAN);
  await expect(cutoff.getByRole('row', /^Juan Miguel P\. Reyes 0\/11 /)).toBeVisible();

  // The cut-off today falls in cannot be closed yet.
  await screen.getByRole('combobox', 'Cut-off').tap();
  await screen.getByRole('option', 'Nov 1–15, 2026').tap();
  await screen.getByRole('button', 'Close cut-off').tap();
  await expect(screen.getByRole('dialog', 'The Nov 1–15, 2026 cut-off ends Nov 15, 2026; close it from Nov 16, 2026.')).toBeVisible();

  // Still open: no day worked yet, so nothing is paid and nothing is taken off.
  await expect(screen.getByText('Nov 1–15, 2026: 1 employee, ₱0.00 net so far.')).toBeVisible();
});

test('shows the payroll sheet or one payslip, the sheet on a landscape A4 with every column on the paper, and saves it as a PDF', async ({ app, screen, browser }) => {
  await app.open('/#payroll');
  await fillPay(await openJuansPay(screen), JUAN);
  const show = screen.getByRole('combobox', 'Show');

  await expect(show).toHaveText('Payroll sheet');
  await show.tap();
  await screen.getByRole('option', 'Payslip: Juan Miguel P. Reyes').tap();
  await expect(screen.getByRole('article', 'Payslip, Juan Miguel P. Reyes, Oct 16–31, 2026')).toBeVisible();
  await expect(screen.getByRole('article', 'Payroll sheet, Oct 16–31, 2026')).toBeHidden();
  // Its labels included, nothing on either paper is smaller than 11px or fainter than 4.5:1.
  expect(await tinyPaperText(browser)).toEqual([]);
  expect(await faintPaperText(browser)).toEqual([]);

  await show.tap();
  await screen.getByRole('option', 'Payroll sheet').tap();
  const sheet = screen.getByRole('article', 'Payroll sheet, Oct 16–31, 2026');

  await expect(sheet).toBeVisible();
  expect(await tinyPaperText(browser)).toEqual([]);
  expect(await faintPaperText(browser)).toEqual([]);

  // 24 columns, wider than the paper even on its side: the table shrinks to fit across it, out to the last two.
  await expect(sheet).toHaveAttribute('data-print-orientation', 'landscape');

  for (const name of ['Net pay', 'Signature']) {
    await expect(sheet.getByRole('columnheader', name)).toBeVisible();
    const { column, paper } = await rightEdges(sheet, name);

    expect(column).toBeLessThanOrEqual(paper);
  }

  // The toast shows for 3.2 s and the download can finish later, so it is read while the download is awaited. Drawing
  // the sheet into a PDF takes several seconds on a busy machine.
  const file = await browser.waitForDownload(async () => {
    await screen.getByRole('button', 'Export PDF').tap();
    await expect(screen.getByRole('dialog', 'Saved Payroll Oct 16–31, 2026.pdf.')).toBeVisible({ timeout: 20_000 });
  });

  expect(file.suggestedFilename).toBe('Payroll Oct 16–31, 2026.pdf');

  // The same paper, on an A4 page turned on its side: 842 × 595 pt.
  const pdf = await readFile(file.absolutePath, 'latin1');
  const page = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf);

  expect(Number(page?.[1])).toBeCloseTo(841.89, 1);
  expect(Number(page?.[2])).toBeCloseTo(595.28, 1);
  // Drawn at print resolution and compressed: a few hundred kilobytes a page, not the tens of megabytes of raw pixels.
  expect(pdf.length).toBeLessThan(PDF_MOST_BYTES_A_PAGE);
});

// 1100 px is Keystone's narrowest window. The cut-off cannot show every column whole there, so it keeps Gross,
// Deductions and Net pay and leaves what adds up to Gross to the payroll sheet below, until the window has room.
test('keeps every figure of the cut-off whole in a narrow window, and shows its breakdown once there is room', async ({ app, screen, browser }) => {
  await browser.setViewport({ width: 1100, height: 800 });
  await app.open('/#timekeeping');
  await recordDays(screen, [[/^Fri · Oct 30 /, 'Oct 30, 2026', '08:00', '17:00']]);
  await app.open('/#payroll');
  await fillPay(await openJuansPay(screen), JUAN);
  const cutoff = screen.getByRole('table', 'Cut-off');

  await expect(cutoff.getByRole('row', 'Juan Miguel P. Reyes 1/11 ₱1,910.00 -₱719.12 ₱1,190.88 Actions for Juan Miguel P. Reyes')).toBeVisible();
  await expect(cutoff.getByRole('columnheader', 'Compensation')).toBeHidden();

  // Net pay ends inside the panel, where its Close cut-off button does, not past its edge.
  const netPay = await cutoff.getByRole('columnheader', 'Net pay').boundingBox();
  const panelEdge = await screen.getByRole('button', 'Close cut-off').boundingBox();

  expect((netPay?.x ?? 0) + (netPay?.width ?? Infinity)).toBeLessThanOrEqual((panelEdge?.x ?? 0) + (panelEdge?.width ?? 0));

  // Nothing but a long name is cut short with an ellipsis.
  const cutShort = await browser.evaluate(() => [...document.querySelectorAll<HTMLTableCellElement>('table[aria-label="Cut-off"] :is(th, td)')]
    .flatMap((c) => (c.cellIndex > 0 && c.scrollWidth > c.clientWidth ? [c.textContent] : [])));

  expect(cutShort).toEqual([]);

  await browser.setViewport({ width: 1600, height: 900 });
  await expect(cutoff.getByRole('row', 'Juan Miguel P. Reyes 1/11 ₱760.00 ₱1,150.00 ₱0.00 ₱0.00 ₱1,910.00 -₱719.12 ₱1,190.88 Actions for Juan Miguel P. Reyes')).toBeVisible();
});

test('closes and reopens a cut-off, and Overview and the Activity Log follow', async ({ app, screen }) => {
  await app.open('/#overview');
  await expect(screen.getByRole('definition').filter({ hasText: 'No cut-off closed yet' })).toBeVisible();

  await app.open('/#timekeeping');
  await recordDays(screen, [[/^Fri · Oct 30 /, 'Oct 30, 2026', '08:00', '17:00']]);
  await app.open('/#payroll');
  await fillPay(await openJuansPay(screen), JUAN);
  await screen.getByRole('button', 'Close cut-off').tap();
  await expect(screen.getByRole('dialog', 'Payroll for Oct 16–31, 2026 closed: 1 employee, ₱1,190.88 net.')).toBeVisible();

  // Overview's last payroll is the one just closed.
  await app.open('/#overview');
  await expect(screen.getByRole('definition').filter({ hasText: '₱1,190.88' })).toBeVisible();
  await expect(screen.getByRole('definition').filter({ hasText: 'Oct 16–31, 2026 · 1 employee' })).toBeVisible();

  await app.open('/#payroll');
  await screen.getByRole('button', 'Reopen cut-off').tap();
  await screen.getByRole('alertdialog', 'Reopen Oct 16–31, 2026?').getByRole('button', 'Reopen cut-off').tap();
  await expect(screen.getByRole('dialog', 'Payroll for Oct 16–31, 2026 reopened; it follows timekeeping and the pay setups again.')).toBeVisible();

  await app.open('/#overview');
  await expect(screen.getByRole('definition').filter({ hasText: 'No cut-off closed yet' })).toBeVisible();

  await app.open('/#activity');
  await screen.getByRole('group', 'Module').getByRole('button', 'Payroll').tap();
  const entries = screen.getByRole('region', 'Entries').getByRole('listitem');

  await expect(entries).toHaveCount(3);
  await expect(entries).toContainText([
    'PAY Payroll for Oct 16–31, 2026 reopened; it follows timekeeping and the pay setups again.',
    'PAY Payroll for Oct 16–31, 2026 closed: 1 employee.',
    'PAY Pay set up for Juan Miguel P. Reyes.',
  ]);
});

test('works out the monthly pay and the shares from the tables, and takes the employee\'s own instead', async ({ app, screen }) => {
  await app.open('/#payroll');
  let form = await openJuansPay(screen);

  // Empty fields show what they will be, in grey: 760 × 261 ÷ 12, and the tables on it, for the 16th to the 31st.
  await form.getByRole('textbox', 'Daily rate').fill('760');
  await expect(form.getByRole('textbox', 'Monthly pay basis')).toHaveAttribute('placeholder', '16530.00');
  await expect(form.getByRole('textbox', 'SSS')).toHaveAttribute('placeholder', '412.50');
  await expect(form.getByRole('textbox', 'PhilHealth')).toHaveAttribute('placeholder', '206.62');
  await expect(form.getByRole('textbox', 'Pag-IBIG')).toHaveAttribute('placeholder', '100.00');

  // Her own monthly pay moves every table share: SSS 5% of 25,000, PhilHealth 2.5%, Pag-IBIG at its cap; half each.
  await form.getByRole('textbox', 'Monthly pay basis').fill('25000');
  await expect(form.getByRole('textbox', 'SSS')).toHaveAttribute('placeholder', '625.00');
  await expect(form.getByRole('textbox', 'PhilHealth')).toHaveAttribute('placeholder', '312.50');
  await form.getByRole('button', 'Save pay setup').tap();

  const deductions = () => screen.getByRole('table', 'Pay setup').getByRole('row', /Juan Miguel P\. Reyes/).getByRole('cell', /^₱[\d,]+\.\d\d$/).last();

  await expect(deductions()).toHaveText('₱1,037.50');

  // His own SSS replaces the table's; the others stay on the tables.
  form = await openJuansPay(screen);
  await fillPay(form, { SSS: '450' });
  await expect(deductions()).toHaveText('₱862.50');

  // Clearing the monthly pay puts the other shares back on 760 × 261 ÷ 12.
  form = await openJuansPay(screen);
  await fillPay(form, { 'Monthly pay basis': '' });
  await expect(deductions()).toHaveText('₱756.62');
});

test('prices the regression cut-off from Timekeeping, closes it, and prints the payslip', async ({ app, screen, browser }) => {
  // Wide enough for the cut-off to show its breakdown of gross beside it.
  await browser.setViewport({ width: 1600, height: 900 });
  await app.open('/#timekeeping');
  await addHoliday(screen, '2026-10-29', 'Special day', 'Special non-working day');
  await addHoliday(screen, '2026-10-30', 'Regular day', 'Regular holiday');
  await recordDays(screen, [
    [/^Fri · Oct 16 /, 'Oct 16, 2026', '07:58', '17:00'],
    [/^Mon · Oct 19 /, 'Oct 19, 2026', '08:12', '17:00'],
    [/^Tue · Oct 20 /, 'Oct 20, 2026', '08:05', '17:00'],
    [/^Wed · Oct 21 /, 'Oct 21, 2026', '08:00', '19:00', '2'],
    [/^Thu · Oct 22 /, 'Oct 22, 2026', '12:30', '17:00'],
    [/^Mon · Oct 26 /, 'Oct 26, 2026', '07:50', '16:30'],
    [/^Tue · Oct 27 /, 'Oct 27, 2026', '08:20', '17:00'],
    [/^Wed · Oct 28 /, 'Oct 28, 2026', '08:10', '17:00'],
    [/^Thu · Oct 29 /, 'Oct 29, 2026', '08:00', '17:00'],
  ]);
  await expect(screen.getByText(/^9 of 11 working days worked so far · 1 absence · 1 half day · 7 hr late or undertime · 2 hr approved overtime\./)).toBeVisible();

  await app.open('/#payroll');
  await fillPay(await openJuansPay(screen), JUAN);

  // Days · compensation · allowances · late and half day · overtime · gross · deductions · net.
  const cutoff = screen.getByRole('table', 'Cut-off');

  await expect(cutoff.getByRole('row', 'Juan Miguel P. Reyes 10/11 ₱7,828.00 ₱2,350.00 -₱665.00 ₱237.50 ₱9,750.50 -₱719.12 ₱9,031.38 Actions for Juan Miguel P. Reyes')).toBeVisible();
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱9,031.38 net so far.')).toBeVisible();

  const sheet = screen.getByRole('article', 'Payroll sheet, Oct 16–31, 2026');

  await expect(sheet).toContainText('APGCO-0013');
  await expect(sheet).toContainText('9,750.50');
  await expect(sheet).toContainText('9,031.38');

  await screen.getByRole('button', 'Close cut-off').tap();
  await expect(screen.getByRole('dialog', 'Payroll for Oct 16–31, 2026 closed: 1 employee, ₱9,031.38 net.')).toBeVisible();
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱9,031.38 net, closed.')).toBeVisible();

  // The payslip shows late and the half day under deductions, and comes to the same net pay. Its totals' labels are
  // in capitals, on their gold bands.
  await cutoff.getByRole('row', /^Juan Miguel P\. Reyes /).tap();
  const slip = screen.getByRole('article', 'Payslip, Juan Miguel P. Reyes, Oct 16–31, 2026');

  await expect(slip).toContainText('TOTAL EARNINGS ₱10,415.50');
  await expect(slip).toContainText('TOTAL DEDUCTIONS ₱1,384.12');
  await expect(slip).toContainText('Late 190.00');
  await expect(slip).toContainText('Undertime 95.00');
  await expect(slip).toContainText('Half day 380.00');
  await expect(slip).toContainText('₱9,031.38');

  await app.open('/#overview');
  await expect(screen.getByRole('definition').filter({ hasText: '₱9,031.38' })).toBeVisible();
});

test('keeps a closed cut-off as it was when Timekeeping is corrected later, and reprices it once reopened', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  await recordDays(screen, [[/^Fri · Oct 30 /, 'Oct 30, 2026', '08:00', '17:00']]);
  await app.open('/#payroll');
  await fillPay(await openJuansPay(screen), JUAN);

  // One day: 760 + 1,000 + 150 = 1,910 gross, less the tables' 719.12.
  await screen.getByRole('button', 'Close cut-off').tap();
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱1,190.88 net, closed.')).toBeVisible();

  // A forgotten day is added in Timekeeping after the cut-off was closed.
  await app.open('/#timekeeping');
  await recordDays(screen, [[/^Thu · Oct 29 /, 'Oct 29, 2026', '08:00', '17:00']]);
  await app.open('/#payroll');
  await expect(screen.getByRole('table', 'Cut-off').getByRole('row', /^Juan Miguel P\. Reyes 1\/11 /)).toBeVisible();
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱1,190.88 net, closed.')).toBeVisible();

  await screen.getByRole('button', 'Reopen cut-off').tap();
  await screen.getByRole('alertdialog', 'Reopen Oct 16–31, 2026?').getByRole('button', 'Reopen cut-off').tap();

  // Two days now: 1,520 + 1,000 + 300 = 2,820 gross, less 719.12.
  await expect(screen.getByRole('table', 'Cut-off').getByRole('row', /^Juan Miguel P\. Reyes 2\/11 /)).toBeVisible();
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱2,100.88 net so far.')).toBeVisible();
});

test('shows on Home how many employees are on the payroll', async ({ app, screen }) => {
  await app.open('/#payroll');
  await fillPay(await openJuansPay(screen), JUAN);

  await app.open('/#home');
  await expect(screen.getByRole('button', /^Payroll /)).toContainText('On payroll 1');
});

test('names who signs the payroll sheet and payslips, and prints each one\'s e-signature only when ticked', async ({ app, screen }) => {
  // A signature kept for Rosa Lim on Company Details.
  await app.open('/#company');
  const panel = screen.getByRole('region', 'Signatures');

  await typeSignatory(screen, panel, 'Whose signature', 'Rosa Lim');
  await panel.getByRole('button', 'Draw signature…').tap();
  const pad = screen.getByRole('dialog', 'Signature of Rosa Lim');

  await pad.getByRole('img', 'Sign here').dragTo(pad.getByRole('button', 'Clear'));
  await pad.getByRole('button', 'Save signature').tap();
  await expect(screen.getByRole('dialog', 'Signature for Rosa Lim added.')).toBeVisible();

  await app.open('/#payroll');
  await fillPay(await openJuansPay(screen), JUAN);
  const docs = screen.getByRole('region', 'Payroll documents');
  const sheet = docs.getByRole('article', 'Payroll sheet, Oct 16–31, 2026');

  // Pay is signed for by hand (docs/adr/0063): the name prints, its e-signature only once ticked.
  await pickSignatory(screen, docs, 'Prepared by', 'ROSA LIM');
  await expect(sheet).toContainText(/Rosa Lim\s*Prepared by/i);
  await expect(docs.getByRole('checkbox', 'E-signature for Prepared by')).not.toBeChecked();
  await expect(sheet.getByRole('img', 'Signature of ROSA LIM')).toBeHidden();
  await docs.getByRole('checkbox', 'E-signature for Prepared by').tap();
  await expect(sheet.getByRole('img', 'Signature of ROSA LIM')).toBeVisible();

  // The payslip is prepared by the same person, signed the same way, and has its employee's own tick.
  await screen.getByRole('combobox', 'Show').tap();
  await screen.getByRole('option', 'Payslip: Juan Miguel P. Reyes').tap();
  const slip = docs.getByRole('article', 'Payslip, Juan Miguel P. Reyes, Oct 16–31, 2026');

  await expect(slip.getByRole('img', 'Signature of ROSA LIM')).toBeVisible();
  await expect(docs.getByRole('checkbox', 'E-signature for Employee signature')).not.toBeChecked();
  await expect(docs.getByRole('checkbox', 'E-signature for Checked by')).toBeHidden();
});

test('HR changes one person\'s pay for a cut-off, sees what each day cost, and closes them on their own', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  await recordDays(screen, [
    [/^Thu · Oct 29 /, 'Oct 29, 2026', '08:20', '17:00'],
    [/^Fri · Oct 30 /, 'Oct 30, 2026', '08:00', '17:00'],
  ]);
  await app.open('/#payroll');
  await fillPay(await openJuansPay(screen), JUAN);
  const cutoff = screen.getByRole('table', 'Cut-off');
  const actions = cutoff.getByRole('button', 'Actions for Juan Miguel P. Reyes');

  // Two days at 760 with their allowances, less an hour late (95) and the tables' 719.12.
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱2,005.88 net so far.')).toBeVisible();

  await actions.tap();
  await screen.getByRole('menuitem', 'Breakdown…').tap();
  const breakdown = screen.getByRole('dialog', 'Breakdown: Juan Miguel P. Reyes');

  await expect(breakdown.getByRole('listitem').filter({ hasText: 'Oct 29, 2026 · Late' })).toContainText('1 hour charged: in 8:20 AM, out 5:00 PM');
  await expect(breakdown.getByRole('listitem').filter({ hasText: 'Oct 29, 2026 · Late' })).toContainText('-₱95.00');
  await breakdown.getByRole('button', 'Close').tap();

  await actions.tap();
  await screen.getByRole('menuitem', 'Edit pay for this cut-off…').tap();
  const form = screen.getByRole('form', 'Pay of Juan Miguel P. Reyes');

  // What is worked out shows in grey, and what is typed counts at once.
  await expect(form.getByRole('textbox', 'Late')).toHaveAttribute('placeholder', '95.00');
  await form.getByRole('textbox', 'Late').fill('0');
  await form.getByRole('textbox', 'Amount').fill('500');
  await form.getByRole('button', 'Save changes').tap();
  await expect(form.getByRole('alert')).toHaveText('Say what the adjustment is for.');
  await expect(form.getByRole('textbox', 'Reason')).toBeFocused();
  await form.getByRole('textbox', 'Reason').fill('Holiday bonus');
  await expect(form.getByText('Earnings ₱3,320.00 · deductions ₱719.12 · net ₱2,600.88')).toBeVisible();
  await form.getByRole('button', 'Save changes').tap();
  await expect(form).toBeHidden();
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱2,600.88 net so far.')).toBeVisible();

  // The payslip names the adjustment.
  await actions.tap();
  await screen.getByRole('menuitem', 'Show payslip').tap();
  await expect(screen.getByRole('article', 'Payslip, Juan Miguel P. Reyes, Oct 16–31, 2026')).toContainText('Holiday bonus');

  // Angelica joins the payroll; Juan's pay is closed on its own, and hers stays open.
  await screen.getByRole('table', 'Pay setup').getByRole('row', /Angelica S\. Bautista/).tap();
  await fillPay(screen.getByRole('form', 'Pay setup for Angelica S. Bautista'), { 'Daily rate': '900' });
  await screen.getByRole('button', 'Select in Cut-off').tap();
  await cutoff.getByRole('checkbox', 'Select Juan Miguel P. Reyes').tap();
  await screen.getByRole('button', 'Close (1)').tap();
  await expect(screen.getByText('1 of 2 closed')).toBeVisible();
  await expect(screen.getByRole('table', 'All cut-offs').getByRole('row', /^Oct 16–31, 2026 · partly closed .* ₱2,600\.88/)).toBeVisible();
  await actions.tap();
  await expect(screen.getByRole('menuitem', 'Edit pay for this cut-off…')).toBeDisabled();
});

/** Juan's pay as JUAN types it, saved. */
const JUANS_PAY = payOf(JUAN_CODE, 760, { empNo: 'APGCO-0013', incentive: 1000, special: 150 });

/** Opens Juan's actions on the cut-off and picks one. */
async function onJuansPay(screen: Screen, action: string) {
  await screen.getByRole('table', 'Cut-off').getByRole('button', 'Actions for Juan Miguel P. Reyes').tap();
  await screen.getByRole('menuitem', action).tap();
}

test('charges an hour for each late arrival the week\'s grace does not cover, and the breakdown says which day used it', async ({ app, screen, browser }) => {
  await openWith(app, browser, 'payroll', {
    days: [
      dayOf(JUAN_CODE, '2026-10-20', '08:10', '17:00'),
      dayOf(JUAN_CODE, '2026-10-21', '08:10', '17:00'),
      dayOf(JUAN_CODE, '2026-10-26', '08:15', '17:00'),
    ],
    pay: [JUANS_PAY],
  });

  // Three days: 2,280 + 1,000 + 450, less one late hour (95) and the tables' 719.12. The same 8:10 is free once.
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱2,915.88 net so far.')).toBeVisible();
  await onJuansPay(screen, 'Breakdown…');
  const breakdown = screen.getByRole('dialog', 'Breakdown: Juan Miguel P. Reyes');
  const line = (day: string) => breakdown.getByRole('listitem').filter({ hasText: day });

  await expect(line('Oct 20, 2026')).toHaveText('Oct 20, 2026 · Grace This week\'s 15-minute grace: in 8:10 AM, out 5:00 PM ₱0.00');
  await expect(line('Oct 21, 2026')).toHaveText('Oct 21, 2026 · Late 1 hour charged: in 8:10 AM, out 5:00 PM -₱95.00');
  await expect(line('Oct 26, 2026')).toHaveText('Oct 26, 2026 · Grace This week\'s 15-minute grace: in 8:15 AM, out 5:00 PM ₱0.00');
  await expect(line('Oct 22, 2026')).toHaveText('Oct 22, 2026 · Absent No time in -₱760.00');
});

test('names who has a day with no time out before it is closed, and pays the day once Timekeeping has it', async ({ app, screen, browser }) => {
  await openWith(app, browser, 'payroll', { days: [dayOf(JUAN_CODE, '2026-10-30', '08:00', '')], pay: [JUANS_PAY] });
  const warning = screen.getByText('Not paid for a day with no time out: Juan Miguel P. Reyes. Add it in Timekeeping before closing.');

  await expect(warning).toBeVisible();
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱0.00 net so far.')).toBeVisible();

  await app.open('/#timekeeping');
  await recordDays(screen, [[/^Fri · Oct 30 /, 'Oct 30, 2026', '08:00', '17:00']]);
  await app.open('/#payroll');
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱1,190.88 net so far.')).toBeVisible();
  await expect(warning).toBeHidden();
});

test('takes an adjustment off the pay, refuses amounts it cannot read, and works the pay out again once emptied', async ({ app, screen, browser }) => {
  await openWith(app, browser, 'payroll', { days: [dayOf(JUAN_CODE, '2026-10-30', '08:00', '17:00')], pay: [JUANS_PAY] });
  await onJuansPay(screen, 'Edit pay for this cut-off…');
  const form = screen.getByRole('form', 'Pay of Juan Miguel P. Reyes');
  const save = form.getByRole('button', 'Save changes');

  await form.getByRole('textbox', 'Overtime pay').fill('two hours');
  await save.tap();
  await expect(form.getByRole('alert')).toHaveText('Enter Overtime pay as an amount in pesos.');
  await expect(form.getByRole('textbox', 'Overtime pay')).toBeFocused();
  await form.getByRole('textbox', 'Overtime pay').fill('');
  await form.getByRole('textbox', 'Amount').fill('minus 200');
  await save.tap();
  await expect(form.getByRole('alert')).toHaveText('Enter the adjustment as an amount in pesos, with a minus to take it off.');
  await expect(form.getByRole('textbox', 'Amount')).toBeFocused();

  await form.getByRole('textbox', 'Amount').fill('-200');
  await form.getByRole('textbox', 'Reason').fill('Lost ID card');
  await save.tap();
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱990.88 net so far.')).toBeVisible();
  await expect(screen.getByRole('table', 'Cut-off').getByRole('row', /^Juan Miguel P\. Reyes · changed /)).toBeVisible();

  // On the payslip it is a deduction, not an earning.
  await onJuansPay(screen, 'Show payslip');
  const slip = screen.getByRole('article', 'Payslip, Juan Miguel P. Reyes, Oct 16–31, 2026');

  await expect(slip.getByRole('row', 'Adjustment: Lost ID card 200.00')).toBeVisible();
  await expect(slip).toContainText('TOTAL DEDUCTIONS ₱919.12');

  await onJuansPay(screen, 'Edit pay for this cut-off…');
  await form.getByRole('textbox', 'Amount').fill('');
  await form.getByRole('textbox', 'Reason').fill('');
  await save.tap();
  await expect(screen.getByRole('dialog', 'Juan Miguel P. Reyes\'s Oct 16–31, 2026 pay is worked out again, with no changes.')).toBeVisible();
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱1,190.88 net so far.')).toBeVisible();
  await expect(screen.getByRole('table', 'Cut-off').getByRole('row', /^Juan Miguel P\. Reyes 1\/11 /)).toBeVisible();
});

test('pays each employee at their own rate, and reopens one of them without touching the other', async ({ app, screen, browser }) => {
  await openWith(app, browser, 'payroll', {
    days: [dayOf(JUAN_CODE, '2026-10-30', '08:00', '17:00'), dayOf(ANGELICA, '2026-10-30', '08:00', '17:00')],
    pay: [JUANS_PAY, payOf(ANGELICA, 900, { sss: 0, philhealth: 0, pagibig: 0 })],
  });
  const cutoff = screen.getByRole('table', 'Cut-off');

  // The same day worked: ₱760 a day for Juan, ₱900 for Angelica, who pays no shares here.
  await expect(cutoff.getByRole('row', /^Juan Miguel P\. Reyes 1\/11 .*₱1,190\.88 /)).toBeVisible();
  await expect(cutoff.getByRole('row', /^Angelica S\. Bautista 1\/11 .*₱900\.00 /)).toBeVisible();
  await screen.getByRole('button', 'Close cut-off').tap();
  await expect(screen.getByText('Oct 16–31, 2026: 2 employees, ₱2,090.88 net, closed.')).toBeVisible();

  await screen.getByRole('button', 'Select in Cut-off').tap();
  await cutoff.getByRole('checkbox', 'Select Angelica S. Bautista').tap();
  await screen.getByRole('button', 'Reopen (1)').tap();
  await expect(screen.getByText('1 of 2 closed')).toBeVisible();

  // A raise reaches only the one reopened.
  const setups = screen.getByRole('table', 'Pay setup');

  await setups.getByRole('row', /Angelica S\. Bautista/).tap();
  await fillPay(screen.getByRole('form', 'Pay setup for Angelica S. Bautista'), { 'Daily rate': '950' });
  await setups.getByRole('row', /Juan Miguel P\. Reyes/).tap();
  await fillPay(screen.getByRole('form', 'Pay setup for Juan Miguel P. Reyes'), { 'Daily rate': '800' });
  await expect(cutoff.getByRole('row', /^Angelica S\. Bautista 1\/11 .*₱950\.00 /)).toBeVisible();
  await expect(cutoff.getByRole('row', /^Juan Miguel P\. Reyes · closed 1\/11 .*₱1,190\.88 /)).toBeVisible();
  await screen.getByRole('button', 'Close cut-off').tap();
  await expect(screen.getByText('Oct 16–31, 2026: 2 employees, ₱2,140.88 net, closed.')).toBeVisible();
});

test('keeps a closed cut-off at its old rate, still there on reopening Keystone, and opens it from All cut-offs', async ({ app, screen, browser }) => {
  await openWith(app, browser, 'payroll', {
    days: [dayOf(JUAN_CODE, '2026-10-15', '08:00', '17:00'), dayOf(JUAN_CODE, '2026-10-30', '08:00', '17:00')],
    pay: [JUANS_PAY],
  });
  await screen.getByRole('button', 'Close cut-off').tap();
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱1,190.88 net, closed.')).toBeVisible();
  await fillPay(await openJuansPay(screen), { 'Daily rate': '800' });

  await app.open('/?again#payroll');
  await screen.getByRole('combobox', 'Cut-off').tap();
  await screen.getByRole('option', 'Oct 1–15, 2026').tap();
  await onJuansPay(screen, 'Show payslip');
  await expect(screen.getByRole('article', 'Payslip, Juan Miguel P. Reyes, Oct 1–15, 2026')).toContainText('RATE PER DAY ₱800.00');

  await screen.getByRole('table', 'All cut-offs').getByRole('row', /^Oct 16–31, 2026 /).tap();
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱1,190.88 net, closed.')).toBeVisible();
  await onJuansPay(screen, 'Show payslip');
  await expect(screen.getByRole('article', 'Payslip, Juan Miguel P. Reyes, Oct 16–31, 2026')).toContainText('RATE PER DAY ₱760.00');
});

test('puts holiday pay, housing and a salary advance on the payslip', async ({ app, screen, browser }) => {
  await openWith(app, browser, 'payroll', {
    days: [dayOf(JUAN_CODE, '2026-10-29', '08:00', '17:00'), dayOf(JUAN_CODE, '2026-10-30', '08:00', '17:00')],
    holidays: [{ date: '2026-10-29', name: 'Special day', kind: 'Special' }, { date: '2026-10-30', name: 'Regular day', kind: 'Regular' }],
    pay: [payOf(JUAN_CODE, 760, { housing: 500, advance: 300 })],
  });
  await onJuansPay(screen, 'Show payslip');
  const slip = screen.getByRole('article', 'Payslip, Juan Miguel P. Reyes, Oct 16–31, 2026');

  // Two days at 760, 30% more for the special day and 100% more for the regular one.
  for (const row of ['Basic 1,520.00', 'Special holiday 228.00', 'Regular holiday 760.00', 'HRA 500.00', 'Salary advance 300.00']) {
    await expect(slip.getByRole('row', row)).toBeVisible();
  }

  await expect(slip).toContainText('TOTAL EARNINGS ₱3,008.00');
  await expect(slip).toContainText('TOTAL DEDUCTIONS ₱1,019.12');
  await expect(slip).toContainText('₱1,988.88');
});

test('takes several employees off the payroll at once, and leaves the rest on it', async ({ app, screen, browser }) => {
  await openWith(app, browser, 'payroll', { pay: [JUANS_PAY, payOf(ANGELICA, 900), payOf(RAFAEL, 850)] });
  const setups = screen.getByRole('table', 'Pay setup');

  await setups.getByRole('checkbox', 'Select E-001').tap();
  await setups.getByRole('checkbox', 'Select E-003').tap();
  // Someone with no pay setup is ticked too, and not counted.
  await setups.getByRole('checkbox', 'Select E-004').tap();
  await screen.getByRole('toolbar', 'Pay setup: selected').getByRole('button', 'Take off payroll (2)…').tap();
  const ask = screen.getByRole('alertdialog', 'Take 2 employees off the payroll?');

  await expect(ask).toContainText('Juan Miguel P. Reyes, Rafael D. Mendoza: their pay setup is removed.');
  await ask.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await ask.getByRole('button', 'Take off payroll').tap();
  await expect(setups.getByRole('row', /Juan Miguel P\. Reyes/)).toContainText('Not set up');
  await expect(setups.getByRole('row', /Rafael D\. Mendoza/)).toContainText('Not set up');
  await expect(screen.getByText('Oct 16–31, 2026: 1 employee, ₱0.00 net so far.')).toBeVisible();
  await expect(setups.getByRole('row', /Angelica S\. Bautista/)).toContainText('₱900.00');
});
