import { test } from '@e2e-dev/web';
import { expect, type Locator, type Screen } from 'e2e';
import { pick } from '../support/letters';

// Property Leads (packages/modules/tarps, docs/adr/0096). This suite runs the build that keeps its records on the computer, where
// nobody signs in, so List-It is not asked: e2e/cloud/tarps.e2e.ts does that. Today is Monday, Nov 2, 2026.

/** A lead's card, in the column it stands in. */
const card = (screen: Screen, column: string, name: RegExp) => screen.getByRole('region', column).getByRole('article', name);

async function logCall(screen: Screen, sheet: Locator, outcome: string) {
  await pick(screen, sheet, 'How it went', outcome);
  await sheet.getByRole('button', 'Save call').tap();
}

test('a caller adds a tarp, logs its calls, and marks the listing it became', async ({ app, screen }) => {
  await app.open('/#tarps');
  await expect(screen.getByRole('heading', { name: 'Property Leads', level: 1 })).toBeVisible();
  await expect(screen.getByText('No leads yet. Import the photos from an ocular, or add one by hand.')).toBeVisible();
  await screen.getByRole('button', 'Add a lead').first().tap();
  const form = screen.getByRole('form', 'New lead');

  await form.getByRole('button', 'Save lead').tap();
  await expect(form.getByRole('alert')).toHaveText('Enter the number on the tarp or its place, or add its photo.');
  await form.getByRole('textbox', 'Phone numbers').fill('0917 555 0142\n(02) 8555 0199');
  await form.getByRole('textbox', 'Place').fill('Shaw Boulevard');
  await pick(screen, form, 'Offer', 'For lease');
  await form.getByRole('button', 'Save lead').tap();

  // Saved, it opens ready to be called.
  const sheet = screen.getByRole('dialog', 'PL-2026-0001 · Shaw Boulevard');

  await expect(sheet.getByRole('link', 'Call 0917 555 0142')).toBeVisible();
  await expect(sheet.getByText('List-It is checked where you sign in to Keystone.')).toBeVisible();
  await expect(sheet.getByText('Texts are drafted where you sign in to Keystone.')).toBeVisible();
  await expect(sheet.getByRole('button', 'Draft a text')).toHaveCount(0);
  await sheet.getByRole('button', 'Save call').tap();
  await expect(sheet.getByRole('alert')).toHaveText('Pick how the call went.');

  await logCall(screen, sheet, 'Wrong number');
  await expect(sheet.getByText('0917 555 0142 (wrong number)')).toBeVisible();
  await logCall(screen, sheet, 'No answer');
  await expect(sheet.getByRole('list', 'Calls').getByRole('listitem')).toHaveCount(2);
  await expect(sheet.getByRole('list', 'Calls')).toContainText('No answer · again Nov 3, 2026');
  await logCall(screen, sheet, 'Answered, will list with us');
  await expect(sheet.getByText('In talks')).toBeVisible();

  await sheet.getByRole('button', 'Mark as listed…').tap();
  const listing = sheet.getByRole('form', 'Mark as listed');

  await listing.getByRole('textbox', 'Link to it').fill('the folder');
  await listing.getByRole('button', 'Mark as listed').tap();
  await expect(listing.getByRole('alert')).toHaveText('Paste the listing’s whole link, starting with https://.');
  await listing.getByRole('textbox', 'Link to it').fill('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp');
  await listing.getByRole('button', 'Mark as listed').tap();
  await expect(sheet.getByRole('link', 'Open the listing')).toBeVisible();
  await sheet.getByRole('button', 'Close').tap();

  await expect(screen.getByText('0 leads to call. 1 of 1 became a listing.')).toBeVisible();
  await expect(card(screen, 'Listed', /^PL-2026-0001/)).toBeVisible();

  // The log says who did what to which tarp, never the owner's number.
  await app.open('/#activity');
  await screen.getByRole('group', 'Module').getByRole('button', 'Property Leads').tap();
  await expect(screen.getByText('PL-2026-0001 called: wrong number.')).toBeVisible();
  await expect(screen.getByRole('main')).not.toContainText('555');
});

