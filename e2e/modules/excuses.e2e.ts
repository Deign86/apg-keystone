import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { OUR_THESIS, pick, setOffice, sign, THESIS } from '../support/letters';

// Excuse Letters (packages/modules/excuses, docs/adr/0084). This suite runs the build that keeps its records on the
// computer, where nobody signs in: letters are written, signed, changed, withdrawn and deleted here. HR's answers, and
// who reads a letter, need accounts: e2e/cloud/excuses.e2e.ts. Today is Monday, Nov 2, 2026.

test('writes a letter, refused until it says what HR needs, and keeps the reason out of the activity log', async ({ app, screen, browser }) => {
  await app.open('/#excuses');
  await expect(screen.getByRole('heading', { name: 'Excuse Letters', level: 1 })).toBeVisible();
  await expect(screen.getByText('No letters yet. Write one here and HR answers it.')).toBeVisible();

  await setOffice(screen, 'Ma’am Ines Navarro');
  await expect(screen.getByRole('dialog', 'Letter settings saved.')).toBeVisible();

  await screen.getByRole('button', 'New letter').tap();
  const form = screen.getByRole('form', 'New letter');
  const paper = screen.getByRole('article', 'Excuse letter EL-2026-0001');

  await form.getByRole('button', 'Send to HR').tap();
  await expect(form.getByRole('alert')).toHaveText('Enter the name of whoever will be absent.');
  await form.getByRole('textbox', 'Name').fill('Bianca Torres');
  await form.getByRole('textbox', 'Department').fill('Marketing');
  await form.getByRole('textbox', 'Reason').fill('as I am sick');
  await sign(form);
  await form.getByRole('button', 'Send to HR').tap();
  await expect(form.getByRole('alert')).toHaveText('Give the reason in 30 to 400 characters.');
  await form.getByRole('textbox', 'Reason').fill(THESIS);

  // The letter reads as the company's Notice of Absence as it is typed.
  await expect(paper).toContainText('Dear Ma’am Ines Navarro:');
  await expect(paper).toContainText(`I am respectfully requesting permission to take a leave of absence on Tuesday, November 03, 2026 ${THESIS}.`);
  await expect(paper.getByRole('img', 'Signature of Bianca Torres')).toBeVisible();

  await form.getByRole('button', 'Send to HR').tap();
  await expect(screen.getByRole('dialog', 'EL-2026-0001 sent to HR.')).toBeVisible();
  // Sent, it prints and saves as a PDF.
  const sent = screen.getByRole('form', 'Editing EL-2026-0001');

  await expect(sent.getByRole('button', 'Print')).toBeVisible();
  const file = await browser.waitForDownload(async () => { await sent.getByRole('button', 'Export PDF').tap(); });

  expect(file.suggestedFilename).toBe('EL-2026-0001 excuse letter.pdf');
  await screen.getByRole('tab', /^All letters/).tap();
  await expect(screen.getByRole('table', 'Excuse letters').getByRole('row', /^EL-2026-0001 Nov 2, 2026 Bianca Torres Intern · Marketing Nov 3, 2026 1 day For Review/)).toBeVisible();

  // Every member reads the log: it names the letter, never why.
  await app.open('/#activity');
  await screen.getByRole('group', 'Module').getByRole('button', 'Excuse letters').tap();
  await expect(screen.getByText('EL-2026-0001 sent to HR by Bianca Torres.')).toBeVisible();
  await expect(screen.getByRole('main')).not.toContainText('thesis');
});

