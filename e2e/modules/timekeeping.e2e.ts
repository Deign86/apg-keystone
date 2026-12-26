import { test } from '@e2e-dev/web';
import { readFile } from 'node:fs/promises';
import { expect, type Screen } from 'e2e';
import { ANGELICA, dayOf, JUAN, openWith, RAFAEL } from '../support/employee-days';

// Timekeeping (packages/modules/timekeeping). The clock starts at 10:00 on Monday, Nov 2, 2026, so anyone timed in
// now is two hours late. The sample data has four employees and no time records.

/** Times someone in or out for them, from today's board, saying why they have no card. */
async function assist(screen: Screen, does: 'Time in' | 'Time out', name: string) {
  await screen.getByRole('table', 'Today').getByRole('button', `${does} ${name}`).tap();
  await screen.getByRole('form', `${does} ${name}`).getByRole('button', does).tap();
}

test('times an employee in from today\'s board, and Home counts them in', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  await expect(screen.getByText(/^0 of 4 employees timed in today\. Not in yet: Juan Miguel P\. Reyes, /)).toBeVisible();
  const today = screen.getByRole('table', 'Today');

  await assist(screen, 'Time in', 'Angelica S. Bautista');
  await expect(screen.getByRole('dialog', 'Angelica S. Bautista timed in at 10:00 AM, 2 hr late.')).toBeVisible();

  const row = today.getByRole('row', /^Angelica S\. Bautista /);

  await expect(row.getByRole('cell', '10:00 AM')).toBeVisible();
  await expect(row.getByRole('cell', 'Late 2 hr')).toBeVisible();
  await expect(row.getByRole('cell', /Assisted: Forgot ID card$/)).toBeVisible();
  await expect(row.getByRole('button', 'Time out Angelica S. Bautista')).toBeVisible();
  await expect(screen.getByText(/^1 of 4 employees timed in today\./)).toBeVisible();

  await app.open('/#home');
  await expect(screen.getByRole('button', /^Timekeeping /)).toContainText('1 of 4');
});

test('times an employee out only after the minute they timed in, and Overview counts who is in and late', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  const today = screen.getByRole('table', 'Today');

  // A time out in the same minute as the time in is refused, and the button stays.
  await assist(screen, 'Time in', 'Angelica S. Bautista');
  await assist(screen, 'Time out', 'Angelica S. Bautista');
  const refused = screen.getByRole('form', 'Time out Angelica S. Bautista');

  await expect(refused.getByRole('alert')).toHaveText('Angelica S. Bautista timed in at 10:00 AM; time out after that.');
  await refused.getByRole('button', 'Cancel').tap();
  await expect(today.getByRole('button', 'Time out Angelica S. Bautista')).toBeVisible();

  // Juan came in at 8:00 but forgot to time in: HR corrects today, then he times out now.
  await screen.getByRole('table', 'Daily time record').getByRole('row', /^Mon · Nov 2 /).tap();
  const form = screen.getByRole('form', 'Correct Nov 2, 2026');

  await form.getByRole('textbox', 'Time in').fill('08:00');
  await form.getByRole('textbox', 'Note').fill('Forgot to time in');
  await form.getByRole('button', 'Save day').tap();
  await expect(form).toBeHidden();
  await assist(screen, 'Time out', 'Juan Miguel P. Reyes');
  await expect(screen.getByRole('dialog', 'Juan Miguel P. Reyes timed out at 10:00 AM.')).toBeVisible();

  const row = today.getByRole('row', /^Juan Miguel P\. Reyes /);

  // Out before the lunch hour ends: only the morning, so a half day.
  await expect(row.getByRole('cell', '8:00 AM')).toBeVisible();
  await expect(row.getByRole('cell', '10:00 AM')).toBeVisible();
  await expect(row.getByRole('cell', 'Half day')).toBeVisible();
  await expect(row.getByRole('button', /^Correct /)).toBeVisible();

  // Two in, and only Angelica came late.
  await app.open('/#overview');
  await expect(screen.getByRole('definition').filter({ hasText: '2 of 4' })).toBeVisible();
  await expect(screen.getByRole('definition').filter({ hasText: '1 late' })).toBeVisible();

  // The refused time out wrote nothing.
  await app.open('/#activity');
  await screen.getByRole('group', 'Module').getByRole('button', 'Timekeeping').tap();
  const entries = screen.getByRole('region', 'Entries').getByRole('listitem');

  await expect(entries).toHaveCount(3);
  await expect(entries).toContainText([
    'DTR Juan Miguel P. Reyes timed out at 10:00 AM (assisted: Forgot ID card).',
    'DTR Nov 2, 2026 for Juan Miguel P. Reyes corrected: in 8:00 AM.',
    'DTR Angelica S. Bautista timed in at 10:00 AM, 2 hr late (assisted: Forgot ID card).',
  ]);
});