test('photos and the sheet about them are imported once, and a photo with no sheet waits for its number', async ({ app, screen }) => {
  await app.open('/#tarps');
  const importing = screen.getByRole('button', 'Import photos…');

  await importing.setInputFiles(['e2e/support/fixtures/tarps.csv', 'shared/logo.png']);
  await expect(screen.getByRole('dialog', '2 leads added.')).toBeVisible();
  await card(screen, 'To call', /^PL-2026-0001/).getByText('Shaw Boulevard, Mandaluyong').tap();
  const sheet = screen.getByRole('dialog', 'PL-2026-0001 · Shaw Boulevard, Mandaluyong');

  await expect(sheet.getByRole('img', 'Photo 1 of PL-2026-0001')).toBeVisible();
  await expect(sheet).toContainText('Warehouse, 500 sqm');
  await sheet.getByRole('button', 'Close').tap();

  // One whose number has a digit nobody could read cannot be called yet.
  await expect(card(screen, 'No number', /^PL-2026-0002/)).toBeVisible();

  await importing.setInputFiles(['e2e/support/fixtures/tarps.csv', 'shared/logo.png']);
  await expect(screen.getByRole('dialog', 'Those are all here already.')).toBeVisible();

  await importing.setInputFiles(['packages/ui/src/assets/keystone-mark.png', 'e2e/support/fixtures/damaged-photo.jpg']);
  await expect(screen.getByRole('dialog', /^1 photo could not be kept, so import it again\. damaged-photo\.jpg/)).toBeVisible();
  await screen.getByRole('button', 'Actions for PL-2026-0003, Place not noted').tap();
  await screen.getByRole('menuitem', 'Edit').tap();
  const form = screen.getByRole('form', 'Editing PL-2026-0003');

  await form.getByRole('textbox', 'Phone numbers').fill('0917 555 0142');
  await form.getByRole('button', 'Save lead').tap();

  // The same owner's other tarp is a tap away.
  await screen.getByRole('dialog', 'PL-2026-0003 · Place not noted').getByRole('button', 'PL-2026-0001 · To call').tap();
  await expect(screen.getByRole('dialog', 'PL-2026-0001 · Shaw Boulevard, Mandaluyong')).toBeVisible();
});

test('a tarp is found by its number, comes back when its call is due, and is deleted with a tick', async ({ app, screen }) => {
  await app.open('/#tarps');
  await screen.getByRole('button', 'Import photos…').setInputFiles('e2e/support/fixtures/tarps.csv');
  await expect(screen.getByRole('dialog', '2 leads added.')).toBeVisible();
  await screen.getByRole('textbox', 'Find a lead').fill('0285550199');
  await card(screen, 'To call', /^PL-2026-0001/).getByText('Shaw Boulevard, Mandaluyong').tap();
  const sheet = screen.getByRole('dialog', 'PL-2026-0001 · Shaw Boulevard, Mandaluyong');

  await expect(sheet.getByText('logo.png is not in Keystone yet. Import it to see it here.')).toBeVisible();
  await pick(screen, sheet, 'How it went', 'Asked to call back');
  await sheet.getByLabel('Call again on').fill('2026-11-02');
  await sheet.getByRole('button', 'Save call').tap();
  await sheet.getByRole('button', 'Close').tap();
  await expect(screen.getByText('0 leads to call, and 1 due a call back. 0 of 2 became listings.')).toBeVisible();

  await app.open('/#home');
  await expect(screen.getByRole('main').getByRole('button', /^Property Leads To call 1$/)).toBeVisible();

  await app.open('/#tarps');
  await expect(card(screen, 'Call back', /^PL-2026-0001/)).toContainText('Call back, Nov 2, 2026');
  await screen.getByRole('button', 'Actions for PL-2026-0001, Shaw Boulevard, Mandaluyong').tap();
  await screen.getByRole('menuitem', 'Delete…').tap();
  const asked = screen.getByRole('alertdialog', 'Delete PL-2026-0001?');

  await expect(asked.getByRole('button', 'Delete')).toBeDisabled();
  await asked.getByRole('checkbox').tap();
  await asked.getByRole('button', 'Delete').tap();
  await expect(screen.getByRole('dialog', 'PL-2026-0001 deleted.')).toBeVisible();
  await expect(screen.getByRole('region', 'Call back').getByText('Owners to call again.')).toBeVisible();
});

