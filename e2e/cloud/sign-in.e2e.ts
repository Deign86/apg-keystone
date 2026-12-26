import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { expectSignedInAs, openAccountMenu } from '../support/rail';
import { chooseNewPassword, documentIds, emptyCloud, expectHome, keepRecordsHere, makeAccount, marker, recordsInCloud, resetCode, signBackIn, signIn } from './emulators';

// Signing in to a cloud build (apps/keystone/src/Gate.tsx, platform/firestore.ts), and why Keystone may refuse to
// open the records after it: an account that is not a member (firestore.rules), or no records in the cloud yet. Then
// signing out (docs/adr/0012): from the rail, and on opening Keystone after it sat unused for 10 minutes. And a forgotten
// password (docs/adr/0016): a link to choose a new one, emailed by Firebase (kept by the Auth emulator instead).

test.beforeEach(async () => {
  await emptyCloud();
});

test('asks for the account before anything else, and refuses a wrong password', async ({ app, screen }) => {
  const owner = await makeAccount('owner');

  await app.open('/');
  const form = screen.getByRole('form', 'Sign in');

  await expect(screen.getByRole('heading', { name: 'Sign in to Keystone', level: 1 })).toBeVisible();
  await expect(screen.getByRole('navigation', 'Keystone')).toBeHidden();
  await form.getByRole('button', 'Sign in').tap();
  await expect(form.getByText('Enter your email.')).toBeVisible();

  await signIn(screen, { ...owner, password: `${owner.password}-wrong` });

  await expect(form.getByText('That email and password do not match an account.')).toBeVisible();
  await expect(screen.getByRole('navigation', 'Keystone')).toBeHidden();
});

test('coming back signed in, says it is opening until the records are read', async ({ app, screen, browser }) => {
  const owner = await makeAccount('owner');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);

  let answer = () => {};
  const held = new Promise<void>((resolve) => { answer = resolve; });

  // What asks who is signed in and reads the records.
  await browser.route('**/src/platform/firestore.ts*', async (route) => { await held; await route.continue(); });
  await browser.reload();

  await expect(screen.getByRole('status')).toHaveText('Opening Keystone…');
  await expect(screen.getByRole('form', 'Sign in')).toBeHidden();

  answer();
  await expectHome(screen);
  await expect(screen.getByText('Opening Keystone…')).toHaveCount(0);
});

test('staff signing in before the CEO has started the records are told so, and nothing is copied in', async ({ app, screen, browser }) => {
  const staff = await makeAccount('staff');
  const notStarted = 'APG\'s records are not set up in the cloud yet. The CEO signs in first, and Keystone starts them, empty.';

  // A computer with records of its own: they never take the cloud's place (docs/adr/0018).
  await keepRecordsHere(app, browser, 'the office computer');
  await signIn(screen, staff);

  await expect(screen.getByRole('heading', { name: 'Keystone could not open the records', level: 1 })).toBeVisible();
  await expect(screen.getByRole('alert')).toHaveText(notStarted);
  await expect(screen.getByText('Nothing was changed or saved.')).toBeVisible();
  expect(await marker('status')).toBeNull();
  expect(await documentIds('log')).toEqual([]);

  // Still signed in: trying again asks for no password, and says the same.
  await screen.getByRole('button', 'Try again').tap();
  await expect(screen.getByRole('alert')).toHaveText(notStarted);
  await expect(screen.getByRole('form', 'Sign in')).toBeHidden();
});

test('refuses an account the CEO has not added, and signs out to switch to one they have', async ({ app, screen }) => {
  const outsider = await makeAccount();
  const owner = await makeAccount('owner');

  await app.open('/');
  await signIn(screen, outsider);

  await expect(screen.getByRole('alert')).toHaveText('This account may not open APG\'s records. Ask the CEO to add it in the Firebase console (keystone/apg/members).');
  expect(await marker('status')).toBeNull();

  await screen.getByRole('button', 'Sign in as someone else').tap();
  await expect(screen.getByRole('heading', { name: 'Sign in to Keystone', level: 1 })).toBeVisible();

  await signIn(screen, owner);
  await expectHome(screen);
});

test('signs out from the rail, and asks for the account again, also after a reload', async ({ app, screen, browser }) => {
  const owner = await makeAccount('owner');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);

  // Sign out is in the menu under their name.
  await expectSignedInAs(screen, 'Owner', 'CEO');
  await openAccountMenu(screen, 'Owner');
  await screen.getByRole('navigation', 'Keystone').getByRole('button', 'Sign out').tap();

  // It remembers whose computer this is (docs/adr/0086), and asks for the password alone.
  await expect(screen.getByRole('heading', { name: 'Welcome back, Owner', level: 1 })).toBeVisible();
  await expect(screen.getByRole('navigation', 'Keystone')).toBeHidden();

  await browser.reload();
  await expect(screen.getByRole('heading', { name: 'Welcome back, Owner', level: 1 })).toBeVisible();
  await expect(screen.getByText(owner.email)).toBeVisible();
  await expect(screen.getByRole('textbox', 'Email')).toBeHidden();

  await signBackIn(screen, { password: `${owner.password}-wrong` });
  await expect(screen.getByRole('form', 'Sign in').getByText('That email and password do not match an account.')).toBeVisible();
  await signBackIn(screen, owner);
  await expectHome(screen);
});