test('shows the daily time record of the employee picked', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  await assist(screen, 'Time in', 'Angelica S. Bautista');
  const record = screen.getByRole('table', 'Daily time record');

  // The first employee's record shows until another is picked.
  await expect(record.getByRole('row', /^Mon · Nov 2 /).getByRole('cell', 'Not in yet')).toBeVisible();

  await screen.getByRole('combobox', 'Employee').tap();
  await screen.getByRole('option', 'Angelica S. Bautista').tap();
  const day = record.getByRole('row', /^Mon · Nov 2 /);

  await expect(day.getByRole('cell', '10:00 AM')).toBeVisible();
  await expect(day.getByRole('cell', 'Late 2 hr')).toBeVisible();

  // Opening a day corrects hers, not his.
  await day.tap();
  await expect(screen.getByRole('form', 'Correct Nov 2, 2026')).toContainText('Angelica S. Bautista · Nov 2, 2026');
});

test('corrects a day with a note, refuses times it cannot read, and leaves the day as it was on Cancel', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  await screen.getByRole('combobox', 'Cut-off').tap();
  await screen.getByRole('option', 'Oct 16–31, 2026').tap();
  const record = screen.getByRole('table', 'Daily time record');

  await record.getByRole('row', /^Thu · Oct 29 /).tap();
  let form = screen.getByRole('form', 'Correct Oct 29, 2026');

  await form.getByRole('textbox', 'Time in').fill('08:00');
  await form.getByRole('button', 'Cancel').tap();
  await expect(form).toBeHidden();
  await expect(record.getByRole('row', /^Thu · Oct 29 /).getByRole('cell', 'Absent')).toBeVisible();

  await record.getByRole('row', /^Fri · Oct 30 /).tap();
  form = screen.getByRole('form', 'Correct Oct 30, 2026');
  const timeIn = form.getByRole('textbox', 'Time in');
  const timeOut = form.getByRole('textbox', 'Time out');
  const overtime = form.getByRole('textbox', 'Approved overtime (hours)');
  const save = form.getByRole('button', 'Save day');

  // Each refusal is also a message at the foot of the window; however many stack up, the dialog's Save stays in front.
  await timeIn.fill('8');
  await timeOut.fill('17:00');
  await save.tap();
  await expect(form.getByRole('alert')).toHaveText('Enter the time in as hours and minutes, like 08:00.');
  // The field each refusal is about is marked and has the focus, and typing in it clears the mark.
  await expect(timeIn).toHaveAttribute('aria-invalid', 'true');
  await expect(timeIn).toBeFocused();
  await expect(timeOut).not.toHaveAttribute('aria-invalid', 'true');

  await timeIn.fill('08:10');
  await expect(timeIn).not.toHaveAttribute('aria-invalid', 'true');
  await timeOut.fill('5 PM');
  await save.tap();
  await expect(form.getByRole('alert')).toHaveText('Enter the time out as hours and minutes, like 17:00.');
  await expect(timeOut).toHaveAttribute('aria-invalid', 'true');
  await expect(timeOut).toBeFocused();
  await expect(timeIn).not.toHaveAttribute('aria-invalid', 'true');

  await timeIn.fill('');
  await timeOut.fill('17:00');
  await expect(timeOut).not.toHaveAttribute('aria-invalid', 'true');
  await save.tap();
  await expect(form.getByRole('alert')).toHaveText('Enter the time in as well as the time out.');
  await expect(timeIn).toHaveAttribute('aria-invalid', 'true');
  await expect(timeIn).toBeFocused();

  await timeIn.fill('08:10');
  await overtime.fill('20');
  await save.tap();
  await expect(form.getByRole('alert')).toHaveText('Enter overtime as hours, from 0 to 16.');
  await expect(overtime).toHaveAttribute('aria-invalid', 'true');
  await expect(overtime).toBeFocused();

  // The note is shown in the day's remarks.
  await overtime.fill('');
  await expect(overtime).not.toHaveAttribute('aria-invalid', 'true');
  const note = form.getByRole('textbox', 'Note');

  await note.fill('Badge reader was down');
  await save.tap();
  await expect(screen.getByRole('dialog', 'Oct 30, 2026 saved for Juan Miguel P. Reyes.')).toBeVisible();

  const friday = record.getByRole('row', /^Fri · Oct 30 /);

  await expect(friday.getByRole('cell', 'On time (grace)')).toBeVisible();
  await expect(friday.getByRole('cell', /Badge reader was down/)).toBeVisible();

  await app.open('/#activity');
  await screen.getByRole('group', 'Module').getByRole('button', 'Timekeeping').tap();
  const entries = screen.getByRole('region', 'Entries').getByRole('listitem');

  await expect(entries).toHaveCount(1);
  await expect(entries.first()).toContainText('DTR Oct 30, 2026 for Juan Miguel P. Reyes corrected: in 8:10 AM, out 5:00 PM.');
});