test('a call and a listing marked by mistake are taken back, and an owner who refuses closes the lead', async ({ app, screen }) => {
  // From Overview's New, as a caller back from an ocular starts one.
  await app.open('/#overview');
  await screen.getByRole('button', 'New').tap();
  await screen.getByRole('menuitem', 'Lead').tap();
  const form = screen.getByRole('form', 'New lead');

  await form.getByRole('textbox', 'Phone numbers').fill('0917 555 0142');
  await form.getByRole('textbox', 'Place').fill('Ortigas Avenue');
  await form.getByRole('button', 'Save lead').tap();
  const sheet = screen.getByRole('dialog', 'PL-2026-0001 · Ortigas Avenue');

  await logCall(screen, sheet, 'Does not want to list with us');
  await expect(sheet.getByText('Closed')).toBeVisible();
  await sheet.getByRole('button', 'Take back last call').tap();
  await expect(sheet.getByText('To call')).toBeVisible();
  await expect(sheet.getByRole('list', 'Calls')).toHaveCount(0);

  await sheet.getByRole('button', 'Mark as listed…').tap();
  const listing = sheet.getByRole('form', 'Mark as listed');

  await pick(screen, listing, 'Listing', 'We had it already');
  await listing.getByRole('button', 'Mark as listed').tap();
  await expect(sheet.getByText('Already listed')).toBeVisible();
  // Nothing is left to call about, until it turns out not to be that listing.
  await expect(sheet.getByRole('form', 'Log a call')).toHaveCount(0);
  await sheet.getByRole('button', 'Not listed').tap();
  await expect(sheet.getByText('To call')).toBeVisible();

  await logCall(screen, sheet, 'Already leased or sold');
  await sheet.getByRole('button', 'Close').tap();
  await expect(card(screen, 'Closed', /^PL-2026-0001/)).toBeVisible();
});

test('photos are added to a lead and taken off it by hand, and cancelling keeps nothing', async ({ app, screen }) => {
  await app.open('/#tarps');
  await screen.getByRole('button', 'Add a lead').first().tap();
  const adding = screen.getByRole('form', 'New lead');

  await adding.getByRole('textbox', 'Place').fill('Pasig');
  await adding.getByRole('button', 'Cancel').tap();
  await expect(screen.getByText('No leads yet. Import the photos from an ocular, or add one by hand.')).toBeVisible();

  await screen.getByRole('button', 'Add a lead').first().tap();
  await adding.getByRole('button', 'Add photos…').setInputFiles(['shared/logo.png', 'packages/ui/src/assets/keystone-mark.png']);
  await expect(adding.getByRole('list', 'Photos').getByRole('listitem')).toHaveCount(2);
  // A photo is enough to start one: its number is read from it later.
  await adding.getByRole('button', 'Save lead').tap();
  const sheet = screen.getByRole('dialog', 'PL-2026-0001 · Place not noted');

  await expect(sheet.getByRole('img', 'Photo 2 of PL-2026-0001')).toBeVisible();
  await expect(sheet.getByText('No number')).toBeVisible();

  await sheet.getByRole('button', 'Edit lead').tap();
  const editing = screen.getByRole('form', 'Editing PL-2026-0001');

  await editing.getByRole('button', 'Remove logo.png').tap();
  await editing.getByRole('textbox', 'Phone numbers').fill('call now');
  await editing.getByRole('button', 'Save lead').tap();
  await expect(editing.getByRole('alert')).toHaveText('Enter the number on the tarp in digits, like 0917 123 4567.');
  await editing.getByRole('textbox', 'Phone numbers').fill('0917 555 0142');
  await editing.getByRole('button', 'Save lead').tap();
  await expect(sheet.getByRole('img', 'Photo 1 of PL-2026-0001')).toBeVisible();
  await expect(sheet.getByRole('img', 'Photo 2 of PL-2026-0001')).toHaveCount(0);
  await expect(sheet.getByText('To call')).toBeVisible();
});

