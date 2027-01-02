import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { OUR_THESIS, pick, setDepartments, setEmployeesOffice, setOffice, sign, THESIS } from '../support/letters';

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

test('asks for several days, and refuses days a letter cannot cover', async ({ app, screen }) => {
  await app.open('/#excuses');
  await screen.getByRole('button', 'New letter').tap();
  const form = screen.getByRole('form', 'New letter');
  const send = form.getByRole('button', 'Send to HR');
  const refusal = form.getByRole('alert');

  await form.getByRole('textbox', 'Name').fill('Bianca Torres');
  await send.tap();
  await expect(refusal).toHaveText('Enter the department.');
  await form.getByRole('textbox', 'Department').fill('Marketing');
  await form.getByRole('textbox', 'Reason').fill(THESIS);
  await send.tap();
  await expect(refusal).toHaveText('Sign the letter before sending it.');
  await sign(form);

  // Oct 23 is ten days ago.
  await form.getByRole('textbox', 'Date').fill('2026-10-23');
  await send.tap();
  await expect(refusal).toHaveText('A letter is sent at most 7 days after the absence. Talk to HR about an earlier one.');

  await pick(screen, form, 'How long', 'Several days');
  await form.getByRole('textbox', 'From').fill('2026-11-05');
  await send.tap();
  await expect(refusal).toHaveText('Choose a last day after the first.');
  await expect(form.getByRole('textbox', 'To')).toBeFocused();

  // Nov 7 and 8 are a Saturday and a Sunday.
  await form.getByRole('textbox', 'From').fill('2026-11-07');
  await form.getByRole('textbox', 'To').fill('2026-11-08');
  await send.tap();
  await expect(refusal).toHaveText('Those days are a weekend. Choose at least one weekday.');
  await form.getByRole('textbox', 'To').fill('2027-03-31');
  await send.tap();
  await expect(refusal).toHaveText('One letter covers at most 60 weekdays. Talk to HR about a longer leave.');

  // Thursday to Tuesday, over a weekend, is four days.
  await form.getByRole('textbox', 'From').fill('2026-11-05');
  await form.getByRole('textbox', 'To').fill('2026-11-10');
  await expect(form.getByText('4 days, weekends left out.')).toBeVisible();
  await expect(screen.getByRole('article', 'Excuse letter EL-2026-0001')).toContainText('from Thursday, November 05, 2026 to Tuesday, November 10, 2026 (4 days)');
  await send.tap();
  await expect(screen.getByRole('dialog', 'EL-2026-0001 sent to HR.')).toBeVisible();
  await screen.getByRole('tab', /^All letters/).tap();
  await expect(screen.getByRole('table', 'Excuse letters').getByRole('row', /^EL-2026-0001 .* Nov 5, 2026 to Nov 10, 2026 4 days For Review/)).toBeVisible();
});

test('an employees\' letter prints their positions, and names nobody twice', async ({ app, screen }) => {
  await app.open('/#excuses');
  await screen.getByRole('button', 'New letter').tap();
  const form = screen.getByRole('form', 'New letter');
  const paper = screen.getByRole('article', 'Excuse letter EL-2026-0001');
  const send = form.getByRole('button', 'Send to HR');
  const refusal = form.getByRole('alert');

  await pick(screen, form, 'Intern or employee', 'Employee');
  await form.getByRole('textbox', 'Name').fill('Rosa Lim');
  await form.getByRole('textbox', 'Department').fill('Accounting');
  await form.getByRole('textbox', 'Reason').fill(OUR_THESIS);
  await pick(screen, form, 'Signed', 'By hand, on the printed copy');
  await send.tap();
  await expect(refusal).toHaveText('Enter the position. It prints under the name.');
  await form.getByRole('textbox', 'Position').fill('Cashier');

  await pick(screen, form, 'Who it is for', 'A group');
  await send.tap();
  await expect(refusal).toHaveText('Enter the name of everyone in the group, or remove the empty line.');
  await form.getByRole('textbox', 'Person 2').fill('Rosa Lim');
  await form.getByRole('textbox', 'Position of person 2').fill('Cashier');
  await send.tap();
  await expect(refusal).toHaveText('Rosa Lim is on the letter twice.');
  await form.getByRole('textbox', 'Person 2').fill('Paolo Santos');
  await form.getByRole('button', 'Add a person').tap();
  await form.getByRole('textbox', 'Person 3').fill('Liza Ramos');
  await expect(paper).toContainText('Liza Ramos');

  // Taken off the list, she is off the letter.
  await form.getByRole('list', 'Others on this letter').getByRole('button', 'Remove Liza Ramos').tap();
  await expect(paper).not.toContainText('Liza Ramos');
  await expect(paper).toContainText('We are writing to respectfully request permission to be absent from work tomorrow, Tuesday, November 03, 2026,');
  // Written by hand, it starts from the same words, the comma after the days with them.
  await form.getByRole('button', 'Write it myself').tap();
  await expect(form.getByRole('textbox', 'Letter')).toHaveValue(/absent from work on Tuesday, November 03, 2026, as we are required/);
  await form.getByRole('button', 'Use the company’s words').tap();
  await expect(paper).toContainText('Very respectfully yours,');
  await expect(paper).toContainText('Rosa Lim Cashier');
  await expect(paper).toContainText('Paolo Santos Cashier');
  await send.tap();
  await expect(screen.getByRole('dialog', 'EL-2026-0001 sent to HR.')).toBeVisible();
  await screen.getByRole('tab', /^All letters/).tap();
  await expect(screen.getByRole('table', 'Excuse letters').getByRole('row', /^EL-2026-0001 .* Rosa Lim and 1 other Employees · Accounting/)).toBeVisible();
});

