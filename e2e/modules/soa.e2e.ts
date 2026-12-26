import { readFile } from 'node:fs/promises';
import { test } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import { markedPaperParts, paperLayoutWithAndWithoutMark, PDF_MOST_BYTES_A_PAGE, pdfPages } from '../support/paper';

// Statements of Account (packages/modules/soa). The tests' sample records keep none, so a new one is SOA-2026-001. The
// lease filled in below is the company's form: 354.4 sqm at ₱600 a month, two months' deposit and two months' advance,
// the ₱212,640 reservation paid in cash, starting Jan 1, 2027 for two years at 5% a year, twelve BPI checks from
// 6000325749 paying February 2027 to January 2028.

async function fillLease(screen: Screen) {
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement of account');

  await form.getByRole('combobox', 'Client').fill('Northwind Retail Corp.');
  await form.getByRole('combobox', 'Property address').fill('Unit 5, Ortigas Avenue, Pasig');
  await form.getByRole('combobox', 'Payee').fill('Juan Dela Cruz');
  await form.getByRole('textbox', 'Floor area (sqm)').fill('354.4');
  await form.getByRole('textbox', 'Rate per sqm').fill('600');
  await form.getByRole('textbox', 'Reservation paid').fill('212640');
  await form.getByRole('textbox', 'Reservation check no.').fill('CASH DEPOSIT');
  await form.getByRole('textbox', 'Contract commencement').fill('2027-01-01');
  await form.getByRole('textbox', 'Term (months)').fill('24');
  await form.getByRole('textbox', 'Escalation a year (%)').fill('5');
  await form.getByRole('textbox', 'First month paid by check').fill('2027-02');
  await form.getByRole('textbox', 'Number of checks').fill('12');
  await form.getByRole('combobox', 'Bank').fill('BPI');
  await form.getByRole('textbox', 'First check number').fill('6000325749');

  return form;
}

test('a client with a statement before brings its property, payee, bank and rates onto the next one', async ({ app, screen }) => {
  await app.open('/#soa');
  const form = await fillLease(screen);

  await form.getByRole('textbox', 'Notes').fill('Checks payable to Juan Dela Cruz.');
  await form.getByRole('button', 'Save statement').tap();
  await expect(screen.getByRole('dialog', /^SOA-2026-001 /)).toBeVisible();

  // The next statement for Northwind starts from the last one (docs/adr/0053).
  const next = screen.getByRole('form', 'New statement of account');

  await next.getByRole('combobox', 'Client').fill('Northwind Retail Corp.');
  await expect(next.getByRole('combobox', 'Property address')).toHaveValue('Unit 5, Ortigas Avenue, Pasig');
  await expect(next.getByRole('combobox', 'Payee')).toHaveValue('Juan Dela Cruz');
  await expect(next.getByRole('combobox', 'Bank')).toHaveValue('BPI');
  await expect(next.getByRole('textbox', 'Floor area (sqm)')).toHaveValue('354.4');
  await expect(next.getByRole('textbox', 'Rate per sqm')).toHaveValue('600');
  await next.getByRole('button', 'Use earlier: Checks payable to Juan Dela Cruz.').tap();
  await expect(next.getByRole('textbox', 'Notes')).toHaveValue('Checks payable to Juan Dela Cruz.');
});