test('numbers as tarps print them can be called: an extension, a run of lines, one abroad', async ({ app, screen }) => {
  await app.open('/#tarps');
  await screen.getByRole('button', 'Import photos…').setInputFiles('e2e/support/fixtures/tarp-numbers.csv');
  await expect(screen.getByRole('dialog', '3 leads added.')).toBeVisible();

  await card(screen, 'To call', /^PL-2026-0001/).getByText('Caloocan').tap();
  const caloocan = screen.getByRole('dialog', 'PL-2026-0001 · Caloocan');

  await expect(caloocan.getByRole('link', 'Call 8555-0148 loc. 203')).toHaveAttribute('href', 'tel:85550148');
  await expect(caloocan.getByRole('link', 'Call 8555-0136 to 37')).toHaveAttribute('href', 'tel:85550136');
  await caloocan.getByRole('button', 'Close').tap();

  await card(screen, 'To call', /^PL-2026-0002/).getByText('Silang').tap();
  const silang = screen.getByRole('dialog', 'PL-2026-0002 · Silang');

  await expect(silang.getByRole('link', 'Call +96595550142')).toHaveAttribute('href', 'tel:+96595550142');
  // What the sheet was unsure of is said where the caller reads the number.
  await expect(silang).toContainText('Hard to read: Last digit is blurry');
  await expect(silang).toContainText('For lease or sale');
  await silang.getByRole('button', 'Close').tap();

  await expect(card(screen, 'No number', /^PL-2026-0003/)).toContainText('leasing@example.com');
});

test('a lead is dragged across the board, saying how the call went, and back when that was a mistake', async ({ app, screen }) => {
  await app.open('/#tarps');
  await screen.getByRole('button', 'Import photos…').setInputFiles(['e2e/support/fixtures/tarps.csv', 'shared/logo.png']);
  await expect(screen.getByRole('dialog', '2 leads added.')).toBeVisible();
  await expect(card(screen, 'To call', /^PL-2026-0001/).getByRole('img', 'Photo of PL-2026-0001')).toBeVisible();
  const sheet = screen.getByRole('dialog', 'PL-2026-0001 · Shaw Boulevard, Mandaluyong');

  // Given up, it stays where it was.
  await card(screen, 'To call', /^PL-2026-0001/).dragTo(screen.getByRole('region', 'Call back'));
  await expect(sheet.getByText('Move to Call back')).toBeVisible();
  await sheet.getByRole('button', 'Cancel').tap();
  await expect(card(screen, 'To call', /^PL-2026-0001/)).toBeVisible();

  await card(screen, 'To call', /^PL-2026-0001/).dragTo(screen.getByRole('region', 'Call back'));
  await sheet.getByRole('button', 'Save call').tap();
  await expect(card(screen, 'Call back', /^PL-2026-0001/)).toContainText('No answer, Nov 2, 2026 · again Nov 3, 2026');

  // Dragged back: the call was a mistake.
  await card(screen, 'Call back', /^PL-2026-0001/).dragTo(screen.getByRole('region', 'To call'));
  await expect(card(screen, 'To call', /^PL-2026-0001/)).not.toContainText('No answer');

  await card(screen, 'To call', /^PL-2026-0001/).dragTo(screen.getByRole('region', 'In talks'));
  await sheet.getByRole('button', 'Save call').tap();
  await card(screen, 'In talks', /^PL-2026-0001/).dragTo(screen.getByRole('region', 'Listed'));
  await sheet.getByRole('button', 'Mark as listed').tap();
  await expect(card(screen, 'Listed', /^PL-2026-0001/)).toBeVisible();

  // Where it cannot go, the board says why.
  await card(screen, 'Listed', /^PL-2026-0001/).dragTo(screen.getByRole('region', 'Closed'));
  await expect(screen.getByRole('dialog', 'PL-2026-0001 is marked as listed. If it is not, move it back to In talks first.')).toBeVisible();
  await expect(card(screen, 'Listed', /^PL-2026-0001/)).toBeVisible();

  // One with no number to call is asked for it first.
  await card(screen, 'No number', /^PL-2026-0002/).dragTo(screen.getByRole('region', 'In talks'));
  await expect(screen.getByRole('form', 'Editing PL-2026-0002')).toBeVisible();
});