test('letter settings need who letters go to, and a name taken off no longer notes them', async ({ app, screen }) => {
  await app.open('/#excuses');
  await screen.getByRole('button', 'Letter settings…').tap();
  const sheet = screen.getByRole('dialog', 'Letter settings');
  const save = sheet.getByRole('button', 'Save settings');

  await save.tap();
  await expect(sheet.getByRole('alert')).toHaveText('Enter who letters are addressed to.');
  await sheet.getByRole('textbox', 'Addressed to', { exact: true }).fill('Ines Navarro');
  await save.tap();
  await expect(sheet.getByRole('alert')).toHaveText('Enter their title, like HR Officer.');
  await sheet.getByRole('textbox', 'Title', { exact: true }).fill('HR Officer');
  await save.tap();
  await expect(sheet.getByRole('alert')).toHaveText('Enter the greeting, like Dear Ma’am Ana:');
  await sheet.getByRole('textbox', 'Greeting', { exact: true }).fill('Dear Ma’am Ines:');
  // The first list is interns' letters'.
  await sheet.getByRole('button', 'Add a name').first().tap();
  await sheet.getByRole('textbox', 'Title 1').fill('IT Head');
  await save.tap();
  await expect(sheet.getByRole('alert')).toHaveText('Enter the name that goes with this title.');
  await sheet.getByRole('textbox', 'Name 1').fill('Paolo Santos');
  await save.tap();
  await expect(screen.getByRole('dialog', 'Letter settings saved.')).toBeVisible();

  await screen.getByRole('button', 'New letter').tap();
  const paper = screen.getByRole('article', 'Excuse letter EL-2026-0001');

  await expect(paper).toContainText('Noted by: Paolo Santos IT Head');
  await screen.getByRole('button', 'Letter settings…').tap();
  await sheet.getByRole('button', 'Remove Paolo Santos').tap();
  await save.tap();
  await expect(paper).not.toContainText('Noted by');
  await expect(paper).toContainText('Dear Ma’am Ines:');
});