test('names a past day left without a time-out, and clears a day HR empties', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  await screen.getByRole('combobox', 'Cut-off').tap();
  await screen.getByRole('option', 'Oct 16–31, 2026').tap();
  const friday = screen.getByRole('table', 'Daily time record').getByRole('row', /^Fri · Oct 30 /);

  await friday.tap();
  let form = screen.getByRole('form', 'Correct Oct 30, 2026');

  await form.getByRole('textbox', 'Time in').fill('08:00');
  await form.getByRole('textbox', 'Note').fill('From the logbook');
  await form.getByRole('button', 'Save day').tap();
  await expect(form).toBeHidden();

  // The screen's line becomes the finding, and the day says what is missing.
  await expect(screen.getByText('Juan Miguel P. Reyes did not time out on Oct 30, 2026.')).toBeVisible();
  await expect(friday.getByRole('cell', 'No time-out')).toBeVisible();

  // Clearing every field removes the day.
  await friday.tap();
  form = screen.getByRole('form', 'Correct Oct 30, 2026');
  await form.getByRole('textbox', 'Time in').fill('');
  await form.getByRole('textbox', 'Note').fill('');
  await form.getByRole('button', 'Save day').tap();
  await expect(screen.getByRole('dialog', 'Oct 30, 2026 cleared for Juan Miguel P. Reyes.')).toBeVisible();
  await expect(friday.getByRole('cell', 'Absent')).toBeVisible();
  await expect(screen.getByText(/^0 of 4 employees timed in today\./)).toBeVisible();

  await app.open('/#activity');
  await screen.getByRole('group', 'Module').getByRole('button', 'Timekeeping').tap();
  await expect(screen.getByRole('region', 'Entries').getByRole('listitem').first()).toContainText('DTR Oct 30, 2026 cleared for Juan Miguel P. Reyes.');
});

test('corrects past days, and gives the week\'s 15-minute grace to the earliest late arrival', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  await screen.getByRole('combobox', 'Cut-off').tap();
  await screen.getByRole('option', 'Oct 16–31, 2026').tap();
  const record = screen.getByRole('table', 'Daily time record');

  // Friday: in at 8:10 uses the week's grace.
  await record.getByRole('row', /^Fri · Oct 30 /).tap();
  let form = screen.getByRole('form', 'Correct Oct 30, 2026');

  await form.getByRole('textbox', 'Time in').fill('08:10');
  await form.getByRole('textbox', 'Time out').fill('17:00');
  await form.getByRole('textbox', 'Note').fill('From the logbook');
  await form.getByRole('button', 'Save day').tap();
  await expect(record.getByRole('row', /^Fri · Oct 30 /).getByRole('cell', 'On time (grace)')).toBeVisible();

  // Thursday, earlier in the same week, at 8:05 and out at 4:30: the grace moves to Thursday, so Friday is late.
  await record.getByRole('row', /^Thu · Oct 29 /).tap();
  form = screen.getByRole('form', 'Correct Oct 29, 2026');
  await form.getByRole('textbox', 'Time in').fill('08:05');
  await form.getByRole('textbox', 'Time out').fill('16:30');
  await form.getByRole('textbox', 'Note').fill('From the logbook');
  await form.getByRole('button', 'Save day').tap();

  await expect(record.getByRole('row', /^Thu · Oct 29 /).getByRole('cell', 'On time (grace)')).toBeVisible();
  await expect(record.getByRole('row', /^Thu · Oct 29 /).getByRole('cell', /1 hour undertime/)).toBeVisible();
  await expect(record.getByRole('row', /^Fri · Oct 30 /).getByRole('cell', 'Late 10 min')).toBeVisible();
  await expect(screen.getByText(/^2 of 11 working days worked so far · 9 absences · 0 half days · 2 hr late or undertime/)).toBeVisible();
});

