import { test } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import { emptyCloud, expectHome, field, makeAccount, record, recordsInCloud, signIn } from './emulators';
import { sign } from '../support/letters';
import { typeSignatory } from '../support/signatory';

// What a member keeps with their sign-in on My Profile (packages/modules/profile), beyond their name and password
// (accounts.e2e.ts): the signature on Company Details they sign with (docs/adr/0058), which the CEO links from there
// too, and their bank account (docs/adr/0052). app.clearState() is another computer, signed out and empty.

test.beforeEach(async () => {
  await emptyCloud();
});

/** Signs in on a computer with nothing of its own, and opens the screen at `path`. */
async function openAs(app: { clearState(): Promise<void>; open(path: string): Promise<void> }, screen: Screen, account: Parameters<typeof signIn>[1], path: string) {
  await app.clearState();
  await app.open('/');
  await signIn(screen, account);
  await expectHome(screen);
  await app.open(path);
}

/** Draws the signature of `name`, typed under Other…, on Company Details. */
async function drawSignature(screen: Screen, name: string) {
  const panel = screen.getByRole('region', 'Signatures');

  await typeSignatory(screen, panel, 'Whose signature', name);
  await panel.getByRole('button', 'Draw signature…').tap();
  const pad = screen.getByRole('dialog', `Signature of ${name}`);

  await sign(pad);
  await pad.getByRole('button', 'Save signature').tap();
  await expect(screen.getByRole('dialog', `Signature for ${name} added.`)).toBeVisible();
  // It reaches the cloud before anyone moves to another computer.
  await expect.poll(async () => JSON.stringify(await record('company', 'details')), { timeout: 10_000 }).toContain(name.toUpperCase());
}

test('a member links their signature, and what they prepare is signed with it until they unlink it', { timeout: 120_000 }, async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Ana Cruz');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);

  // With no signature kept, there is none to link.
  await openAs(app, screen, hr, '/#profile');
  const mine = screen.getByRole('form', 'Your signature');

  await expect(mine).toContainText('Company Details keeps no signatures yet. The CEO adds them there.');
  await expect(mine.getByRole('button', 'Link signature')).toBeHidden();

  await openAs(app, screen, owner, '/#company');
  await drawSignature(screen, 'Ana S. Cruz');

  await openAs(app, screen, hr, '/#profile');
  await expect(mine).toContainText('You sign as Ana Cruz now.');
  await expect(mine).toContainText('Not linked yet.');
  await expect(mine.getByRole('button', 'Link signature')).toBeDisabled();
  await mine.getByRole('combobox', 'Your signature on Company Details').tap();
  await screen.getByRole('option', 'ANA S. CRUZ').tap();
  await expect(mine.getByRole('img', 'Signature of ANA S. CRUZ')).toBeVisible();
  await mine.getByRole('button', 'Link signature').tap();
  await expect(screen.getByRole('dialog', 'What you request, prepare or approve is signed as ANA S. CRUZ from now on.')).toBeVisible();
  await expect(mine).toContainText('Linked to ANA S. CRUZ.');
  expect(await field('members', hr.uid, 'signatory')).toBe('ANA S. CRUZ');

  // Her next voucher is prepared under that name.
  await app.open('/#vouchers');
  await screen.getByRole('tab', /^Voucher entry/).tap();
  await expect(screen.getByRole('form', 'New voucher').getByRole('combobox', 'Prepared by')).toHaveText('ANA S. CRUZ');

  // Unlinking asks first, and she signs with her own name again.
  await app.open('/#profile');
  await mine.getByRole('button', 'Unlink…').tap();
  const ask = screen.getByRole('alertdialog', 'Unlink your signature?');

  await expect(ask).toContainText('What you sign from now on is signed as Ana Cruz.');
  await ask.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await ask.getByRole('button', 'Unlink').tap();
  await expect(screen.getByRole('dialog', 'What you sign is signed as Ana Cruz from now on.')).toBeVisible();
  await expect(mine).toContainText('Not linked yet.');
  await expect.poll(() => field('members', hr.uid, 'signatory')).toBeNull();
});

