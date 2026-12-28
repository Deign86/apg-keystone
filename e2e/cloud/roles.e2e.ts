import { test } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import { emptyCloud, expectHome, makeAccount, recordsInCloud, signIn, type Role } from './emulators';

// What each kind of account sees when it signs in (docs/adr/0092): the menu's screens, and the connected systems on Home.
// Every screen in the menu is named here on one side or the other, so a new one shows as a difference.

test.beforeEach(async () => {
  await emptyCloud();
});

/** Every screen the menu lists for IT, who opens them all, by its title. */
const SCREENS = [
  'Home', 'Overview', 'Check Vouchers', 'Requests for Funds', 'Billing Statements', 'Statements of Account', 'Acknowledgement Receipts',
  'Directory', 'Excuse Letters', 'Timekeeping', 'Payroll', 'Onboard', 'Daily Progress', 'Certify', 'Activity Log', 'Settings',
];

/** Every connected system on IT's Home, by its shortcut's name. */
const SYSTEMS = ['Attendance Tracker', 'Alpha Premier ID Maker', 'Alpha Branding Studio', 'APG Website', 'APG List-It', 'APG Post-It'];

const INTERN = ['Home', 'Excuse Letters', 'Daily Progress', 'Settings'];
const EMPLOYEE = [...INTERN, 'Directory', 'Requests for Funds'];
const NOT_THE_WEBSITE = SYSTEMS.filter((s) => s !== 'APG Website');

const SEES: [Role, string[], string[]][] = [
  ['it-intern', SCREENS, SYSTEMS],
  ['hr', [...EMPLOYEE, 'Timekeeping', 'Payroll', 'Onboard', 'Certify'], SYSTEMS],
  ['marketing', EMPLOYEE, SYSTEMS],
  ['intern', INTERN, NOT_THE_WEBSITE],
  ['hr-intern', [...INTERN, 'Onboard', 'Certify'], NOT_THE_WEBSITE],
  // Made before there was one role for interns.
  ['accounting-intern', INTERN, NOT_THE_WEBSITE],
];

const entry = (screen: Screen, title: string) => screen.getByRole('navigation', 'Keystone').getByRole('button', new RegExp(`${title}$`));

for (const [role, screens, systems] of SEES) {
  test(`${role} sees its own screens and connected systems, and no other`, { timeout: 60_000 }, async ({ app, screen }) => {
    await recordsInCloud();
    await app.open('/');
    await signIn(screen, await makeAccount(role, 'Bianca Torres'));
    await expectHome(screen);

    for (const title of SCREENS) {
      if (screens.includes(title)) await expect(entry(screen, title)).toBeVisible();
      else await expect(entry(screen, title)).toHaveCount(0);
    }

    const connected = screen.getByRole('region', 'Connected systems');

    for (const name of SYSTEMS) {
      if (systems.includes(name)) await expect(connected.getByRole('button', `Open ${name}`)).toBeVisible();
      else await expect(connected.getByRole('button', `Open ${name}`)).toHaveCount(0);
    }
  });
}

test('an intern who types the address of a request for funds or a voucher stays on Home', async ({ app, screen }) => {
  await recordsInCloud();
  await app.open('/');
  await signIn(screen, await makeAccount('intern', 'Bianca Torres'));
  await expectHome(screen);

  for (const [at, title] of [['funds', 'Requests for Funds'], ['vouchers', 'Check Vouchers'], ['directory', 'Directory'], ['payroll', 'Payroll']]) {
    await app.open(`/#${at}`);
    await expect(screen.getByRole('heading', { name: title, level: 1 })).toHaveCount(0);
  }

  await expectHome(screen);
});