test('refuses a time out before the time in', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  await screen.getByRole('table', 'Daily time record').getByRole('row', /^Mon · Nov 2 /).tap();
  const form = screen.getByRole('form', 'Correct Nov 2, 2026');

  await form.getByRole('textbox', 'Time in').fill('09:00');
  await form.getByRole('textbox', 'Time out').fill('08:00');
  await form.getByRole('button', 'Save day').tap();
  await expect(form.getByRole('alert')).toHaveText('The time out must be after the time in.');
  await expect(form.getByRole('textbox', 'Time out')).toHaveAttribute('aria-invalid', 'true');
  await expect(form.getByRole('textbox', 'Time out')).toBeFocused();
  await expect(form.getByRole('textbox', 'Time in')).not.toHaveAttribute('aria-invalid', 'true');
});

test('keeps the office\'s holidays', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  const form = screen.getByRole('form', 'Add a holiday');

  await form.getByRole('textbox', 'Date').fill('2026-11-30');
  await form.getByRole('textbox', 'Holiday').fill('Bonifacio Day');
  await form.getByRole('button', 'Add holiday').tap();

  await expect(screen.getByRole('table', 'Holidays').getByRole('row', /^Nov 30, 2026 Bonifacio Day Regular holiday/)).toBeVisible();
  await app.open('/#activity');
  await screen.getByRole('group', 'Module').getByRole('button', 'Timekeeping').tap();
  const entries = screen.getByRole('region', 'Entries').getByRole('listitem');

  await expect(entries).toHaveCount(1);
  await expect(entries.first()).toContainText('DTR Nov 30, 2026 set as a regular holiday: Bonifacio Day.');
});

test('needs a holiday\'s date and name, and shows the holiday on today\'s board and in the daily time record', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  const form = screen.getByRole('form', 'Add a holiday');
  const date = form.getByRole('textbox', 'Date');
  const name = form.getByRole('textbox', 'Holiday');

  // The date starts at today; the name does not. The field a refusal is about is marked and has the focus.
  await form.getByRole('button', 'Add holiday').tap();
  await expect(form.getByRole('alert')).toHaveText('Enter the holiday\'s name.');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toBeFocused();
  await expect(date).not.toHaveAttribute('aria-invalid', 'true');

  await date.fill('');
  await name.fill('All Souls\' Day');
  await expect(name).not.toHaveAttribute('aria-invalid', 'true');
  await form.getByRole('button', 'Add holiday').tap();
  await expect(form.getByRole('alert')).toHaveText('Enter the holiday\'s date.');
  await expect(date).toHaveAttribute('aria-invalid', 'true');
  await expect(date).toBeFocused();

  await date.fill('2026-11-02');
  await expect(date).not.toHaveAttribute('aria-invalid', 'true');
  await form.getByRole('combobox', 'Kind').tap();
  await screen.getByRole('option', 'Special non-working day').tap();
  await form.getByRole('button', 'Add holiday').tap();
  await expect(screen.getByRole('table', 'Holidays').getByRole('row', /^Nov 2, 2026 All Souls' Day Special non-working day/)).toBeVisible();

  // No one is "not in yet" on a holiday.
  await expect(screen.getByRole('table', 'Today').getByRole('row', /^Juan Miguel P\. Reyes /).getByRole('cell', 'Holiday')).toBeVisible();

  const day = screen.getByRole('table', 'Daily time record').getByRole('row', /^Mon · Nov 2 /);

  await expect(day.getByRole('cell', 'Holiday')).toBeVisible();
  await expect(day.getByRole('cell', 'All Souls\' Day (special holiday)')).toBeVisible();
});

test('removes a holiday only after asking', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  const form = screen.getByRole('form', 'Add a holiday');

  await form.getByRole('textbox', 'Date').fill('2026-11-30');
  await form.getByRole('textbox', 'Holiday').fill('Bonifacio Day');
  await form.getByRole('button', 'Add holiday').tap();
  const holidays = screen.getByRole('table', 'Holidays');

  await expect(holidays.getByRole('row', /^Nov 30, 2026 Bonifacio Day /)).toBeVisible();

  // Cancel keeps it.
  await holidays.getByRole('button', 'Actions for 2026-11-30').tap();
  await screen.getByRole('menuitem', 'Remove…').tap();
  let confirm = screen.getByRole('alertdialog', 'Remove Bonifacio Day?');

  await expect(confirm).toContainText('Nov 30, 2026 becomes an ordinary day for timekeeping and payroll.');
  await confirm.getByRole('button', 'Cancel').tap();
  await expect(confirm).toBeHidden();
  await expect(holidays.getByRole('row', /^Nov 30, 2026 Bonifacio Day /)).toBeVisible();

  await holidays.getByRole('button', 'Actions for 2026-11-30').tap();
  await screen.getByRole('menuitem', 'Remove…').tap();
  confirm = screen.getByRole('alertdialog', 'Remove Bonifacio Day?');
  await confirm.getByRole('button', 'Remove holiday').tap();
  await expect(screen.getByRole('dialog', 'Nov 30, 2026 is no longer a holiday.')).toBeVisible();
  await expect(holidays.getByRole('row', /^Nov 30, 2026 /)).toBeHidden();
  await expect(screen.getByText('No holidays set. Add the ones the office observes.')).toBeVisible();

  await app.open('/#activity');
  await screen.getByRole('group', 'Module').getByRole('button', 'Timekeeping').tap();
  const entries = screen.getByRole('region', 'Entries').getByRole('listitem');

  await expect(entries).toHaveCount(2);
  await expect(entries).toContainText(['DTR Nov 30, 2026 is no longer a holiday.', 'DTR Nov 30, 2026 set as a regular holiday: Bonifacio Day.']);
});

