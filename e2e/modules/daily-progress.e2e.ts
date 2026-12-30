import { readFile } from 'node:fs/promises';
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { keepBeside } from '../support/sample-records';

// The Daily Progress Report (packages/modules/daily-progress) is installed and hidden (docs/adr/0082): the interns' work
// is logged in APG Daily Progress, in APG Intern Systems, on Home. Nobody opens the screen, and the days it kept stay in
// the records. Its reports and rules are tested by its package; its end-to-end tests come back from this file's
// history with the screen.

const DAYS = {
  days: [{
    date: '2026-11-02',
    tasks: [{ id: 'd20261102-1', who: 'Gio Sy', idNo: 'APG-2026-015', task: 'Listings and inquiries', time: '', listings: 4, inquiries: 1, status: 'In progress', checklist: [] }],
  }],
};

test('is nowhere to open, not even by its address, and Intern Systems is on Home', async ({ app, screen, browser }) => {
  await app.open('/');
  await keepBeside(browser, { 'daily-progress': DAYS });
  await app.open('/?with-days#daily-progress');

  await expect(screen.getByRole('heading', { name: 'Good morning', level: 1 })).toBeVisible();
  await expect(screen.getByRole('navigation', 'Keystone').getByRole('button', /Daily Progress Report$/)).toBeHidden();
  await expect(screen.getByRole('main').getByRole('button', /^Daily Progress Report /)).toBeHidden();
  await expect(screen.getByRole('button', 'Open Intern Systems')).toBeVisible();

  await app.open('/#overview');
  await expect(screen.getByRole('button', 'Listings this month')).toBeHidden();

  await browser.keyboard.press('Control+k');
  await screen.getByRole('combobox', 'Go to a screen').fill('daily');
  await expect(screen.getByRole('status').filter({ hasText: 'No screen or record has that name.' })).toBeVisible();
});

test('keeps every day through a save, and in the backup', async ({ app, screen, browser }) => {
  await app.open('/');
  await keepBeside(browser, { 'daily-progress': DAYS });
  await app.open('/?with-days#vouchers');
  await screen.getByRole('button', 'Actions for CV-2026-0141').tap();
  await screen.getByRole('menuitem', 'Mark approved').tap();
  await expect(screen.getByRole('table', 'Voucher register').getByRole('row', /^CV-2026-0141 /).getByRole('cell', 'Approved')).toBeVisible();

  await app.open('/#data');
  const backup = await browser.waitForDownload(() => screen.getByRole('region', 'Back up').getByRole('button', 'Back up data…').tap());

  expect(JSON.parse(await readFile(backup.absolutePath, 'utf8')).ext['daily-progress']).toEqual(DAYS);
});