test('the CEO links a signature to one account at a time in Company Details, which staff read and cannot change', { timeout: 120_000 }, async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Ana Cruz');
  const accounting = await makeAccount('staff', 'Ben Santos');

  await recordsInCloud();
  await openAs(app, screen, owner, '/#company');
  await drawSignature(screen, 'Ana S. Cruz');
  const signatures = screen.getByRole('region', 'Signatures');
  const account = signatures.getByRole('combobox', 'Keystone account for ANA S. CRUZ');

  // Given to the wrong account, then to the right one: only that one keeps it.
  await expect(account).toHaveText('No account linked');
  await account.tap();
  await screen.getByRole('option', 'Ben Santos').tap();
  await expect(account).toHaveText('Ben Santos');
  await expect.poll(() => field('members', accounting.uid, 'signatory')).toBe('ANA S. CRUZ');
  await account.tap();
  await screen.getByRole('option', 'Ana Cruz').tap();
  await expect(account).toHaveText('Ana Cruz');
  await expect.poll(() => field('members', hr.uid, 'signatory')).toBe('ANA S. CRUZ');
  expect(await field('members', accounting.uid, 'signatory')).toBeNull();

  // Ana reads the company's details, and whose account signs, with nothing to change.
  await openAs(app, screen, hr, '/#company');
  await expect(screen.getByText('Only the CEO changes these.')).toBeVisible();
  await expect(screen.getByRole('button', 'Save company details')).toBeHidden();
  await expect(signatures).toContainText('Linked to Ana Cruz\'s account.');
  await expect(signatures.getByRole('button')).toHaveCount(0);
});

test('My Profile says what is wrong with a bank account, a name or a password, and removes the bank account after asking', async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');

  await recordsInCloud();
  await openAs(app, screen, owner, '/#profile');
  const bank = screen.getByRole('form', 'Your bank account');
  const box = (label: string) => bank.getByRole('textbox', label);

  /** Saves the account, which is refused with `sentence` on the box it is about, then fills that box in. */
  const refused = async (sentence: string, label: string, put: string) => {
    await bank.getByRole('button', 'Save bank account').tap();
    await expect(bank.getByRole('alert')).toHaveText(sentence);
    await expect(box(label)).toBeFocused();
    await box(label).fill(put);
  };

  await refused('Enter your bank.', 'Bank', 'BDO');
  await refused('Enter the account name, as the bank holds it.', 'Account name', 'Mark Reyes');
  await refused('Enter your account number.', 'Account number', '0'.repeat(41));
  await refused('Keep it to 40 characters.', 'Account number', '0012 3456 7890');
  await bank.getByRole('button', 'Save bank account').tap();
  await expect(bank).toContainText('Saved with your sign-in.');

  await bank.getByRole('button', 'Remove…').tap();
  const ask = screen.getByRole('alertdialog', 'Remove your bank account?');

  await expect(ask).toContainText('Your next requests for funds by transfer start with the account your last one went to instead.');
  await ask.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await ask.getByRole('button', 'Remove').tap();
  await expect(screen.getByRole('dialog', 'Your bank account is removed.')).toBeVisible();
  await expect(bank).toContainText('None saved yet.');
  await expect(box('Account number')).toHaveValue('');

  // It is gone from their sign-in too, not only from this page.
  await openAs(app, screen, owner, '/#profile');
  await expect(bank).toContainText('None saved yet.');

  const profile = screen.getByRole('form', 'Your profile');

  await profile.getByRole('textbox', 'Your name').fill(' ');
  await profile.getByRole('button', 'Save name').tap();
  await expect(profile.getByRole('alert')).toHaveText('Enter your name, as Keystone should show it.');

  await screen.getByRole('button', 'Change password').tap();
  const dialog = screen.getByRole('dialog', 'Change password');

  const change = async (current: string, next: string) => {
    await dialog.getByLabel('Current password').fill(current);
    await dialog.getByLabel('New password', { exact: true }).fill(next);
    await dialog.getByLabel('New password again').fill(next);
    await dialog.getByRole('button', 'Change password').tap();
  };

  await change('', 'marks-new-password');
  await expect(dialog.getByRole('alert')).toHaveText('Enter your current password.');
  await change(owner.password, 'short');
  await expect(dialog.getByRole('alert')).toHaveText('The new password needs at least 8 characters.');
  await change(owner.password, owner.password);
  await expect(dialog.getByRole('alert')).toHaveText('Choose a new password, not the one you have now.');
});