test('marks a half day, undertime and approved overtime in the daily time record', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  await screen.getByRole('combobox', 'Cut-off').tap();
  await screen.getByRole('option', 'Oct 16–31, 2026').tap();
  const record = screen.getByRole('table', 'Daily time record');

  for (const [row, date, timeIn, timeOut, overtime] of [
    [/^Wed · Oct 21 /, 'Oct 21, 2026', '08:00', '19:00', '2'],
    [/^Thu · Oct 22 /, 'Oct 22, 2026', '12:30', '17:00', ''],
    [/^Mon · Oct 26 /, 'Oct 26, 2026', '07:50', '16:30', ''],
  ] as const) {
    await record.getByRole('row', row).tap();
    const form = screen.getByRole('form', `Correct ${date}`);

    await form.getByRole('textbox', 'Time in').fill(timeIn);
    await form.getByRole('textbox', 'Time out').fill(timeOut);
    await form.getByRole('textbox', 'Approved overtime (hours)').fill(overtime);
    await form.getByRole('textbox', 'Note').fill('From the logbook');
    await form.getByRole('button', 'Save day').tap();
    await expect(form).toBeHidden();
  }

  // Staying until 7:00 PM is not overtime by itself; the two approved hours are.
  await expect(record.getByRole('row', /^Wed · Oct 21 /).getByRole('cell', '2 hr')).toBeVisible();
  await expect(record.getByRole('row', /^Thu · Oct 22 /).getByRole('cell', 'Half day')).toBeVisible();
  await expect(record.getByRole('row', /^Mon · Oct 26 /).getByRole('cell', /1 hour undertime/)).toBeVisible();
  await expect(screen.getByText(/^3 of 11 working days worked so far · 8 absences · 1 half day · 5 hr late or undertime · 2 hr approved overtime\./)).toBeVisible();
});

test('times in and out with an ID card, and refuses one nobody has', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  const today = screen.getByRole('table', 'Today');

  await today.getByRole('button', 'Actions for Juan Miguel P. Reyes').tap();
  await screen.getByRole('menuitem', 'Register ID card…').tap();
  const card = screen.getByRole('form', 'ID card of Juan Miguel P. Reyes');

  await card.getByRole('button', 'Save card').tap();
  await expect(card.getByRole('alert')).toHaveText('Tap the card on the reader, or type its number.');
  await card.getByRole('textbox', 'Card number').fill('04A1B2C3');
  await card.getByRole('button', 'Save card').tap();
  await expect(screen.getByRole('dialog', 'ID card registered for Juan Miguel P. Reyes.')).toBeVisible();

  const reader = screen.getByRole('form', 'Tap an ID card');

  const tap = async (number: string) => {
    await reader.getByRole('textbox', 'ID card').fill(number);
    await reader.getByRole('button', 'Time in or out').tap();
  };

  await tap('99999999');
  await expect(reader.getByRole('status')).toHaveText('This card is not registered to an employee.');
  await tap('04a1b2c3');
  await expect(reader.getByRole('status')).toHaveText('Juan Miguel P. Reyes timed in at 10:00 AM, 2 hr late.');
  await expect(today.getByRole('row', /^Juan Miguel P\. Reyes /).getByRole('cell', '10:00 AM')).toBeVisible();
  // Emptied for the next card.
  await expect(reader.getByRole('textbox', 'ID card')).toHaveValue('');

  // The Activity Log never shows the card's number.
  await app.open('/#activity');
  await expect(screen.getByRole('region', 'Entries')).not.toContainText(/04a1b2c3/i);
});

