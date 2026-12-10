import { readFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';
import { test, type Browser, type WebApp } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';

// Daily Progress Report (packages/modules/daily-progress, docs/adr/0066): what each intern did each day. The sample
// records have no interns, so a test that adds them from Interns puts these made-up ones where the browser keeps the
// records, beside the sample records. The clock is Monday, Nov 2, 2026.

const base = { school: 'Sample University', batch: 3, start: '2026-10-26', end: '', schedule: 'Mon-Fri', hours: 486, endorsement: '', medical: '', police: '', moa: '', cv: '', proof: '', volunteer: false, remarks: '' };

const INTERNS = {
  interns: [
    { ...base, no: 'IN-0001', name: 'Gio Sy', idNo: 'APG-2026-015', status: 'Ongoing' },
    { ...base, no: 'IN-0002', name: 'Hana Go', idNo: 'APG-2026-016', status: 'Ongoing' },
    { ...base, no: 'IN-0003', name: 'Fe Lim', idNo: 'APG-2026-014', status: 'Completed' },
  ],
};

/** Opens the Daily Progress Report with the made-up interns saved beside the sample records. */
async function withInterns(app: WebApp, browser: Browser) {
  await app.open('/#daily-progress');
  await browser.evaluate((interns: string) => {
    const state = JSON.parse(localStorage.getItem('keystone-state') ?? '{}');

    localStorage.setItem('keystone-state', JSON.stringify({ ...state, ext: { ...state.ext, interns: JSON.parse(interns) } }));
  }, JSON.stringify(INTERNS));
  await browser.reload();
}

test('adds the interns on OJT to the day, counts their listings, and logs a task with its checklist', async ({ app, screen, browser }) => {
  await withInterns(app, browser);

  await expect(screen.getByRole('heading', { name: 'Daily Progress Report', level: 1 })).toBeVisible();
  await expect(screen.getByText('Nothing logged this month yet. Add the interns present today, then what each one does.')).toBeVisible();
  await expect(screen.getByText('Nobody is logged on Monday, Nov 2, 2026. Add the interns present.')).toBeVisible();

  // Those on OJT in Interns are offered; Fe Lim, whose OJT is completed, is not.
  await expect(screen.getByRole('checkbox', 'Fe Lim')).toBeHidden();
  await screen.getByRole('button', 'Tick all').tap();
  await screen.getByRole('button', 'Add 2 interns').tap();
  await expect(screen.getByRole('dialog', '2 interns added to Nov 2, 2026.')).toBeVisible();
  await expect(screen.getByText('Everyone on OJT is on Monday, Nov 2, 2026.')).toBeVisible();

  const gio = screen.getByRole('region', 'Gio Sy');
  const hana = screen.getByRole('region', 'Hana Go');

  await expect(gio.getByText('APG-2026-015')).toBeVisible();
  await expect(gio.getByText('Look for listing and inquiries')).toBeVisible();

  // Listings and inquiries step up and down by one, without a word.
  await gio.getByRole('button', 'One more listing for Gio Sy').tap();
  await gio.getByRole('button', 'One more listing for Gio Sy').tap();
  await gio.getByRole('button', 'One more inquiry for Gio Sy').tap();
  await expect(gio.getByRole('group', 'Listings for Gio Sy').getByRole('status')).toHaveText('2');
  await expect(gio.getByRole('group', 'Inquiries for Gio Sy').getByRole('status')).toHaveText('1');
  await expect(hana.getByRole('button', 'One inquiry fewer for Hana Go')).toBeDisabled();
  await expect(screen.getByText('Most: Gio Sy (2)')).toBeVisible();

  // A task pasted as several lines: the first is the task, the rest its checklist.
  await hana.getByRole('button', 'Add a task').tap();
  const add = screen.getByRole('dialog', 'A task for Hana Go').getByRole('form', 'Add a task for Hana Go');

  await add.getByRole('button', 'Add task').tap();
  await expect(add.getByRole('alert')).toHaveText('Type what Hana Go did.');
  await add.getByRole('textbox', 'Task').fill('Posting\n• Makati, 1,110 Gil Puyat Avenue\n• Taguig, 70 Rizal Dr.');
  await add.getByRole('button', 'Add task').tap();
  await expect(screen.getByRole('dialog', 'Task added for Hana Go.')).toBeVisible();
  await expect(hana.getByText('Posting', { exact: true })).toBeVisible();
  await hana.getByRole('checkbox', 'Taguig, 70 Rizal Dr.').tap();
  await expect(hana.getByRole('checkbox', 'Taguig, 70 Rizal Dr.')).toBeChecked();
  await expect(hana.getByRole('checkbox', 'Makati, 1,110 Gil Puyat Avenue')).not.toBeChecked();

  // Completing it ticks the whole checklist.
  await hana.getByRole('combobox', 'Status of Posting').tap();
  await screen.getByRole('option', 'Completed').tap();
  await expect(hana.getByRole('checkbox', 'Makati, 1,110 Gil Puyat Avenue')).toBeChecked();

  // Its time, and a line added to its checklist.
  await hana.getByRole('button', 'Change Posting').tap();
  const change = screen.getByRole('dialog', 'Change a task').getByRole('form', 'Change the task for Hana Go');

  await change.getByRole('textbox', 'Time').fill('1:00 PM - 3:00 PM');
  await change.getByRole('textbox', 'Add to the checklist').fill('Pasig, 49 Shaw Blvd.');
  await change.getByRole('button', 'Save task').tap();
  await expect(hana.getByText('1:00 PM - 3:00 PM')).toBeVisible();
  await expect(hana.getByRole('checkbox', 'Pasig, 49 Shaw Blvd.')).not.toBeChecked();

  await expect(screen.getByText('2 interns logged today; 2 listings and 1 inquiry found in November 2026.')).toBeVisible();

  // Kept, and in the Activity Log.
  await browser.reload();
  await expect(screen.getByRole('region', 'Hana Go').getByText('1:00 PM - 3:00 PM')).toBeVisible();
  await expect(screen.getByRole('region', 'Gio Sy').getByRole('group', 'Listings for Gio Sy').getByRole('status')).toHaveText('2');

  // On Home, who is logged today; on Overview, the month's listings.
  await app.open('/');
  await expect(screen.getByRole('main').getByRole('list').first().getByRole('button', /^Daily Progress Report .* Logged today 2$/)).toBeVisible();
  await app.open('/#overview');
  await expect(screen.getByRole('definition').filter({ hasText: '1 inquiry · most by Gio Sy (2)' })).toBeVisible();
  await app.open('/#activity');
  await screen.getByRole('group', 'Module').getByRole('button', 'Daily progress').tap();
  await expect(screen.getByText('Gio Sy, Hana Go logged on Nov 2, 2026.')).toBeVisible();
});

test('without anyone on OJT, takes a typed name, and takes them off the day again', async ({ app, screen }) => {
  await app.open('/#daily-progress');

  await expect(screen.getByText(/^Nobody is on OJT in Interns\. Type a name, or add the interns there first\./)).toBeVisible();
  const typed = screen.getByRole('form', 'Add someone by name');

  await typed.getByRole('textbox', 'Someone else').fill('ana cruz');
  await typed.getByRole('button', 'Add').tap();
  await expect(screen.getByRole('dialog', 'Ana Cruz added to Nov 2, 2026.')).toBeVisible();

  await typed.getByRole('textbox', 'Someone else').fill('Ana Cruz');
  await typed.getByRole('button', 'Add').tap();
  await expect(screen.getByRole('dialog', 'Ana Cruz is already on Nov 2, 2026.')).toBeVisible();

  // Nothing logged yet, so nothing is asked.
  await screen.getByRole('region', 'Ana Cruz').getByRole('button', 'Take off the day').tap();
  await expect(screen.getByRole('dialog', 'Ana Cruz taken off Nov 2, 2026.')).toBeVisible();
  await expect(screen.getByText('Nobody is logged on Monday, Nov 2, 2026. Add the interns present.')).toBeVisible();
});

test('moves from day to day, and asks before taking off someone with work logged', async ({ app, screen }) => {
  await app.open('/#daily-progress');
  const typed = screen.getByRole('form', 'Add someone by name');

  await screen.getByRole('button', 'The day before').tap();
  await expect(screen.getByText('Sunday, Nov 1, 2026', { exact: true })).toBeVisible();
  await typed.getByRole('textbox', 'Someone else').fill('Ben Reyes');
  await typed.getByRole('button', 'Add').tap();
  await expect(screen.getByRole('dialog', 'Ben Reyes added to Nov 1, 2026.')).toBeVisible();
  await screen.getByRole('region', 'Ben Reyes').getByRole('button', 'One more listing for Ben Reyes').tap();

  await screen.getByRole('button', 'Today').tap();
  await expect(screen.getByRole('region', 'Ben Reyes')).toBeHidden();
  await screen.getByRole('button', 'The day before').tap();

  await screen.getByRole('region', 'Ben Reyes').getByRole('button', 'Take off the day').tap();
  const ask = screen.getByRole('alertdialog', 'Take Ben Reyes off Sunday, Nov 1, 2026?');

  await expect(ask.getByText('Their 1 task on the day come off with them.')).toBeVisible();
  await ask.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await ask.getByRole('button', 'Take off the day').tap();
  await expect(screen.getByRole('region', 'Ben Reyes')).toBeHidden();
});

test('prints the week as the progress report, and exports it as a PDF', async ({ app, screen, browser }) => {
  await withInterns(app, browser);
  await screen.getByRole('button', 'Tick all').tap();
  await screen.getByRole('button', 'Add 2 interns').tap();
  await expect(screen.getByRole('region', 'Gio Sy')).toBeVisible();

  await screen.getByRole('tab', 'Progress report').tap();
  const form = screen.getByRole('form', 'Monday, Nov 2, 2026');

  await expect(form.getByText('2 tasks on 1 day.')).toBeVisible();
  await form.getByRole('combobox', 'Report').tap();
  await screen.getByRole('option', 'Week (Mon–Fri)').tap();
  const week = screen.getByRole('form', 'Nov 2–6, 2026');

  await expect(week).toBeVisible();
  await expect(screen.getByRole('table').first().getByRole('row', /^Gio Sy Look for listing and inquiries — In progress$/)).toBeVisible();
  await expect(week.getByRole('button', 'Print')).toBeVisible();

  const file = await browser.waitForDownload(async () => {
    await week.getByRole('button', 'Export PDF').tap();
    await expect(screen.getByRole('dialog', 'Saved Daily progress report Nov 2–6, 2026.pdf.')).toBeVisible({ timeout: 20_000 });
  });

  expect(file.suggestedFilename).toBe('Daily progress report Nov 2–6, 2026.pdf');
  expect((await readFile(file.absolutePath)).subarray(0, 5).toString()).toBe('%PDF-');

  const word = await browser.waitForDownload(async () => {
    await week.getByRole('button', 'Export Word').tap();
    await expect(screen.getByRole('dialog', 'Saved Daily progress report Nov 2–6, 2026.docx.')).toBeVisible({ timeout: 20_000 });
  });

  expect(strFromU8(unzipSync(await readFile(word.absolutePath))['word/document.xml'])).toContain('MONDAY, NOV 2, 2026');
});

/** Logs Ana Cruz today, Monday Nov 2, with her listings and one more task. */
async function anaToday(screen: Screen, task: string) {
  const typed = screen.getByRole('form', 'Add someone by name');

  await typed.getByRole('textbox', 'Someone else').fill('Ana Cruz');
  await typed.getByRole('button', 'Add').tap();
  const ana = screen.getByRole('region', 'Ana Cruz');

  await ana.getByRole('button', 'One more listing for Ana Cruz').tap();
  await ana.getByRole('button', 'Add a task').tap();
  const add = screen.getByRole('form', 'Add a task for Ana Cruz');

  await add.getByRole('textbox', 'Task').fill(task);
  await add.getByRole('button', 'Add task').tap();
  await expect(screen.getByRole('dialog', 'Task added for Ana Cruz.')).toBeVisible();
}

test('writes the week\'s school report from the logs, day by day or as one paragraph, and keeps what is typed', async ({ app, screen, browser }) => {
  await app.open('/#daily-progress');
  await anaToday(screen, 'Posting');

  await screen.getByRole('tab', 'School report').tap();
  const form = screen.getByRole('form', 'Ana Cruz');
  const monday = form.getByRole('textbox', 'Monday, November 2, 2026');

  await expect(form.getByRole('combobox', 'Intern')).toHaveText('Ana Cruz');
  await expect(monday).toHaveValue('• Look for listing and inquiries (1 listing)\n• Posting');
  await expect(form.getByText('1 listing and 0 inquiries in November 2, 2026 – November 6, 2026.')).toBeVisible();

  // As the Daily Progress Report app wrote it: the bullets as one formal paragraph.
  await form.getByRole('button', 'Write as paragraphs').tap();
  await expect(screen.getByRole('dialog', '1 day written as paragraphs.')).toBeVisible();
  await expect(monday).toHaveValue(/^I searched for property listings and monitored client inquiries, successfully recording 1 listing, and created and published social media property postings/);

  // What is typed is kept, and survives a reload.
  await form.getByRole('textbox', 'Tuesday, November 3, 2026').fill('Attended the orientation on property law.');
  await browser.reload();
  await screen.getByRole('tab', 'School report').tap();
  await expect(form.getByRole('textbox', 'Tuesday, November 3, 2026')).toHaveValue('Attended the orientation on property law.');
  await form.getByRole('button', 'Back to the logs\' bullets').tap();
  await expect(form.getByRole('textbox', 'Tuesday, November 3, 2026')).toHaveValue('');

  await form.getByRole('combobox', 'Written as').tap();
  await screen.getByRole('option', 'The week in one paragraph').tap();
  await expect(form.getByRole('textbox', 'The week')).toHaveValue(/^During the week of November 2, 2026 – November 6, 2026, I searched for property listings/);

  const file = await browser.waitForDownload(async () => {
    await form.getByRole('button', 'Export PDF').tap();
    await expect(screen.getByRole('dialog', 'Saved Ana Cruz weekly report November 2, 2026 to November 6, 2026.pdf.')).toBeVisible({ timeout: 20_000 });
  });

  expect((await readFile(file.absolutePath)).subarray(0, 5).toString()).toBe('%PDF-');

  // And as a Word document, for a school that asks for one.
  const word = await browser.waitForDownload(async () => {
    await form.getByRole('button', 'Export Word').tap();
    await expect(screen.getByRole('dialog', 'Saved Ana Cruz weekly report November 2, 2026 to November 6, 2026.docx.')).toBeVisible({ timeout: 20_000 });
  });

  const docx = unzipSync(await readFile(word.absolutePath));

  expect(strFromU8(docx['word/document.xml'])).toContain('During the week of November 2, 2026 – November 6, 2026, I searched for property listings');
});

test('works out a turnover from the logs, hands each job task to someone, and keeps it saved', async ({ app, screen, browser }) => {
  await app.open('/#daily-progress');
  await anaToday(screen, 'Updated the company website listings page');

  await screen.getByRole('tab', 'Turnover').tap();
  const form = screen.getByRole('form', 'Ana Cruz');

  await expect(form.getByText('Worked out from 2 logs (Nov 2, 2026), 1 of them past routine work. Change anything, then save it.')).toBeVisible();
  await expect(form.getByRole('textbox', 'Role')).toHaveValue('IT Associate');
  await expect(form.getByRole('textbox', 'Job task 1')).toHaveValue('Developing, revising, and maintaining company websites.');

  await form.getByRole('combobox', 'Turned over to, job task 1').fill('Gio Sy');
  await form.getByRole('button', 'Add a job task').tap();
  await form.getByRole('textbox', 'Job task 2').fill('Keeping the **listings folder** in order.');
  await form.getByRole('combobox', 'Turned over to, job task 2').fill('Hana Go');
  await form.getByRole('button', 'Save turnover').tap();
  await expect(screen.getByRole('dialog', 'Ana Cruz\'s turnover saved.')).toBeVisible();

  // The paper: each job task beside who takes it over, the bold part in bold.
  await expect(screen.getByRole('row', 'Developing, revising, and maintaining company websites. Gio Sy')).toBeVisible();
  await expect(screen.getByRole('row', 'Keeping the listings folder in order. Hana Go').getByText('listings folder', { exact: true })).toBeVisible();

  await browser.reload();
  await screen.getByRole('tab', 'Turnover').tap();
  await expect(form.getByText('Saved Nov 2, 2026.')).toBeVisible();
  await expect(form.getByRole('textbox', 'Job task 2')).toHaveValue('Keeping the **listings folder** in order.');

  const word = await browser.waitForDownload(async () => {
    await form.getByRole('button', 'Export Word').tap();
    await expect(screen.getByRole('dialog', 'Saved Ana Cruz turnover.docx.')).toBeVisible({ timeout: 20_000 });
  });

  expect(strFromU8(unzipSync(await readFile(word.absolutePath))['word/document.xml'])).toContain('listings folder');

  await form.getByRole('button', 'Start again from the logs').tap();
  await expect(screen.getByRole('dialog', 'The turnover is worked out from the logs again.')).toBeVisible();
  await expect(form.getByRole('textbox', 'Job task 2')).toBeHidden();
});