test('works out the rent, the deposit, each lease year and the checks, on the printed statement', async ({ app, screen }) => {
  await app.open('/#soa');

  await expect(screen.getByRole('heading', { name: 'Statements of Account', level: 1 })).toBeVisible();
  const form = await fillLease(screen);

  await expect(form.getByRole('textbox', 'SOA No.')).toHaveValue('SOA-2026-001');
  // ₱212,640 base rent; VAT 12% adds ₱25,516.80; EWT 5% takes ₱10,632 off.
  await expect(form.getByText('Base rent ₱212,640.00 · VAT ₱25,516.80 · EWT (₱10,632.00)')).toBeVisible();
  await expect(form.getByText('₱227,524.80 a month')).toBeVisible();
  // Two months' deposit (₱425,280) and advance (₱455,049.60), less the ₱212,640 reservation.
  await expect(form.getByText('Due on signing ₱667,689.60')).toBeVisible();

  const paper = screen.getByRole('article', 'Statement of account SOA-2026-001');

  await expect(paper.getByText('Northwind Retail Corp.', { exact: true })).toBeVisible();
  await expect(paper.getByText('2 years, 5% escalation a year from the second year')).toBeVisible();
  const breakdown = paper.getByRole('table', 'Breakdown');

  await expect(breakdown.getByRole('row', 'Base rent 354.4 ₱600.00 354.4 sqm × ₱600.00 ₱212,640.00')).toBeVisible();
  await expect(breakdown.getByRole('row', '12% VAT ₱212,640.00 × 12% ₱25,516.80')).toBeVisible();
  await expect(breakdown.getByRole('row', 'Less: 5% EWT ₱212,640.00 × 5% (₱10,632.00)')).toBeVisible();
  await expect(breakdown.getByRole('row', 'Monthly rent: base + VAT − EWT ₱227,524.80')).toBeVisible();

  const deposit = paper.getByRole('table', 'Deposit and advance');

  await expect(deposit.getByRole('row', 'Less: Reservation ₱212,640.00 1 (₱212,640.00) — CASH DEPOSIT')).toBeVisible();
  await expect(deposit.getByRole('row', /^Security deposit \(2 months base rent\) ₱212,640\.00 2 ₱425,280\.00/)).toBeVisible();
  await expect(deposit.getByRole('row', /^Advance rental \(2 months\) ₱227,524\.80 2 ₱455,049\.60/)).toBeVisible();
  await expect(paper.getByText('₱667,689.60')).toBeVisible();

  const years = paper.getByRole('table', 'Lease term and escalation');

  await expect(years.getByRole('row', /^1 Jan 1, 2027 – Dec 31, 2027 — ₱212,640\.00 .* ₱227,524\.80$/)).toBeVisible();
  await expect(years.getByRole('row', /^2 Jan 1, 2028 – Dec 31, 2028 5% ₱223,272\.00 .* ₱238,901\.04$/)).toBeVisible();

  const checks = paper.getByRole('table', 'Postdated checks');

  await expect(checks.getByRole('row')).toHaveCount(13);
  await expect(checks.getByRole('row', '1 February 28, 2027 BPI 6000325749 ₱227,524.80 February 2027 Rent')).toBeVisible();
  // The twelfth check pays the first month of the second year, at its escalated rent.
  await expect(checks.getByRole('row', '12 January 28, 2028 BPI 6000325760 ₱238,901.04 January 2028 Rent')).toBeVisible();
});

test('saves the statement to the register and the Activity Log, and opens it again', async ({ app, screen }) => {
  await app.open('/#soa');
  const form = await fillLease(screen);

  await form.getByRole('button', 'Save statement').tap();
  await expect(screen.getByRole('form', 'New statement of account').getByRole('textbox', 'SOA No.')).toHaveValue('SOA-2026-002');
  await screen.getByRole('tab', /^Statements saved/).tap();
  const register = screen.getByRole('table', 'Statements saved');

  await expect(register.getByRole('row', /^SOA-2026-001 Northwind Retail Corp\. Unit 5, Ortigas Avenue, Pasig Nov 2, 2026 ₱227,524\.80 ₱667,689\.60/)).toBeVisible();

  await register.getByRole('row', /^SOA-2026-001 /).getByText('Northwind Retail Corp.').tap();
  const editing = screen.getByRole('form', 'Editing SOA-2026-001');

  await expect(editing.getByRole('textbox', 'Floor area (sqm)')).toHaveValue('354.4');

  await app.open('/#activity');
  await screen.getByRole('group', 'Module').getByRole('button', 'Statements of Account').tap();
  await expect(screen.getByRole('region', 'Entries').getByText(/SOA-2026-001 for Northwind Retail Corp\., Unit 5, Ortigas Avenue, Pasig \(₱227,524\.80 a month, ₱667,689\.60 on signing\)/)).toBeVisible();
});

