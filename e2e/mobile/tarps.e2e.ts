import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { pick } from '../support/letters';
import { layoutProblems, openFromRail } from '../support/mobile';

// Property Leads worked by a finger, as a caller does with the phone they call from: the empty screen is walked in layout.e2e.ts.

test('adds a tarp from its photo, calls it, and marks the listing it became, from a phone or tablet', async ({ app, screen, browser }) => {
  await app.open('/');
  await openFromRail(screen, browser, 'Property Leads');
  await screen.getByRole('button', 'Add a lead').first().tap();
  const form = screen.getByRole('form', 'New lead');

  await form.getByRole('button', 'Add photos…').setInputFiles('shared/logo.png');
  await expect(form.getByRole('list', 'Photos')).toContainText('logo.png');
  await form.getByRole('textbox', 'Phone numbers').fill('0917 555 0142\n(02) 8555 0199');
  await form.getByRole('textbox', 'Place').fill('Shaw Boulevard, Mandaluyong');
  await pick(screen, form, 'Offer', 'For lease');
  // The list picked from has closed, so only the form is measured.
  await expect(screen.getByRole('listbox')).toHaveCount(0);
  expect(await layoutProblems(browser)).toEqual([]);
  await form.getByRole('button', 'Save lead').tap();

  const sheet = screen.getByRole('dialog', 'PL-2026-0001 · Shaw Boulevard, Mandaluyong');

  await expect(sheet.getByRole('img', 'Photo 1 of PL-2026-0001')).toBeVisible();
  await expect(sheet.getByRole('link', 'Call 0917 555 0142')).toHaveAttribute('href', 'tel:09175550142');
  expect(await layoutProblems(browser)).toEqual([]);

  await pick(screen, sheet, 'Number called', '(02) 8555 0199');
  await pick(screen, sheet, 'How it went', 'Answered, will list with us');
  await sheet.getByRole('textbox', 'Note').fill('Send the contract');
  await sheet.getByRole('button', 'Save call').tap();
  await expect(sheet.getByRole('list', 'Calls')).toContainText('(02) 8555 0199');
  await expect(sheet.getByRole('list', 'Calls')).toContainText('Send the contract');

  await sheet.getByRole('button', 'Mark as listed…').tap();
  await sheet.getByRole('form', 'Mark as listed').getByRole('button', 'Mark as listed').tap();
  await expect(sheet.getByText(/^Became a listing, marked Nov 2, 2026/)).toBeVisible();
  await sheet.getByRole('button', 'Close').tap();

  await screen.getByRole('group', 'Show').getByRole('button', /^Listed/).tap();
  const card = screen.getByRole('article', /^PL-2026-0001/);

  await expect(card).toBeVisible();
  expect(await layoutProblems(browser)).toEqual([]);
  // Moved from its menu, where a finger cannot drag it to a column out of sight.
  await card.getByRole('button', 'Actions for PL-2026-0001, Shaw Boulevard, Mandaluyong').tap();
  await screen.getByRole('menuitem', 'Move to In talks').tap();
  await expect(card).toHaveCount(0);
  await screen.getByRole('group', 'Show').getByRole('button', /^In talks/).tap();
  await expect(card).toBeVisible();
  await card.getByRole('button', 'Actions for PL-2026-0001, Shaw Boulevard, Mandaluyong').tap();
  await screen.getByRole('menuitem', 'Move to Closed…').tap();
  await sheet.getByRole('button', 'Save call').tap();
  await screen.getByRole('group', 'Show').getByRole('button', /^Closed/).tap();
  await expect(card).toContainText('Not available, Nov 2, 2026');
});