test('opens an earlier date, narrows it, and exports it as a CSV file', async ({ app, screen, browser }) => {
  await app.open('/#timekeeping');
  await screen.getByRole('textbox', 'Attendance of').fill('2026-10-30');
  const board = screen.getByRole('table', 'Attendance');

  await board.getByRole('button', 'Correct Juan Miguel P. Reyes\'s day').tap();
  const form = screen.getByRole('form', 'Correct Oct 30, 2026');

  await form.getByRole('textbox', 'Time in').fill('08:30');
  await form.getByRole('textbox', 'Time out').fill('17:00');
  await form.getByRole('button', 'Save day').tap();
  await expect(form.getByRole('alert')).toHaveText('Say in the note why Oct 30, 2026 is added by hand.');
  await form.getByRole('textbox', 'Note').fill('Client visit');
  await form.getByRole('button', 'Save day').tap();
  await expect(form).toBeHidden();

  await screen.getByRole('group', 'Show').getByRole('button', /^Late/).tap();
  await expect(board.getByRole('row', /^Juan Miguel P\. Reyes /)).toBeVisible();
  await expect(board.getByRole('row', /^Angelica S\. Bautista /)).toBeHidden();

  const file = await browser.waitForDownload(async () => {
    await screen.getByRole('button', 'Export CSV').tap();
  });

  expect(file.suggestedFilename).toBe('Attendance 2026-10-30.csv');
  const text = await readFile(file.absolutePath, 'utf8');

  expect(text).toContain('"2026-10-30","08:30","17:00","Late"');
  expect(text).toContain('Client visit');
  expect(text).not.toContain('Angelica');

  await screen.getByRole('button', 'Back to today').tap();
  await expect(screen.getByRole('table', 'Today')).toBeVisible();
});

/** Holds a card to the reader, which types its number and presses Enter. */
async function holdCard(screen: Screen, number: string) {
  const field = screen.getByRole('form', 'Tap an ID card').getByRole('textbox', 'ID card');

  await field.pressSequentially(number);
  await field.press('Enter');
}

/** Opens someone's actions on the day's board and picks one. */
async function pick(screen: Screen, name: string, action: string) {
  await screen.getByRole('table', 'Today').getByRole('button', `Actions for ${name}`).tap();
  await screen.getByRole('menuitem', action).tap();
}

test('one ID card times its employee in, then out, then says they are done, and the day is still there on reopening', async ({ app, screen, browser }) => {
  await openWith(app, browser, 'timekeeping', {
    days: [dayOf(JUAN, '2026-11-02', '08:00', '')],
    cards: [{ emp: JUAN, card: '04A1B2C3' }, { emp: ANGELICA, card: '04D4E5F6' }],
  });
  const said = screen.getByRole('form', 'Tap an ID card').getByRole('status');

  // Juan came in at 8:00, so his card times him out.
  await holdCard(screen, '04A1B2C3');
  await expect(said).toHaveText('Juan Miguel P. Reyes timed out at 10:00 AM.');
  await holdCard(screen, '04A1B2C3');
  await expect(said).toHaveText('Juan Miguel P. Reyes already timed out at 10:00 AM.');

  // Angelica's times her in, and held twice by mistake it does not time her out in the same minute.
  await holdCard(screen, '04D4E5F6');
  await expect(said).toHaveText('Angelica S. Bautista timed in at 10:00 AM, 2 hr late.');
  await holdCard(screen, '04D4E5F6');
  await expect(said).toHaveText('Angelica S. Bautista timed in at 10:00 AM; time out after that.');

  await app.open('/?again#timekeeping');
  const today = screen.getByRole('table', 'Today');

  await expect(today.getByRole('row', /^Juan Miguel P\. Reyes .* 8:00 AM 10:00 AM /)).toBeVisible();
  await expect(today.getByRole('row', /^Angelica S\. Bautista .* 10:00 AM — /)).toBeVisible();
});

