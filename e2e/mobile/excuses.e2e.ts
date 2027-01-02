import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { layoutProblems } from '../support/mobile';
import { keepBeside } from '../support/sample-records';
import { SIZES } from '../support/touch';

// The absence calendar with people on it, by touch (packages/modules/excuses): a month's grid where there is room, as on a
// tablet on its side, and only the days someone is absent where there is none. layout.e2e.ts walks every screen, but with no letters.

const letter = (no: string, people: string[], from: string, to: string, status: string) => ({
  no, date: '2026-11-02', people: people.map((name) => ({ name, position: '' })), kind: 'intern', department: 'IT', span: from === to ? 'full' : 'multi', from, to,
  category: 'Academic', reason: 'as we are required to attend our thesis defense at the university', signing: 'hand', status,
});

const LETTERS = [
  letter('EL-2026-0001', ['Bianca Torres', 'Carlo Mendoza'], '2026-11-05', '2026-11-10', 'Approved'),
  letter('EL-2026-0002', ['Maria Concepcion Villanueva-Santos'], '2026-11-05', '2026-11-05', 'For Review'),
  letter('EL-2026-0003', ['Paolo Santos'], '2026-11-21', '2026-11-21', 'For Review'),
];

test('the calendar with people on it fits, takes a finger at every size, and opens a letter by touch', { timeout: 120_000 }, async ({ app, screen, browser }) => {
  await app.open('/');
  await keepBeside(browser, { excuses: { letters: LETTERS, last: 'EL-2026-0003' } });
  await app.open('/?with-letters#excuses');
  await screen.getByRole('tab', 'Calendar').tap();
  const calendar = screen.getByRole('region', 'Absence calendar');
  const day = (name: string) => calendar.getByRole('listitem', name, { exact: true });

  await expect(day('November 5, 2026').getByRole('button')).toHaveCount(2);
  await expect(day('November 21, 2026').getByRole('button', 'Paolo Santos For Review')).toBeVisible();

  // Nobody is absent on Nov 4: a month's grid has the day, a list leaves it out.
  await browser.setViewport({ width: 1280, height: 800 });
  await expect(day('November 4, 2026')).toBeVisible();
  await browser.setViewport({ width: 390, height: 844 });
  await expect(day('November 4, 2026')).toBeHidden();

  await day('November 6, 2026').getByRole('button', 'Bianca Torres, Carlo Mendoza Approved').tap();
  await expect(screen.getByRole('form', 'Viewing EL-2026-0001')).toBeVisible();
  await expect(screen.getByRole('article', 'Excuse letter EL-2026-0001')).toBeVisible();
  const problems: string[] = [];

  for (const [width, height] of SIZES) {
    await browser.setViewport({ width, height });
    problems.push(...(await layoutProblems(browser)).map((p) => `${width}×${height} ${p}`));
  }

  expect(problems).toEqual([]);
});

test('a letter already sent, with its picture, and the settings for both kinds fit at every size', { timeout: 120_000 }, async ({ app, screen, browser }) => {
  await app.open('/#excuses');
  await screen.getByRole('button', 'Save a sent letter').tap();
  const form = screen.getByRole('form', 'Letter already sent');
  const problems: string[] = [];

  await form.getByRole('button', 'Pick the letter…').setInputFiles('shared/logo.png');
  await expect(screen.getByRole('img', 'Original of EL-2026-0001')).toBeVisible();

  for (const [width, height] of SIZES) {
    await browser.setViewport({ width, height });
    problems.push(...(await layoutProblems(browser)).map((p) => `${width}×${height} ${p}`));
  }

  await screen.getByRole('button', 'Letter settings…').tap();
  await screen.getByRole('dialog', 'Letter settings').getByRole('button', 'Add an addressee').tap();

  for (const [width, height] of SIZES) {
    await browser.setViewport({ width, height });
    problems.push(...(await layoutProblems(browser)).map((p) => `settings ${width}×${height} ${p}`));
  }

  expect(problems).toEqual([]);
});

test('a letter in its writer\'s own words is written by touch, and its box fits at every size (docs/adr/0109)', { timeout: 120_000 }, async ({ app, screen, browser }) => {
  await app.open('/#excuses');
  await screen.getByRole('button', 'New letter').tap();
  const form = screen.getByRole('form', 'New letter');
  const words = form.getByRole('textbox', 'Letter');
  const problems: string[] = [];

  await form.getByRole('textbox', 'Reason').fill('Dentist');
  await form.getByRole('button', 'Write it myself').tap();
  // Words that do not say the days, so what is said of them has to fit too.
  await words.fill('I am seeing my dentist.');
  await expect(form.getByRole('note')).toContainText('The letter does not say');
  await expect(screen.getByRole('article', 'Excuse letter EL-2026-0001')).toContainText('I am seeing my dentist.');

  for (const [width, height] of SIZES) {
    await browser.setViewport({ width, height });
    problems.push(...(await layoutProblems(browser)).map((p) => `${width}×${height} ${p}`));
  }

  expect(problems).toEqual([]);
  await form.getByRole('button', 'Use the company’s words').tap();
  await screen.getByRole('alertdialog', 'Go back to the company’s words?').getByRole('button', 'Use the company’s words').tap();
  await expect(words).toHaveCount(0);
});
