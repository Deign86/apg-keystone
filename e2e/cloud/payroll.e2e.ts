import { test } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import { asMember, deleteAsMember, documentIds, emptyCloud, expectHome, flagField, idToken, makeAccount, recordsInCloud, setMemberFlagAs, signIn } from './emulators';

// Employees' pay and days in the cloud (docs/adr/0090). Payroll opens for the CEO and for a member the CEO gives it to,
// and nobody else's Keystone is given any of it; days are every member's to record, one document each. Then
// firestore.rules on their own, for a member who goes past Keystone. app.clearState() is another computer, signed out
// and empty.

test.beforeEach(async () => {
  await emptyCloud();
});

async function signInElsewhere(app: { clearState(): Promise<void>; open(path: string): Promise<void> }, screen: Screen, account: Parameters<typeof signIn>[1]) {
  await app.clearState();
  await app.open('/');
  await signIn(screen, account);
  await expectHome(screen);
}

/** The rail's entry for Payroll. */
const railEntry = (screen: Screen) => screen.getByRole('navigation', 'Keystone').getByRole('button', /Payroll$/);

test('the CEO gives HR Payroll; HR sets someone\'s pay, the CEO sees it, and another member is shown none of it', async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Jean Ramos');
  const ana = await makeAccount('staff', 'Ana Cruz');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);
  await app.open('/#accounts');
  await screen.getByRole('button', 'Actions for Jean Ramos').tap();
  await screen.getByRole('menuitem', 'Make payroll user…').tap();
  await screen.getByRole('alertdialog', 'Make Jean Ramos a Payroll user?').getByRole('button', 'Make payroll user').tap();
  await expect(screen.getByRole('dialog', 'Jean Ramos can now open Payroll.')).toBeVisible();
  await expect.poll(() => flagField('members', hr.uid, 'payroll'), { timeout: 10_000 }).toBe(true);

  // HR sets a daily rate, kept in a document of its own.
  await signInElsewhere(app, screen, hr);
  await railEntry(screen).tap();
  await screen.getByRole('table', 'Pay setup').getByRole('row', /Juan Miguel P\. Reyes/).tap();
  const form = screen.getByRole('form', 'Pay setup for Juan Miguel P. Reyes');

  await form.getByRole('textbox', 'Daily rate').fill('761.23');
  await form.getByRole('button', 'Save pay setup').tap();
  await expect(form).toBeHidden();
  await expect.poll(() => documentIds('pay'), { timeout: 10_000 }).toHaveLength(1);

  // A member without it has no such screen, not by its address either, and the log they read says no amount. Timing
  // someone in is theirs to do, and leaves the pay they cannot see where it is.
  await signInElsewhere(app, screen, ana);
  await expect(railEntry(screen)).toBeHidden();
  await app.open('/#payroll');
  await expect(screen.getByRole('heading', { name: 'Payroll', level: 1 })).toBeHidden();
  await app.open('/#activity');
  await expect(screen.getByRole('region', 'Entries')).toContainText('Pay set up for Juan Miguel P. Reyes.');
  await expect(screen.getByRole('region', 'Entries')).not.toContainText('761');
  await app.open('/#timekeeping');
  await screen.getByRole('table', 'Today').getByRole('button', 'Time in Juan Miguel P. Reyes').tap();
  await screen.getByRole('form', 'Time in Juan Miguel P. Reyes').getByRole('button', 'Time in').tap();
  await expect.poll(() => documentIds('dtr'), { timeout: 10_000 }).toHaveLength(1);
  expect(await documentIds('pay')).toHaveLength(1);

  // The CEO opens it without being given it.
  await signInElsewhere(app, screen, owner);
  await railEntry(screen).tap();
  await expect(screen.getByRole('table', 'Pay setup').getByRole('row', /Juan Miguel P\. Reyes/)).toContainText('₱761.23');
});

test('firestore.rules let only the CEO and a member given Payroll read or write pay, and any member the days', async () => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Jean Ramos');
  const ana = await makeAccount('staff', 'Ana Cruz');

  await recordsInCloud();
  const asOwner = await idToken(owner);
  const asHr = await idToken(hr);
  const asAna = await idToken(ana);

  expect(await asMember(asOwner, '/pay/setup-1', { body: '{}' })).toBe(200);

  // Not given it: she reads none, writes none, deletes none, and cannot give it to herself.
  expect(await asMember(asHr, '/pay/setup-1')).toBe(403);
  expect(await asMember(asHr, '/pay')).toBe(403);
  expect(await asMember(asHr, '/pay/setup-2', { body: '{}' })).toBe(403);
  expect(await deleteAsMember(asHr, '/pay/setup-1')).toBe(403);
  expect(await setMemberFlagAs(asHr, hr.uid, 'payroll', true)).toBe(403);

  // Given it, she does all three, and still not another member.
  expect(await setMemberFlagAs(asOwner, hr.uid, 'payroll', true)).toBe(200);
  expect(await asMember(asHr, '/pay/setup-1')).toBe(200);
  expect(await asMember(asHr, '/pay')).toBe(200);
  expect(await asMember(asHr, '/pay/setup-2', { body: '{}' })).toBe(200);
  expect(await asMember(asAna, '/pay/setup-1')).toBe(403);
  expect(await asMember(asAna, '/pay/setup-1', { body: '{}' })).toBe(403);
  // A record says nothing beside its text, and never hands itself to a member.
  expect(await asMember(asHr, '/pay/setup-3', { body: '{}', uid: ana.uid })).toBe(403);
  expect(await asMember(asHr, '/pay/setup-3', { body: '{}', status: 'Paid' })).toBe(403);
  expect(await deleteAsMember(asHr, '/pay/setup-2')).toBe(200);

  // Taken back, it is closed again.
  expect(await setMemberFlagAs(asOwner, hr.uid, 'payroll', false)).toBe(200);
  expect(await asMember(asHr, '/pay/setup-1')).toBe(403);

  // Any member records a day, and nothing beside its text.
  expect(await asMember(asAna, '/dtr/day-1', { body: '{}' })).toBe(200);
  expect(await asMember(asHr, '/dtr/day-1')).toBe(200);
  expect(await asMember(asAna, '/dtr/day-2', { body: '{}', uid: ana.uid })).toBe(403);

  // Someone signed in who is not a member is given neither.
  const asOutsider = await idToken(await makeAccount());

  expect(await asMember(asOutsider, '/dtr/day-1')).toBe(403);
  expect(await asMember(asOutsider, '/pay/setup-1')).toBe(403);
});
