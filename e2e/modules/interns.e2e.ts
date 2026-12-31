import { readFile } from 'node:fs/promises';
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { keepBeside } from '../support/sample-records';

// Interns (packages/modules/interns) is installed and hidden (docs/adr/0082): HR's register of interns is APG Onboard's,
// in APG Intern Systems, on Home. Nobody opens the screen, and what it kept stays in the records. What a person did on
// it is tested by its package; its end-to-end tests come back from this file's history with the screen.

const INTERNS = {
  interns: [{
    no: 'IN-0001', name: 'Gio Sy', school: 'Sample University', batch: 3, start: '2026-08-03', end: '2026-10-16', schedule: 'Mon-Fri', hours: 486, idNo: 'APG-2026-015',
    endorsement: '2026-08-03', medical: '', police: '', moa: '', cv: '', proof: '', status: 'Ongoing', volunteer: false, remarks: '',
  }],
  roster: [{ day: 'Monday', names: ['Gio Sy'] }],
};

test('is nowhere to open, not even by its address, and Intern Systems is on Home', async ({ app, screen, browser }) => {
  await app.open('/');
  await keepBeside(browser, { interns: INTERNS });
  await app.open('/?with-interns#interns');

  await expect(screen.getByRole('heading', { name: 'Good morning', level: 1 })).toBeVisible();
  await expect(screen.getByRole('navigation', 'Keystone').getByRole('button', /Interns$/)).toBeHidden();
  await expect(screen.getByRole('main').getByRole('button', /^Interns /)).toBeHidden();
  await expect(screen.getByRole('button', 'Open Intern Systems')).toBeVisible();

  // Gio is past his end date and still on OJT, which Interns would say here: nothing speaks for a hidden screen.
  await expect(screen.getByText(/Gio Sy/)).toBeHidden();

  await app.open('/#overview');
  await expect(screen.getByRole('button', 'Interns on OJT')).toBeHidden();

  await browser.keyboard.press('Control+k');
  await screen.getByRole('combobox', 'Go to a screen').fill('interns');
  await expect(screen.getByRole('status').filter({ hasText: 'No screen or record has that name.' })).toBeVisible();
});

test('keeps every intern and the cleaning schedule through a save, and in the backup', async ({ app, screen, browser }) => {
  await app.open('/');
  await keepBeside(browser, { interns: INTERNS });
  await app.open('/?with-interns#vouchers');
  await screen.getByRole('button', 'Actions for CV-2026-0141').tap();
  await screen.getByRole('menuitem', 'Mark approved').tap();
  await expect(screen.getByRole('table', 'Voucher register').getByRole('row', /^CV-2026-0141 /).getByRole('cell', 'Approved')).toBeVisible();

  await app.open('/#data');
  const backup = await browser.waitForDownload(() => screen.getByRole('region', 'Back up').getByRole('button', 'Back up data…').tap());

  expect(JSON.parse(await readFile(backup.absolutePath, 'utf8')).ext.interns).toEqual(INTERNS);
});