test('the calendar marks each day someone is absent, opens their letter, and lets go of a withdrawn one', async ({ app, screen }) => {
  await app.open('/#excuses');
  await screen.getByRole('tab', 'Calendar').tap();
  const calendar = screen.getByRole('region', 'Absence calendar');
  const day = (name: string) => calendar.getByRole('listitem', name, { exact: true });

  await expect(calendar.getByRole('heading', { name: 'November 2026' })).toBeVisible();
  await expect(calendar.getByText('Nobody has a letter for this month.')).toBeVisible();

  // Bianca is away from Friday, Nov 27 to Tuesday, Dec 1; Carlo on the afternoon of the 27th.
  for (const [name, from, to] of [['Bianca Torres', '2026-11-27', '2026-12-01'], ['Carlo Mendoza', '2026-11-27', '']]) {
    await screen.getByRole('button', 'New letter').tap();
    const form = screen.getByRole('form', 'New letter');

    await form.getByRole('textbox', 'Name').fill(name);
    await form.getByRole('textbox', 'Department').fill('Marketing');
    await form.getByRole('textbox', 'Reason').fill(THESIS);
    await pick(screen, form, 'How long', to ? 'Several days' : 'Half a day');
    await form.getByRole('textbox', to ? 'From' : 'Date').fill(from);

    if (to) await form.getByRole('textbox', 'To').fill(to);
    else await pick(screen, form, 'Which half', 'Afternoon');
    await pick(screen, form, 'Signed', 'By hand, on the printed copy');
    await form.getByRole('button', 'Send to HR').tap();
    await expect(form).toBeHidden();
  }

  await screen.getByRole('tab', 'Calendar').tap();
  await expect(calendar.getByText('2 people absent on 2 letters. 2 letters still wait for HR.')).toBeVisible();
  await expect(day('November 27, 2026').getByRole('button', 'Bianca Torres For Review')).toBeVisible();
  await expect(day('November 27, 2026').getByRole('button', 'Carlo Mendoza For Review Afternoon only')).toBeVisible();
  await expect(day('November 30, 2026').getByRole('button')).toHaveCount(1);

  // The weekend between is left out, and so is a day nobody asked for.
  for (const free of ['November 26, 2026', 'November 28, 2026', 'November 29, 2026']) await expect(day(free).getByRole('button')).toHaveCount(0);

  // The absence goes on into December, whose letter opens from there.
  await calendar.getByRole('button', 'The month after').tap();
  await expect(calendar.getByRole('heading', { name: 'December 2026' })).toBeVisible();
  await expect(calendar.getByText('1 person absent on 1 letter. 1 letter still waits for HR.')).toBeVisible();
  await expect(day('December 2, 2026').getByRole('button')).toHaveCount(0);
  await day('December 1, 2026').getByRole('button', 'Bianca Torres For Review').tap();
  const letter = screen.getByRole('form', 'Editing EL-2026-0001');

  await expect(letter).toBeVisible();
  await expect(screen.getByRole('article', 'Excuse letter EL-2026-0001')).toContainText('from Friday, November 27, 2026 to Tuesday, December 01, 2026 (3 days)');

  // Withdrawn, she is off the calendar, which is still on the month it was left on.
  await letter.getByRole('button', 'Withdraw…').tap();
  await screen.getByRole('alertdialog', 'Withdraw EL-2026-0001?').getByRole('button', 'Withdraw').tap();
  await screen.getByRole('tab', 'Calendar').tap();
  await expect(calendar.getByRole('heading', { name: 'December 2026' })).toBeVisible();
  await expect(calendar.getByText('Nobody has a letter for this month.')).toBeVisible();
  await calendar.getByRole('button', 'This month').tap();
  await expect(day('November 27, 2026').getByRole('button')).toHaveCount(1);
  await expect(calendar.getByText('1 person absent on 1 letter. 1 letter still waits for HR.')).toBeVisible();
  await calendar.getByRole('button', 'The month before').tap();
  await expect(calendar.getByRole('heading', { name: 'October 2026' })).toBeVisible();
});

test('an employee\'s letter goes to everyone set for employees, and an intern\'s to HR alone', async ({ app, screen }) => {
  await app.open('/#excuses');
  await setOffice(screen, 'Ma’am Ines Navarro');
  await setEmployeesOffice(screen, [['Sir Ben Aquino', 'President'], ['Ma’am Ines Navarro', 'HR Officer']], 'Dear Sir Ben and Ma’am Ines:');
  await screen.getByRole('button', 'New letter').tap();
  const form = screen.getByRole('form', 'New letter');
  const paper = screen.getByRole('article', 'Excuse letter EL-2026-0001');

  await expect(paper).toContainText('Ma’am Ines Navarro Alpha Premier Group of Companies HR Officer');
  await expect(paper).toContainText('Dear Ma’am Ines Navarro:');
  await expect(paper).not.toContainText('Sir Ben');

  await pick(screen, form, 'Intern or employee', 'Employee');
  await expect(paper).toContainText('Sir Ben Aquino, President Ma’am Ines Navarro, HR Officer Alpha Premier Group of Companies');
  await expect(paper).toContainText('Dear Sir Ben and Ma’am Ines:');

  // Names without a greeting are refused.
  await screen.getByRole('button', 'Letter settings…').tap();
  const sheet = screen.getByRole('dialog', 'Letter settings');

  await sheet.getByRole('textbox', 'Employees’ greeting').fill('');
  await sheet.getByRole('button', 'Save settings').tap();
  await expect(sheet.getByRole('alert')).toHaveText('Enter how employees’ letters greet them, like Dear Sir Ben and Ma’am Ana:');
});

