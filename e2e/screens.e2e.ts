import { readFileSync } from 'node:fs';
import { test, type Browser, type WebApp } from '@e2e-dev/web';
import { expect } from 'e2e';
import { openAccountMenu, SETTINGS } from './support/rail';

// The shell (packages/kit): the rail, keyboard shortcuts, the saved state, and a screen per installed part. Each
// screen's own behaviour is tested in e2e/modules/ and e2e/connectors/.

// Every screen on the rail opens in a real browser, shows its title and does not hit the error panel.
const SCREENS = ['Overview', 'Check Vouchers', 'Requests for Funds', 'Budget Proposals', 'Billing Statements', 'Statements of Account', 'Acknowledgement Receipts', 'Directory', 'Activity Log', 'Excuse Letters', 'Timekeeping', 'Payroll', 'Property Leads'];

// The screens after Home in the rail's order (docs/adr/0075): Overview and the Activity Log at the top, then Finance,
// then People. Ctrl and its place opens each of the first nine; the ones after them open from the rail.
const KEYED = ['Overview', 'Activity Log', 'Check Vouchers', 'Requests for Funds', 'Budget Proposals', 'Billing Statements', 'Statements of Account', 'Acknowledgement Receipts', 'Directory'];

test('opens on Home with the rail', async ({ app, screen }) => {
  await app.open('/');

  await expect(screen.getByRole('navigation', 'Keystone')).toBeVisible();
  await expect(screen.getByRole('heading', { level: 1 })).toBeVisible();
});