test('refuses a card that is someone else\'s, and a card replaced or taken off times nobody in', async ({ app, screen, browser }) => {
  await openWith(app, browser, 'timekeeping', { cards: [{ emp: JUAN, card: '04A1B2C3' }] });
  const said = screen.getByRole('form', 'Tap an ID card').getByRole('status');

  await pick(screen, 'Angelica S. Bautista', 'Register ID card…');
  const hers = screen.getByRole('form', 'ID card of Angelica S. Bautista');

  await hers.getByRole('textbox', 'Card number').fill('04 a1 b2 c3');
  await hers.getByRole('button', 'Save card').tap();
  await expect(hers.getByRole('alert')).toHaveText('This card is already Juan Miguel P. Reyes\'s.');
  await hers.getByRole('button', 'Cancel').tap();

  // Juan lost his: the new one works and the lost one does not.
  await pick(screen, 'Juan Miguel P. Reyes', 'Replace ID card…');
  const his = screen.getByRole('form', 'ID card of Juan Miguel P. Reyes');

  await his.getByRole('textbox', 'Card number').fill('04778899');
  await his.getByRole('button', 'Save card').tap();
  await expect(his).toBeHidden();
  await holdCard(screen, '04A1B2C3');
  await expect(said).toHaveText('This card is not registered to an employee.');

  await pick(screen, 'Juan Miguel P. Reyes', 'Take off ID card…');
  await screen.getByRole('alertdialog', 'Take off Juan Miguel P. Reyes\'s ID card?').getByRole('button', 'Take off card').tap();
  await expect(screen.getByRole('dialog', 'ID card taken off Juan Miguel P. Reyes.')).toBeVisible();
  await holdCard(screen, '04778899');
  await expect(said).toHaveText('This card is not registered to an employee.');
  await expect(screen.getByText(/^0 of 4 employees timed in today\./)).toBeVisible();
});

test('needs a reason of its own when nothing on the list fits, and shows it on the day', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  await screen.getByRole('table', 'Today').getByRole('button', 'Time in Angelica S. Bautista').tap();
  const form = screen.getByRole('form', 'Time in Angelica S. Bautista');

  await form.getByRole('combobox', 'Reason').tap();
  await screen.getByRole('option', 'Other').tap();
  await form.getByRole('button', 'Time in').tap();
  await expect(form.getByRole('alert')).toHaveText('Say why they are timed without their ID card.');
  await expect(form.getByRole('textbox', 'What happened')).toBeFocused();
  await form.getByRole('textbox', 'What happened').fill('Card reader was unplugged');
  await form.getByRole('button', 'Time in').tap();

  await expect(screen.getByRole('table', 'Today').getByRole('row', /^Angelica S\. Bautista /)).toContainText('Assisted: Card reader was unplugged');
});

test('gives the 15-minute grace once a week, to an arrival it covers, and again the next week', async ({ app, screen, browser }) => {
  await openWith(app, browser, 'timekeeping', {
    days: [
      dayOf(JUAN, '2026-10-19', '08:16', '17:00'),
      dayOf(JUAN, '2026-10-20', '08:15', '17:00'),
      dayOf(JUAN, '2026-10-21', '08:01', '17:00'),
      dayOf(JUAN, '2026-10-23', '08:10', '17:00'),
      dayOf(JUAN, '2026-10-26', '08:15', '17:00'),
      dayOf(JUAN, '2026-10-27', '08:15', '17:00'),
    ],
  });
  await screen.getByRole('combobox', 'Cut-off').tap();
  await screen.getByRole('option', 'Oct 16–31, 2026').tap();
  const record = screen.getByRole('table', 'Daily time record');

  // 16 minutes is past the grace and does not use it up; Tuesday's 15 does, so the rest of that week is late.
  await expect(record.getByRole('row', /^Mon · Oct 19 /)).toContainText('Late 16 min');
  await expect(record.getByRole('row', /^Tue · Oct 20 /)).toContainText('On time (grace)');
  await expect(record.getByRole('row', /^Wed · Oct 21 /)).toContainText('Late 1 min');
  await expect(record.getByRole('row', /^Fri · Oct 23 /)).toContainText('Late 10 min');

  // A new week, a new grace.
  await expect(record.getByRole('row', /^Mon · Oct 26 /)).toContainText('On time (grace)');
  await expect(record.getByRole('row', /^Tue · Oct 27 /)).toContainText('Late 15 min');
  await expect(screen.getByText(/^6 of 11 working days worked so far · 5 absences · 0 half days · 4 hr late or undertime · /)).toBeVisible();
});