test('a letter is signed by whoever its department names beside HR, and never by someone on it (docs/adr/0106)', async ({ app, screen }) => {
  await app.open('/#excuses');
  await setOffice(screen, 'Ines Navarro');
  await setDepartments(screen, [['IT', 'Gio Sy', 'IT Head'], ['Marketing', 'Rosa Lim', 'Marketing Head'], ['HR', '', '']]);
  await screen.getByRole('button', 'New letter').tap();
  const form = screen.getByRole('form', 'New letter');
  const paper = screen.getByRole('article', 'Excuse letter EL-2026-0001');

  await pick(screen, form, 'Department', 'IT');
  await expect(paper).toContainText('Noted by: Gio Sy IT Head Ines Navarro HR Officer');
  await pick(screen, form, 'Department', 'Marketing');
  await expect(paper).toContainText('Noted by: Rosa Lim Marketing Head Ines Navarro HR Officer');
  await pick(screen, form, 'Department', 'HR');
  await expect(paper).toContainText('Noted by: Ines Navarro HR Officer');

  // An employee's is signed by those who note employees' letters alone: nobody is set for those here.
  await pick(screen, form, 'Intern or employee', 'Employee');
  await pick(screen, form, 'Department', 'IT');
  await expect(paper).not.toContainText('Gio Sy');
  await pick(screen, form, 'Intern or employee', 'Intern');
  await expect(paper).toContainText('Noted by: Gio Sy IT Head');

  // Their own letter is for the other to sign.
  await pick(screen, form, 'Department', 'IT');
  await form.getByRole('textbox', 'Name').fill('Gio Sy');
  await expect(paper).toContainText('Noted by: Ines Navarro HR Officer');

  // A title with no name is refused, and a department taken off is no longer there to pick.
  await screen.getByRole('button', 'Letter settings…').tap();
  const sheet = screen.getByRole('dialog', 'Letter settings');

  await sheet.getByRole('textbox', 'Signatory 2', { exact: true }).fill('');
  await sheet.getByRole('button', 'Save settings').tap();
  await expect(sheet.getByRole('alert')).toHaveText('Enter the name that goes with this title.');
  await sheet.getByRole('button', 'Remove Marketing').tap();
  await sheet.getByRole('button', 'Save settings').tap();
  await form.getByRole('combobox', 'Department').tap();
  await expect(screen.getByRole('option', 'HR')).toBeVisible();
  await expect(screen.getByRole('option', 'Marketing')).toHaveCount(0);
});

test('a letter is written in its writer\'s own words, which follow the days picked and are sent as written (docs/adr/0109)', async ({ app, screen, browser }) => {
  await app.open('/#excuses');
  await setOffice(screen, 'Inés Navarro');
  await screen.getByRole('button', 'New letter').tap();
  const form = screen.getByRole('form', 'New letter');
  const paper = screen.getByRole('article', 'Excuse letter EL-2026-0001');
  const letter = form.getByRole('textbox', 'Letter');

  await form.getByRole('textbox', 'Name').fill('Bianca Torres');
  await form.getByRole('textbox', 'Department').fill('Marketing');
  await form.getByRole('textbox', 'Reason').fill('Dentist');
  // Nobody signs in here, so there is no Claude to ask.
  await expect(form.getByRole('button', 'Draft the letter with Claude')).toHaveCount(0);

  // It starts from the company's words, and going back to them needs no asking while they are untouched.
  await form.getByRole('button', 'Write it myself').tap();
  await expect(letter).toHaveValue(/^I am respectfully requesting permission .* on Tuesday, November 03, 2026 Dentist\./);
  await form.getByRole('button', 'Use the company’s words').tap();
  await expect(letter).toHaveCount(0);

  await form.getByRole('button', 'Write it myself').tap();
  await letter.fill('I ask to be absent on Tuesday, November 03, 2026, as I am seeing my dentist.\n\nThank you.');
  await form.getByLabel('Date').fill('2026-11-05');
  await expect(letter).toHaveValue('I ask to be absent on Thursday, November 05, 2026, as I am seeing my dentist.\n\nThank you.');
  await expect(paper).toContainText('absent on Thursday, November 05, 2026, as I am seeing my dentist.');
  await expect(paper).not.toContainText('I apologize for any inconvenience');

  // Words that no longer say the days are pointed out, and too few are refused.
  await letter.fill('I am seeing my dentist.');
  await expect(form.getByRole('note')).toHaveText('The letter does not say “on Thursday, November 05, 2026”. Check that its days are right.');
  await sign(form);
  await form.getByRole('button', 'Send to HR').tap();
  await expect(form.getByRole('alert')).toContainText('Write the letter in 40 to 1200 characters, or go back to the company’s words.');
  await letter.fill('I ask to be absent on Thursday, November 05, 2026, as I am seeing my dentist.');
  await form.getByRole('button', 'Send to HR').tap();
  await expect(screen.getByRole('dialog', 'EL-2026-0001 sent to HR.')).toBeVisible();

  // It opens again as it was written.
  await browser.reload();
  await screen.getByRole('tab', /^All letters/).tap();
  await screen.getByRole('row', /^EL-2026-0001/).tap();
  await expect(screen.getByRole('form', 'Editing EL-2026-0001').getByRole('textbox', 'Letter')).toHaveValue('I ask to be absent on Thursday, November 05, 2026, as I am seeing my dentist.');
});