test('says it is opening until its own code has come, still for whoever asked for less motion', async ({ app, screen, browser }) => {
  await browser.addInitScript(() => localStorage.setItem('keystone.look', JSON.stringify({ motion: 'less' })));
  // The page as it is before Keystone's code has come.
  await browser.route('**/src/main.tsx*', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await app.open('/');

  await expect(screen.getByRole('status')).toHaveText('Opening Keystone…');
  expect(await browser.evaluate(() => document.documentElement.dataset.motion ?? '')).toBe('less');

  await browser.unroute('**/src/main.tsx*');
  await browser.reload();
  await expect(screen.getByRole('navigation', 'Keystone')).toBeVisible();
  await expect(screen.getByText('Opening Keystone…')).toHaveCount(0);
});

test('every screen on the rail opens', async ({ app, screen }) => {
  await app.open('/');
  const rail = screen.getByRole('navigation', 'Keystone');

  for (const title of SCREENS) {
    await rail.getByRole('button', title).tap();

    await expect(screen.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    await expect(screen.getByText('This screen hit a problem')).toBeHidden();
  }
});

// Reads the rail rather than a list, so a screen added later is opened here without editing this test.
test('whatever the rail lists opens without hitting the error panel', async ({ app, screen }) => {
  await app.open('/');
  const entries = screen.getByRole('navigation', 'Keystone').getByRole('list').getByRole('button');
  const count = await entries.count();

  expect(count).toBeGreaterThan(SCREENS.length);

  for (let index = 0; index < count; index += 1) {
    await entries.nth(index).tap();

    await expect(screen.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
    await expect(screen.getByText('This screen hit a problem')).toBeHidden();
  }
});

test('the rail marks the screen that is open, and its brand goes home', async ({ app, screen }) => {
  await app.open('/#payroll');
  const rail = screen.getByRole('navigation', 'Keystone');

  await expect(rail.getByRole('button', /Payroll$/)).toHaveAttribute('aria-current', 'page');
  await expect(rail.getByRole('button', /Home$/)).not.toHaveAttribute('aria-current');

  await rail.getByRole('button', 'ALPHA PREMIER KEYSTONE').tap();
  await expect(screen.getByRole('heading', { name: 'Good morning', level: 1 })).toBeVisible();
  await expect(rail.getByRole('button', /Home$/)).toHaveAttribute('aria-current', 'page');
  await expect(rail.getByRole('button', /Payroll$/)).not.toHaveAttribute('aria-current');
});

// The keys read Ctrl on Windows and Linux, where the suite runs; a Mac shows ⌘ instead.
test('the foot of the rail says who uses Keystone, and its menu where the data is kept and which keys do what', async ({ app, screen }) => {
  await app.open('/');
  const rail = screen.getByRole('navigation', 'Keystone');

  await expect(rail.getByRole('button', 'Administrator')).toHaveAttribute('aria-expanded', 'false');
  await expect(rail.getByText('In this browser')).toBeVisible();
  await expect(rail.getByText('Hold to show screen keys')).toBeVisible();
  await expect(rail.getByText('Browser preview · saved in this browser')).toBeHidden();

  await openAccountMenu(screen);
  await expect(rail.getByText('Browser preview · saved in this browser')).toBeVisible();
  await rail.getByRole('button', 'Shortcuts').tap();
  const keys = screen.getByRole('dialog', 'Keyboard shortcuts');

  await expect(keys.getByRole('rowheader')).toHaveText(['Ctrl K', 'Ctrl 0–9', 'Hold Ctrl', 'Ctrl B', 'Ctrl /']);
});

// The screen lives in the address (#payroll), so a link or a bookmark opens it (packages/kit/src/context.tsx).
test('opens the screen the address names, falls back to Home for one it does not know, and follows the address while open', async ({ app, screen, browser }) => {
  await app.open('/#nope');
  await expect(screen.getByRole('heading', { name: 'Good morning', level: 1 })).toBeVisible();

  await browser.evaluate('location.hash = "#payroll"');
  await expect(screen.getByRole('heading', { name: 'Payroll', level: 1 })).toBeVisible();
  await expect(screen.getByRole('navigation', 'Keystone').getByRole('button', /Payroll$/)).toHaveAttribute('aria-current', 'page');

  await browser.evaluate('location.hash = "#directory"');
  await expect(screen.getByRole('heading', { name: 'Directory', level: 1 })).toBeVisible();
});

// A refusal stays 6 seconds; Dismiss, which shows once the pointer is over the message, takes it away at once.
test('a message can be dismissed before it goes', async ({ app, screen }) => {
  await app.open('/#payroll');
  await screen.getByRole('button', 'Close cut-off').tap();
  const message = screen.getByRole('dialog', 'Set up pay for at least one employee first.');

  await message.hover();
  await message.getByRole('button', 'Dismiss').tap();
  await expect(message).toBeHidden({ timeout: 2_000 });
});

// e2e/support/fixtures/shell-damaged-records.json is the sample data edited by hand: a released voucher has lost its
// particulars, and an old log entry's text is a number. Restoring such a file is refused (data.e2e.ts), but a damaged
// saved state still opens, so it goes where the browser preview keeps the saved state, as a damaged state.json would.
async function keepDamagedRecords(app: WebApp, browser: Browser) {
  const damaged = readFileSync(new URL('support/fixtures/shell-damaged-records.json', import.meta.url), 'utf8');

  await app.open('/');
  await browser.evaluate((json: string) => localStorage.setItem('keystone-state', json), damaged);
  await browser.reload();
}

test('a screen that cannot show its records hits its own error panel, and the rail and every other screen keep working', async ({ app, screen, browser }) => {
  await keepDamagedRecords(app, browser);
  const rail = screen.getByRole('navigation', 'Keystone');

  await rail.getByRole('button', /Check Vouchers$/).tap();
  const panel = screen.getByRole('alert').filter({ hasText: 'This screen hit a problem' });

  // It names the screen (in capitals) and says what went wrong.
  await expect(panel.getByRole('heading', { name: 'This screen hit a problem', level: 1 })).toBeVisible();
  await expect(panel).toContainText('Check Vouchers', { ignoreCase: true });
  await expect(panel).toContainText('The rest of Keystone is unaffected and your data is safe.');

  // Every other screen opens as before, from the rail and from Home.
  await rail.getByRole('button', /Directory$/).tap();
  await expect(screen.getByRole('heading', { name: 'Directory', level: 1 })).toBeVisible();
  await expect(screen.getByText('This screen hit a problem')).toBeHidden();

  await rail.getByRole('button', /Home$/).tap();
  await expect(screen.getByRole('button', /^Check Vouchers Awaiting approval 1$/)).toBeVisible();
  await screen.getByRole('button', /^Billing Statements /).tap();
  await expect(screen.getByRole('heading', { name: 'Billing Statements', level: 1 })).toBeVisible();
  await expect(screen.getByText('This screen hit a problem')).toBeHidden();
});

test('Try again brings a screen back once what broke it is gone', async ({ app, screen, browser }) => {
  await keepDamagedRecords(app, browser);
  await screen.getByRole('navigation', 'Keystone').getByRole('button', /Activity Log$/).tap();
  await expect(screen.getByRole('region', 'Entries').getByRole('listitem')).toHaveCount(7);

  // Searching reads every entry's text as words, and the damaged one is a number.
  await screen.getByRole('textbox', 'Search the log').fill('Meralco');
  await expect(screen.getByRole('heading', { name: 'This screen hit a problem', level: 1 })).toBeVisible();

  // Trying again starts the screen afresh, without the search.
  await screen.getByRole('button', 'Try again').tap();
  await expect(screen.getByRole('heading', { name: 'Activity Log', level: 1 })).toBeVisible();
  await expect(screen.getByRole('textbox', 'Search the log')).toHaveValue('');
  await expect(screen.getByRole('region', 'Entries').getByRole('listitem')).toHaveCount(7);
});

test('Ctrl+1 to Ctrl+9 open the screens in rail order, and Ctrl+0 goes home', async ({ app, screen, browser }) => {
  await app.open('/');

  for (const [index, title] of KEYED.entries()) {
    await browser.keyboard.press(`Control+${index + 1}`);

    await expect(screen.getByRole('heading', { name: title, level: 1 })).toBeVisible();
  }

  await browser.keyboard.press('Control+0');
  await expect(screen.getByRole('heading', { name: 'Good morning', level: 1 })).toBeVisible();
});

test('holding Ctrl shows each screen\'s number in the rail, and letting go hides them', async ({ app, screen, browser }) => {
  await app.open('/');
  const rail = screen.getByRole('navigation', 'Keystone');
  const vouchers = rail.getByRole('button', 'Check Vouchers');

  // Its text, after the number while Ctrl is held, and before what waits on it.
  await expect(vouchers).toHaveText(/^Check Vouchers/);
  await browser.keyboard.down('Control');
  await expect(vouchers).toHaveText(/^3 Check Vouchers/);
  await expect(rail.getByRole('button', 'Home')).toHaveText(/^0 Home/);
  await expect(rail.getByText('+ a number to open')).toBeVisible();

  // A number with it opens the screen, and the numbers stay while it is held.
  await browser.keyboard.press('4');
  await expect(screen.getByRole('heading', { name: 'Requests for Funds', level: 1 })).toBeVisible();
  await expect(vouchers).toHaveText(/^3 Check Vouchers/);

  await browser.keyboard.up('Control');
  await expect(vouchers).toHaveText(/^Check Vouchers/);
  await expect(rail.getByText('Hold to show screen keys')).toBeVisible();
});

test('Ctrl+K goes to a screen by typing part of its name, or what it sits under', async ({ app, screen, browser }) => {
  await app.open('/');

  await browser.keyboard.press('Control+k');
  const search = screen.getByRole('combobox', 'Go to a screen');

  await expect(search).toBeFocused();
  await search.fill('pay');
  await expect(screen.getByRole('listbox', 'Go to a screen').getByRole('option')).toHaveText(['Payroll']);
  await browser.keyboard.press('Enter');
  await expect(screen.getByRole('heading', { name: 'Payroll', level: 1 })).toBeVisible();
  await expect(search).toBeHidden();

  // From the rail too, and by what it sits under: Settings, then its pages (docs/adr/0081), each found by its own name.
  await screen.getByRole('navigation', 'Keystone').getByRole('button', /^Go to a screen/).tap();
  await search.fill('settings');
  await expect(screen.getByRole('option')).toHaveText(['Settings', ...SETTINGS]);
  await search.fill('profile');
  await screen.getByRole('option', 'My Profile').tap();
  await expect(screen.getByRole('heading', { name: 'My Profile', level: 1 })).toBeVisible();

  await browser.keyboard.press('Control+k');
  await search.fill('nothing like it');
  await expect(screen.getByRole('status').filter({ hasText: 'No screen or record has that name.' })).toBeVisible();
  await browser.keyboard.press('Escape');
  await expect(search).toBeHidden();
});

test('the rail narrows to its icons and back, folds a section, and stays as it was left after a reload', async ({ app, screen, browser }) => {
  await app.open('/#payroll');
  const rail = screen.getByRole('navigation', 'Keystone');

  const width = () => browser.evaluate(() => Math.round(document.querySelector('nav[aria-label="Keystone"]')?.getBoundingClientRect().width ?? 0));

  // Folding People keeps the open screen in view. Folded, its heading counts what waits under it.
  await rail.getByRole('button', 'People').tap();
  await expect(rail.getByRole('button', /^People/)).toHaveAttribute('aria-expanded', 'false');
  await expect(rail.getByRole('button', 'Directory')).toBeHidden();
  await expect(rail.getByRole('button', 'Payroll')).toBeVisible();

  await rail.getByRole('button', 'Narrow the rail to its icons').tap();
  await expect(rail.getByRole('button', 'Open the rail')).toBeVisible();
  await expect.poll(width).toBe(72);
  // Each entry keeps its name, and opens its screen.
  await rail.getByRole('button', 'Check Vouchers').tap();
  await expect(screen.getByRole('heading', { name: 'Check Vouchers', level: 1 })).toBeVisible();

  await browser.reload();
  await expect(rail.getByRole('button', 'Open the rail')).toBeVisible();
  await browser.keyboard.press('Control+b');
  await expect(rail.getByRole('button', 'Narrow the rail to its icons')).toBeVisible();
  await expect.poll(width).toBe(236);
  await expect(rail.getByRole('button', /^People/)).toHaveAttribute('aria-expanded', 'false');
  await rail.getByRole('button', /^People/).tap();
  await expect(rail.getByRole('button', 'Directory')).toBeVisible();
});

// On a phone (narrower than 768px) the rail gives way to a bar with a menu (docs/adr/0011): Sir Mark decides requests
// for funds from his phone's browser.
test('on a phone, a menu takes the rail\'s place and opens the screens', async ({ app, screen, browser }) => {
  await browser.setViewport({ width: 390, height: 844 });
  await app.open('/');

  await expect(screen.getByRole('navigation', 'Keystone')).toBeHidden();
  await expect(screen.getByRole('heading', { name: 'Good morning', level: 1 })).toBeVisible();

  await screen.getByRole('button', 'Menu').tap();
  const menu = screen.getByRole('dialog', 'Keystone');

  await expect(menu.getByRole('button', 'Administrator')).toBeVisible();
  await menu.getByRole('navigation', 'Keystone').getByRole('button', /Requests for Funds$/).tap();

  await expect(menu).toBeHidden();
  await expect(screen.getByRole('heading', { name: 'Requests for Funds', level: 1 })).toBeVisible();
  // The requests show first; the form is on the tab beside them.
  await screen.getByRole('tab', /^Request entry/).tap();
  await expect(screen.getByRole('form', 'New request')).toBeVisible();

  // The brand in the bar goes home.
  await screen.getByRole('button', 'ALPHA PREMIER KEYSTONE').tap();
  await expect(screen.getByRole('heading', { name: 'Good morning', level: 1 })).toBeVisible();
});

// The store writes a change 250 ms after it is made; leaving the page writes it at once (apps/keystone/src/main.tsx).
test('keeps a save made just before the page reloads', async ({ app, screen, browser }) => {
  await app.open('/#vouchers');
  // The form is on its own tab, beside the register.
  await screen.getByRole('tab', /^Voucher entry/).tap();
  const form = screen.getByRole('form', 'New voucher');

  await form.getByRole('combobox', 'Payee').fill('Manila Electric Company (Meralco)');
  await form.getByRole('combobox', 'Line 1 description').fill('Office supplies for November');
  await form.getByRole('textbox', 'Line 1 amount').fill('1250.50');

  // Save and reload in the same instant, as someone closing the window right after saving: well inside the 250 ms.
  await browser.evaluate(() => {
    const save = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Save and route for approval');

    save?.click();
    setTimeout(() => location.reload(), 0);
  });

  await expect(screen.getByRole('table', 'Voucher register').getByRole('row', /^888001 .* For Approval/)).toBeVisible();
});

// Keystone's own tooltip (docs/adr/0089), never the browser's.
test('says what a screen on the rail is and its keys as the pointer rests on it, one at a time', async ({ app, screen }) => {
  await app.open('/');
  const rail = screen.getByRole('navigation', 'Keystone');

  await rail.getByRole('button', /Check Vouchers$/).hover();
  await expect(screen.getByText('Check VouchersCtrl+3')).toBeVisible();

  await rail.getByRole('button', /Directory$/).hover();
  await expect(screen.getByText('DirectoryCtrl+9')).toBeVisible();
  await expect(screen.getByText('Check VouchersCtrl+3')).toBeHidden();

  // A press opens the screen and takes the words away.
  await rail.getByRole('button', /Directory$/).tap();
  await expect(screen.getByRole('heading', { name: 'Directory', level: 1 })).toBeVisible();
  await expect(screen.getByText('DirectoryCtrl+9')).toBeHidden();
});

test('keeps saved work after a reload', async ({ app, screen, browser }) => {
  await app.open('/#vouchers');
  // The form is on its own tab, beside the register.
  await screen.getByRole('tab', /^Voucher entry/).tap();
  const form = screen.getByRole('form', 'New voucher');

  await form.getByRole('combobox', 'Payee').fill('Manila Electric Company (Meralco)');
  await form.getByRole('combobox', 'Line 1 description').fill('Office supplies for November');
  await form.getByRole('textbox', 'Line 1 amount').fill('1250.50');
  await form.getByRole('button', 'Save and route for approval').tap();
  await screen.getByRole('tab', /^Voucher register/).tap();
  await expect(screen.getByRole('table', 'Voucher register').getByRole('row', /^888001 /)).toBeVisible();

  await browser.reload();

  await expect(screen.getByRole('table', 'Voucher register').getByRole('row', /^888001 .* For Approval/)).toBeVisible();
});