test('asks for the account again when Keystone was last used 10 minutes ago, and not when it was used just now', async ({ app, screen, browser }) => {
  const owner = await makeAccount('owner');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);

  // Used a minute ago: still signed in.
  await browser.evaluate(() => localStorage.setItem('keystone-last-used', String(Date.now() - 60_000)));
  await browser.reload();
  await expectHome(screen);

  // Closed, or the computer asleep, for 11 minutes since.
  await browser.evaluate(() => localStorage.setItem('keystone-last-used', String(Date.now() - 11 * 60_000)));
  await browser.reload();
  await expect(screen.getByRole('heading', { name: 'Welcome back, Owner', level: 1 })).toBeVisible();

  await signBackIn(screen, owner);
  await expectHome(screen);
});

test('asks if someone is still there after 9 minutes unused, stays when told to, and signs out when told to or left alone', async ({ app, screen, browser }) => {
  const owner = await makeAccount('owner');

  /** Lets `minutes` pass on the page's clock, with nobody touching Keystone. */
  const leave = (minutes: number) => browser.evaluate((ms: number) => {
    const now = Date.now;

    Date.now = () => now() + ms;
  }, minutes * 60_000);

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);

  const ask = screen.getByRole('alertdialog', 'Still there?');

  await leave(8);
  await expectHome(screen);
  await expect(ask).toBeHidden();
  await leave(1.2);
  await expect(ask).toContainText(/^Still there\?\s*Keystone has not been used for a while\. It signs out in \d+ seconds to keep APG's records safe\./);
  await ask.getByRole('button', 'Stay signed in').tap();
  await expect(ask).toBeHidden();

  // Staying starts the ten minutes again.
  await leave(8);
  await expect(ask).toBeHidden();
  await leave(1.2);
  await ask.getByRole('button', 'Sign out now').tap();
  await expect(screen.getByRole('heading', { name: 'Welcome back, Owner', level: 1 })).toBeVisible();

  // Left alone the whole time, it signs out by itself.
  await signBackIn(screen, owner);
  await expectHome(screen);
  await leave(10.1);
  await expect(screen.getByRole('heading', { name: 'Welcome back, Owner', level: 1 })).toBeVisible();
  await expect(screen.getByRole('navigation', 'Keystone')).toBeHidden();
});

test('someone else signs in after Change, and is not remembered with the box unticked', async ({ app, screen }) => {
  const owner = await makeAccount('owner');
  const staff = await makeAccount('staff', 'Ana Cruz');

  const signOut = async (name: string) => {
    await openAccountMenu(screen, name);
    await screen.getByRole('navigation', 'Keystone').getByRole('button', 'Sign out').tap();
  };

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);
  await signOut('Owner');

  // Not the CEO this time: Change asks for the email again.
  await expect(screen.getByRole('heading', { name: 'Welcome back, Owner', level: 1 })).toBeVisible();
  await screen.getByRole('button', 'Change to another account').tap();
  await expect(screen.getByRole('heading', { name: 'Sign in to Keystone', level: 1 })).toBeVisible();
  await expect(screen.getByRole('textbox', 'Email')).toHaveValue('');
  await screen.getByRole('checkbox', 'Remember me on this device').tap();
  await signIn(screen, staff);
  await expectHome(screen);
  await expectSignedInAs(screen, 'Ana Cruz', 'Staff');
  await signOut('Ana Cruz');

  // The next person sees nobody's name or email.
  await expect(screen.getByRole('heading', { name: 'Sign in to Keystone', level: 1 })).toBeVisible();
  await expect(screen.getByRole('textbox', 'Email')).toHaveValue('');
});

test('a forgotten password: a link to choose a new one, then signing in with it', async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');

  await recordsInCloud();
  await app.open('/');
  await screen.getByRole('form', 'Sign in').getByRole('textbox', 'Email').fill(owner.email);
  await screen.getByRole('button', 'Forgot password?').tap();

  // The email typed comes along; Send link asks Firebase to email the link.
  const form = screen.getByRole('form', 'Forgot password');

  await expect(screen.getByRole('heading', { name: 'Forgot your password?', level: 1 })).toBeVisible();
  await expect(form.getByRole('textbox', 'Email')).toHaveValue(owner.email);
  await form.getByRole('button', 'Send link').tap();
  await expect(screen.getByRole('status')).toHaveText(
    `If ${owner.email} has a Keystone account, a link to choose a new password is on its way to it. It can take a few minutes; look in spam too.`,
  );

  // The CEO opens the emailed link and chooses a new password; the old one no longer signs in.
  const code = await resetCode(owner.email);

  expect(code).not.toBeNull();
  await chooseNewPassword(code ?? '', 'a-new-password-1');
  await screen.getByRole('button', 'Back to sign in').tap();
  await signIn(screen, owner);
  await expect(screen.getByRole('form', 'Sign in').getByText('That email and password do not match an account.')).toBeVisible();

  await signIn(screen, { ...owner, password: 'a-new-password-1' });
  await expectHome(screen);
});

test('asking for a link for an email with no account says the same, and sends nothing', async ({ app, screen }) => {
  await app.open('/');
  await screen.getByRole('button', 'Forgot password?').tap();
  await screen.getByRole('form', 'Forgot password').getByRole('textbox', 'Email').fill('nobody@keystone.test');
  await screen.getByRole('button', 'Send link').tap();

  await expect(screen.getByRole('status')).toHaveText(/^If nobody@keystone\.test has a Keystone account, a link to choose a new password is on its way to it\./);
  expect(await resetCode('nobody@keystone.test')).toBeNull();
});