test('exports a long statement of account onto A4 pages, the paper at full width, not squeezed onto one', async ({ app, screen, browser }) => {
  await app.open('/#soa');
  const form = await fillLease(screen);

  // Two years of checks: the paper runs to about twice an A4 page's height.
  await form.getByRole('textbox', 'Number of checks').fill('24');
  await expect(screen.getByRole('table', 'Postdated checks').getByRole('row')).toHaveCount(25);

  // The toast shows for 3.2 s and the download can finish later, so it is read while the download is awaited.
  const file = await browser.waitForDownload(async () => {
    await form.getByRole('button', 'Export PDF').tap();
    await expect(screen.getByRole('dialog', 'Saved SOA-2026-001.pdf.')).toBeVisible({ timeout: 30_000 });
  });

  const pdf = await readFile(file.absolutePath);
  const pages = pdfPages(pdf);

  expect(file.suggestedFilename).toBe('SOA-2026-001.pdf');
  // Two upright A4 pages, 595 × 842 pt, each a page of the statement.
  expect(pages).toHaveLength(2);

  for (const page of pages) {
    expect(page.w).toBeCloseTo(595.28, 1);
    expect(page.h).toBeCloseTo(841.89, 1);
  }

  expect(pdf.length).toBeLessThan(PDF_MOST_BYTES_A_PAGE * pages.length);
});

test('refuses a statement with no floor area, saying what is missing', async ({ app, screen }) => {
  await app.open('/#soa');
  const form = await fillLease(screen);

  await form.getByRole('textbox', 'Floor area (sqm)').fill('');
  await form.getByRole('button', 'Save statement').tap();

  await expect(form.getByRole('alert')).toHaveText('Enter the floor area in square metres.');
  // The field it is about is marked and has the focus, and typing in it clears the mark.
  const sqm = form.getByRole('textbox', 'Floor area (sqm)');

  await expect(sqm).toHaveAttribute('aria-invalid', 'true');
  await expect(sqm).toBeFocused();
  await expect(form.getByRole('textbox', 'Rate per sqm')).not.toHaveAttribute('aria-invalid', 'true');
  await sqm.fill('354.4');
  await expect(sqm).not.toHaveAttribute('aria-invalid', 'true');
  await screen.getByRole('tab', /^Statements saved/).tap();
  await expect(screen.getByText('No statements of account yet.', { exact: true })).toBeVisible();
});

test('changes a check number on the paper itself, and the checks after it follow', async ({ app, screen }) => {
  await app.open('/#soa');
  await fillLease(screen);
  const checks = screen.getByRole('article', 'Statement of account SOA-2026-001').getByRole('table', 'Postdated checks');

  // Checks 1 to 4 are in order; a new checkbook starts at check 5.
  await checks.getByRole('button', '6000325753').tap();
  await checks.getByRole('textbox', 'Check 5 number').fill('7000000001');
  await checks.getByRole('textbox', 'Check 5 number').press('Enter');

  await expect(checks.getByRole('row', /^4 .* 6000325752 /)).toBeVisible();
  await expect(checks.getByRole('row', /^5 .* 7000000001 /)).toBeVisible();
  await expect(checks.getByRole('row', /^6 .* 7000000002 /)).toBeVisible();
});

test('prints the payee under its own title, such as Lessor', async ({ app, screen }) => {
  await app.open('/#soa');
  const form = await fillLease(screen);

  await form.getByRole('combobox', 'Payee’s title').fill('Lessor');
  await expect(screen.getByRole('article', 'Statement of account SOA-2026-001').getByText('Lessor', { exact: true })).toBeVisible();
});