test('the kind of reason follows what is typed until one is picked, which stays (docs/adr/0111)', async ({ app, screen }) => {
  await app.open('/#excuses');
  await setOffice(screen, 'Inés Navarro');
  await screen.getByRole('button', 'New letter').tap();
  const form = screen.getByRole('form', 'New letter');
  const kind = form.getByRole('combobox', 'Kind of reason');
  const reason = form.getByRole('textbox', 'Reason');

  await form.getByRole('textbox', 'Name').fill('Bianca Torres');
  await form.getByRole('textbox', 'Department').fill('Marketing');
  await reason.fill(THESIS);
  await expect(kind).toHaveText('Academic');
  await reason.fill('nilalagnat po ako');
  await expect(kind).toHaveText('Medical');
  await reason.fill('as my mother is in the hospital and I have to look after her');
  await expect(kind).toHaveText('Family emergency');

  await pick(screen, form, 'Kind of reason', 'Personal');
  await reason.fill('as I have a fever and need to rest at home for the day');
  await expect(kind).toHaveText('Personal');
  await sign(form);
  await form.getByRole('button', 'Send to HR').tap();
  await expect(screen.getByRole('dialog', 'EL-2026-0001 sent to HR.')).toBeVisible();

  // It opens again with the kind picked, whatever the reason says.
  await screen.getByRole('button', 'New letter').tap();
  await screen.getByRole('tab', /^All letters/).tap();
  await screen.getByRole('row', /^EL-2026-0001/).tap();
  await expect(screen.getByRole('form', 'Editing EL-2026-0001').getByRole('combobox', 'Kind of reason')).toHaveText('Personal');
});

test('saves a letter already sent outside Keystone, with its original, without sending it to HR', async ({ app, screen }) => {
  await app.open('/#excuses');
  await screen.getByRole('button', 'Save a sent letter').tap();
  const form = screen.getByRole('form', 'Letter already sent');
  const save = form.getByRole('button', 'Save letter');

  await form.getByRole('textbox', 'Name').fill('Bianca Torres');
  await form.getByRole('textbox', 'Department').fill('Marketing');
  // Weeks ago, which a letter to send may not be.
  await form.getByRole('textbox', 'Date', { exact: true }).fill('2026-10-05');
  await form.getByRole('textbox', 'Sent on').fill('2026-10-02');
  await expect(form.getByRole('button', 'Save draft')).toBeHidden();
  await save.tap();
  await expect(form.getByRole('alert')).toHaveText('Pick the original letter, or give the reason.');

  // A picture shows as it is; the PDF picked in its place is opened from there.
  await form.getByRole('button', 'Pick the letter…').setInputFiles('shared/logo.png');
  await expect(screen.getByRole('img', 'Original of EL-2026-0001')).toBeVisible();
  await form.getByRole('button', 'Pick another…').setInputFiles('e2e/support/fixtures/medical-certificate.pdf');
  const original = screen.getByRole('region', 'Original of EL-2026-0001');

  await expect(original).toContainText('medical-certificate.pdf');
  await save.tap();
  await expect(screen.getByRole('dialog', 'EL-2026-0001 saved. Nothing was sent to HR.')).toBeVisible();

  await screen.getByRole('tab', /^All letters/).tap();
  await expect(screen.getByRole('table', 'Excuse letters').getByRole('row', /^EL-2026-0001 Oct 2, 2026 Bianca Torres Intern · Marketing Oct 5, 2026 1 day On file/)).toBeVisible();
  await expect(screen.getByText('No letter waits for HR.')).toBeVisible();

  // The calendar marks the day, and the letter opens from it with its original, after a reload too.
  await app.open('/?again#excuses');
  await screen.getByRole('tab', 'Calendar').tap();
  await screen.getByRole('button', 'The month before').tap();
  await screen.getByRole('listitem', 'October 5, 2026', { exact: true }).getByRole('button', 'Bianca Torres On file').tap();
  await expect(screen.getByRole('form', 'Editing EL-2026-0001')).toContainText('EL-2026-0001 is on file. It was sent outside Keystone.');
  await expect(original.getByRole('button', 'Open original')).toBeVisible();

  await app.open('/#activity');
  await expect(screen.getByText('EL-2026-0001 put on file by Bianca Torres, sent outside Keystone.')).toBeVisible();
});