test('narrows the board to who is in, out, assisted or not in, and finds someone by name or position', async ({ app, screen, browser }) => {
  await openWith(app, browser, 'timekeeping', {
    days: [
      dayOf(JUAN, '2026-11-02', '08:00', ''),
      dayOf(ANGELICA, '2026-11-02', '08:00', '09:30'),
      dayOf(RAFAEL, '2026-11-02', '08:40', '', { via: 'Assisted', why: 'Forgot ID card' }),
    ],
  });
  const chips = screen.getByRole('group', 'Show');
  const names = screen.getByRole('table', 'Today').getByRole('button', /^Actions for /);

  for (const [chip, people] of [
    [/^In the office/, ['Juan Miguel P. Reyes', 'Rafael D. Mendoza']],
    [/^Timed out/, ['Angelica S. Bautista']],
    [/^Late/, ['Rafael D. Mendoza']],
    [/^Assisted/, ['Rafael D. Mendoza']],
    [/^Not in/, ['Kristine Joy L. Villanueva']],
  ] as const) {
    await chips.getByRole('button', chip).tap();
    await expect(names).toHaveCount(people.length);

    for (const name of people) await expect(screen.getByRole('button', `Actions for ${name}`)).toBeVisible();
  }

  await chips.getByRole('button', /^Everyone/).tap();
  const find = screen.getByRole('textbox', 'Find an employee');

  await find.fill('property');
  await expect(names).toHaveCount(1);
  await expect(screen.getByRole('button', 'Actions for Rafael D. Mendoza')).toBeVisible();
  await find.fill('nobody by this name');
  await expect(screen.getByText('Nobody matches.')).toBeVisible();
  await expect(screen.getByRole('button', 'Export CSV')).toBeDisabled();
});

test('clears one person\'s day only after asking, then several at once', async ({ app, screen, browser }) => {
  await openWith(app, browser, 'timekeeping', {
    days: [JUAN, ANGELICA, RAFAEL].map((emp) => dayOf(emp, '2026-11-02', '08:00', '')),
  });
  const today = screen.getByRole('table', 'Today');

  await pick(screen, 'Juan Miguel P. Reyes', 'Clear the day…');
  const ask = screen.getByRole('alertdialog', 'Clear Juan Miguel P. Reyes\'s day?');

  await ask.getByRole('button', 'Cancel').tap();
  await expect(today.getByRole('button', 'Time out Juan Miguel P. Reyes')).toBeVisible();
  await pick(screen, 'Juan Miguel P. Reyes', 'Clear the day…');
  await ask.getByRole('button', 'Clear the day').tap();
  await expect(today.getByRole('button', 'Time in Juan Miguel P. Reyes')).toBeVisible();
  await expect(screen.getByText(/^2 of 4 employees timed in today\./)).toBeVisible();

  // Everyone ticked: only the two with something recorded are cleared.
  await screen.getByRole('button', 'Select in Today').tap();
  await today.getByRole('checkbox', 'Select every row in Today').tap();
  await screen.getByRole('toolbar', 'Today: selected').getByRole('button', 'Clear the day (2)…').tap();
  await screen.getByRole('alertdialog', 'Clear the day of 2 employees?').getByRole('button', 'Clear the day').tap();
  await expect(screen.getByRole('dialog', 'Nov 2, 2026 cleared for 2 employees.')).toBeVisible();
  await expect(screen.getByText(/^0 of 4 employees timed in today\./)).toBeVisible();
});

test('records nothing on a day that has not come', async ({ app, screen }) => {
  await app.open('/#timekeeping');
  await screen.getByRole('textbox', 'Attendance of').fill('2026-11-03');
  const board = screen.getByRole('table', 'Attendance');

  await expect(board.getByRole('row', /^Juan Miguel P\. Reyes /)).toContainText('Upcoming');
  await expect(board.getByRole('button', 'Correct Juan Miguel P. Reyes\'s day')).toHaveCount(0);
  await board.getByRole('button', 'Actions for Juan Miguel P. Reyes').tap();
  await expect(screen.getByRole('menuitem', 'Add the day by hand…')).toBeDisabled();
});