// Save draft (docs/adr/0041): a statement's work kept with the records and listed under Drafts above the saved ones,
// and opened again to be finished. Saved for real, it takes the next number and the draft leaves the list.
test('saves a draft, opens it again from Drafts, and takes it away once the statement is saved', async ({ app, screen }) => {
  await app.open('/#soa');
  const form = await fillLease(screen);

  await form.getByRole('button', 'Save draft').tap();
  await expect(screen.getByRole('dialog', 'Draft saved. Open it again from Drafts.')).toBeVisible();
  await screen.getByRole('tab', /^Statements saved/).tap();
  await expect(screen.getByText('No statements of account yet.', { exact: true })).toBeVisible();

  await screen.getByRole('button', 'New statement').tap();
  await expect(screen.getByRole('form', 'New statement of account').getByRole('combobox', 'Client')).toHaveValue('');
  await screen.getByRole('tab', /^Statements saved/).tap();
  await screen.getByRole('list', 'Drafts').getByRole('listitem', 'Northwind Retail Corp. · Unit 5, Ortigas Avenue, Pasig').getByRole('button', 'Open').tap();
  const opened = screen.getByRole('form', 'New statement of account');

  await expect(opened.getByRole('textbox', 'Floor area (sqm)')).toHaveValue('354.4');
  await expect(opened.getByRole('textbox', 'SOA No.')).toHaveValue('SOA-2026-001');
  await opened.getByRole('button', 'Save statement').tap();
  await expect(screen.getByRole('dialog', /^SOA-2026-001 /)).toBeVisible();
  await screen.getByRole('tab', /^Statements saved/).tap();
  await expect(screen.getByRole('table', 'Statements saved').getByRole('row', /^SOA-2026-001 Northwind/)).toBeVisible();
  await expect(screen.getByRole('list', 'Drafts')).toBeHidden();
});

test('marks on the statement where the field being typed in prints, part by part, and moves nothing', async ({ app, screen, browser }) => {
  await app.open('/#soa');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement of account');

  await form.getByRole('combobox', 'Client').fill('Northwind Retail Corp.');
  expect(await markedPaperParts(browser)).toEqual(['NORTHWIND RETAIL CORP. · solid 2px']);
  const layout = await paperLayoutWithAndWithoutMark(browser);

  expect(layout.marked).toEqual(layout.unmarked);

  // The floor area fills the first part, the breakdown of the monthly rent.
  await form.getByRole('textbox', 'Floor area (sqm)').fill('354.4');
  expect((await markedPaperParts(browser))[0]).toMatch(/^1\. BREAKDOWN OF THE MONTHLY RENT .* · solid 2px$/);
  await form.getByRole('textbox', 'Term (months)').fill('24');
  expect((await markedPaperParts(browser))[0]).toMatch(/^3\. LEASE TERM AND ESCALATION .* · solid 2px$/);
  await form.getByRole('textbox', 'Number of checks').fill('12');
  expect((await markedPaperParts(browser))[0]).toMatch(/^4\. POSTDATED CHECKS \(PDC\): RENTAL SCHEDULE .* · solid 2px$/);

  await screen.getByRole('heading', { name: 'Statements of Account', level: 1 }).tap();
  expect(await markedPaperParts(browser)).toEqual([]);
});

test('names each figure a statement is missing or cannot use, on its field', async ({ app, screen }) => {
  await app.open('/#soa');
  await screen.getByRole('tab', /^Statement entry/).tap();
  const form = screen.getByRole('form', 'New statement of account');
  const box = (name: string) => form.getByRole('textbox', name);

  /** Saves, is refused in these words, then puts right the field it named, which has the focus. */
  const refused = async (words: string, field: ReturnType<typeof box>, right: string) => {
    await form.getByRole('button', 'Save statement').tap();
    await expect(form.getByRole('alert')).toHaveText(words);
    await expect(field).toBeFocused();
    await field.fill(right);
  };

  await refused('Enter the client.', form.getByRole('combobox', 'Client'), 'Northwind Retail Corp.');
  await refused('Enter the property address.', form.getByRole('combobox', 'Property address'), 'Unit 5, Ortigas Avenue, Pasig');
  await box('Floor area (sqm)').fill('100');
  await refused('Enter the rate per square metre.', box('Rate per sqm'), '600');
  await refused('Enter the contract commencement date.', box('Contract commencement'), '2027-01-01');
  await box('Term (months)').fill('12.5');
  await refused('Enter the lease term in whole months.', box('Term (months)'), '12');
  await box('Security deposit (months)').fill('1.5');
  await refused('Enter the deposit and advance in whole months.', box('Security deposit (months)'), '1');
  await box('Escalation a year (%)').fill('-5');
  await refused('The escalation cannot be below zero.', box('Escalation a year (%)'), '5');
  await box('First month paid by check').fill('February');
  await refused('Enter the first check month as YYYY-MM.', box('First month paid by check'), '2027-02');
  await box('Number of checks').fill('121');
  await refused('Enter up to 120 checks.', box('Number of checks'), '11');
  await box('Checks dated on').fill('32');
  await refused('Date the checks on a day from 1 to 31.', box('Checks dated on'), '31');

  await form.getByRole('button', 'Save statement').tap();
  await expect(screen.getByRole('dialog', 'SOA-2026-001 saved.')).toBeVisible();
});