test('one letter for a group: everyone is named and signs, and none may have another for the day until it is withdrawn', async ({ app, screen }) => {
  await app.open('/#excuses');
  await screen.getByRole('button', 'New letter').tap();
  const form = screen.getByRole('form', 'New letter');

  await form.getByRole('textbox', 'Name').fill('Bianca Torres');
  await form.getByRole('textbox', 'Department').fill('Marketing');
  await form.getByRole('textbox', 'Reason').fill(OUR_THESIS);
  await sign(form);
  await pick(screen, form, 'Who it is for', 'A group');
  await form.getByRole('textbox', 'Person 2').fill('Carlo Mendoza');
  await form.getByRole('button', 'Send to HR').tap();
  await expect(form.getByRole('alert')).toHaveText('Carlo Mendoza still has to sign.');

  await form.getByRole('button', 'Sign: Carlo Mendoza').tap();
  const sheet = screen.getByRole('dialog', 'Signature of Carlo Mendoza');

  await expect(sheet.getByRole('button', 'Save signature')).toBeDisabled();
  await sign(sheet);
  await sheet.getByRole('button', 'Save signature').tap();
  await form.getByRole('button', 'Send to HR').tap();
  await expect(screen.getByRole('dialog', 'EL-2026-0001 sent to HR.')).toBeVisible();
  const paper = screen.getByRole('article', 'Excuse letter EL-2026-0001');

  await expect(paper).toContainText('We are respectfully requesting permission');
  await expect(paper.getByRole('img', 'Signature of Carlo Mendoza')).toBeVisible();

  // Carlo's own letter for that day is refused, until the group's is withdrawn.
  await screen.getByRole('button', 'New letter').tap();
  const his = screen.getByRole('form', 'New letter');

  await his.getByRole('textbox', 'Name').fill('Carlo Mendoza');
  await his.getByRole('textbox', 'Department').fill('IT');
  await his.getByRole('textbox', 'Reason').fill(THESIS);
  await sign(his);
  await his.getByRole('button', 'Send to HR').tap();
  await expect(his.getByRole('alert')).toHaveText('Carlo Mendoza already has a letter for Nov 3, 2026: EL-2026-0001, for review.');

  await screen.getByRole('tab', /^All letters/).tap();
  await screen.getByRole('button', 'Actions for EL-2026-0001, Bianca Torres and 1 other').tap();
  await screen.getByRole('menuitem', 'Withdraw…').tap();
  await screen.getByRole('alertdialog', 'Withdraw EL-2026-0001?').getByRole('button', 'Withdraw').tap();
  await expect(screen.getByRole('table', 'Excuse letters').getByRole('row', /^EL-2026-0001 .* Withdrawn/)).toBeVisible();
  await screen.getByRole('tab', /^Letter entry/).tap();
  await screen.getByRole('form', 'New letter').getByRole('button', 'Send to HR').tap();
  await expect(screen.getByRole('dialog', 'EL-2026-0002 sent to HR.')).toBeVisible();
});

test('keeps a draft, and changes and deletes a letter that was sent', async ({ app, screen }) => {
  await app.open('/#excuses');
  await screen.getByRole('button', 'New letter').tap();
  const form = screen.getByRole('form', 'New letter');

  await form.getByRole('textbox', 'Name').fill('Bianca Torres');
  await form.getByRole('textbox', 'Department').fill('Marketing');
  await form.getByRole('textbox', 'Reason').fill(THESIS);
  await pick(screen, form, 'How long', 'Half a day');
  await pick(screen, form, 'Which half', 'Afternoon');
  await pick(screen, form, 'Signed', 'By hand, on the printed copy');
  await form.getByRole('button', 'Save draft').tap();
  await screen.getByRole('tab', /^All letters/).tap();
  // The list of drafts says the day, not the reason.
  await screen.getByRole('list', 'Drafts').getByRole('listitem', 'Letter for Nov 3, 2026').getByRole('button', 'Open').tap();
  await expect(screen.getByRole('article', 'Excuse letter EL-2026-0001')).toContainText('on the afternoon of Tuesday, November 03, 2026 (1:00 PM to 5:00 PM)');
  await form.getByRole('button', 'Send to HR').tap();

  const saved = screen.getByRole('form', 'Editing EL-2026-0001');

  await expect(saved.getByRole('button', 'Print')).toBeVisible();
  await saved.getByRole('textbox', 'Department').fill('Finance');
  await saved.getByRole('button', 'Send again').tap();
  await expect(screen.getByRole('dialog', 'EL-2026-0001 sent to HR again.')).toBeVisible();
  await screen.getByRole('tab', /^All letters/).tap();
  await expect(screen.getByRole('table', 'Excuse letters').getByRole('row', /Finance Nov 3, 2026, afternoon Half a day/)).toBeVisible();

  await screen.getByRole('button', 'Actions for EL-2026-0001, Bianca Torres').tap();
  await screen.getByRole('menuitem', 'Delete…').tap();
  const deleting = screen.getByRole('alertdialog', 'Delete EL-2026-0001?');

  await deleting.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await deleting.getByRole('button', 'Delete').tap();
  await expect(screen.getByText('No letters yet.', { exact: true })).toBeVisible();
});