test('changes a saved statement, saves it as a new one, and removes one after asking', async ({ app, screen }) => {
  await app.open('/#soa');
  const form = await fillLease(screen);

  // A detail of its own at the top, and lease terms in the client's words. The paper sets them in capitals.
  await form.getByRole('button', 'Add a detail at the top').tap();
  await form.getByRole('textbox', 'Detail 1 label').fill('Floor');
  await form.getByRole('textbox', 'Detail 1 value').fill('3rd floor, Room 7');
  await form.getByRole('textbox', 'Lease terms').fill('Two years, renewable');
  await form.getByRole('checkbox', 'Show the floor area at the top').tap();
  await expect(screen.getByRole('article', 'Statement of account SOA-2026-001')).toContainText('FLOOR 3RD FLOOR, ROOM 7');
  await expect(screen.getByRole('article', 'Statement of account SOA-2026-001')).toContainText('LEASE TERMS TWO YEARS, RENEWABLE');
  await form.getByRole('button', 'Save statement').tap();
  await expect(screen.getByRole('dialog', 'SOA-2026-001 saved.')).toBeVisible();

  await screen.getByRole('tab', /^Statements saved/).tap();
  const register = screen.getByRole('table', 'Statements saved');

  await register.getByRole('cell', 'SOA-2026-001').tap();
  const editing = screen.getByRole('form', 'Editing SOA-2026-001');
  const paper = screen.getByRole('article', 'Statement of account SOA-2026-001');

  await expect(editing.getByRole('textbox', 'Detail 1 value')).toHaveValue('3rd floor, Room 7');
  await editing.getByRole('button', 'Remove').tap();
  await expect(paper).not.toContainText('FLOOR 3RD FLOOR, ROOM 7');
  await editing.getByRole('checkbox', 'Less 5% expanded withholding tax').tap();
  await editing.getByRole('button', 'Save changes').tap();
  await expect(screen.getByRole('dialog', 'SOA-2026-001 updated.')).toBeVisible();

  // The same lease for another client, under the next number; the first stays as it was.
  await screen.getByRole('tab', /^Statements saved/).tap();
  await expect(register.getByRole('row', /^SOA-2026-001 Northwind Retail Corp\. .* ₱238,156\.80/)).toBeVisible();
  await register.getByRole('cell', 'SOA-2026-001').tap();
  await editing.getByRole('combobox', 'Client').fill('Harbor Trading Inc.');
  await editing.getByRole('button', 'Save as new').tap();
  await expect(screen.getByRole('dialog', 'SOA-2026-002 saved.')).toBeVisible();
  await screen.getByRole('tab', /^Statements saved/).tap();
  await expect(register.getByRole('row', /^SOA-2026-002 Harbor Trading Inc\./)).toBeVisible();
  await expect(register.getByRole('row', /^SOA-2026-001 Northwind Retail Corp\./)).toBeVisible();

  await register.getByRole('button', 'Actions for SOA-2026-001').tap();
  await screen.getByRole('menuitem', 'Remove…').tap();
  const ask = screen.getByRole('alertdialog', 'Remove SOA-2026-001?');

  await expect(ask).toContainText('The statement of account for Northwind Retail Corp., Unit 5, Ortigas Avenue, Pasig, is removed. A printed copy is not affected.');
  await ask.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await ask.getByRole('button', 'Remove statement').tap();
  await expect(register.getByRole('row', /^SOA-2026-001 /)).toHaveCount(0);
  await expect(register.getByRole('row', /^SOA-2026-002 /)).toBeVisible();
});
