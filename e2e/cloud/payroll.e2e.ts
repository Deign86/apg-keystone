import { test } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import { anotherComputer } from './another-computer';
import { asMember, deleteAsMember, documentIds, emptyCloud, expectHome, flagField, idToken, makeAccount, record, recordsInCloud, setMemberFlagAs, signIn } from './emulators';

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

test('HR closes a cut-off from days another member recorded, the CEO sees the same pay, and Payroll taken back is gone', async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Jean Ramos');
  const ana = await makeAccount('staff', 'Ana Cruz');
  const net = 'Oct 16–31, 2026: 1 employee, ₱760.00 net, closed.';

  await recordsInCloud();
  expect(await setMemberFlagAs(await idToken(owner), hr.uid, 'payroll', true)).toBe(200);

  // Ana, who has no Payroll, adds Juan's day.
  await app.open('/');
  await signIn(screen, ana);
  await expectHome(screen);
  await app.open('/#timekeeping');
  await screen.getByRole('textbox', 'Attendance of').fill('2026-10-30');
  await screen.getByRole('table', 'Attendance').getByRole('button', 'Correct Juan Miguel P. Reyes\'s day').tap();
  const day = screen.getByRole('form', 'Correct Oct 30, 2026');

  await day.getByRole('textbox', 'Time in').fill('08:00');
  await day.getByRole('textbox', 'Time out').fill('17:00');
  await day.getByRole('textbox', 'Note').fill('From the logbook');
  await day.getByRole('button', 'Save day').tap();
  await expect(day).toBeHidden();
  await expect.poll(() => documentIds('dtr'), { timeout: 10_000 }).toHaveLength(1);

  // HR, on another computer, pays that day. The record says who added it.
  await signInElsewhere(app, screen, hr);
  await app.open('/#timekeeping');
  await screen.getByRole('textbox', 'Attendance of').fill('2026-10-30');
  await expect(screen.getByRole('table', 'Attendance').getByRole('row', /^Juan Miguel P\. Reyes /)).toContainText('Added by hand by Ana Cruz');
  await railEntry(screen).tap();
  await screen.getByRole('table', 'Pay setup').getByRole('row', /Juan Miguel P\. Reyes/).tap();
  const form = screen.getByRole('form', 'Pay setup for Juan Miguel P. Reyes');

  for (const [label, value] of [['Daily rate', '760'], ['SSS', '0'], ['PhilHealth', '0'], ['Pag-IBIG', '0']]) await form.getByRole('textbox', label).fill(value);
  await form.getByRole('button', 'Save pay setup').tap();
  await screen.getByRole('button', 'Close cut-off').tap();
  await expect(screen.getByText(net)).toBeVisible();
  // The setup and the closed cut-off, a document each.
  await expect.poll(() => documentIds('pay'), { timeout: 10_000 }).toHaveLength(2);

  await signInElsewhere(app, screen, owner);
  await railEntry(screen).tap();
  await expect(screen.getByText(net)).toBeVisible();
  await app.open('/#accounts');
  await screen.getByRole('button', 'Actions for Jean Ramos').tap();
  await screen.getByRole('menuitem', 'Remove as payroll user…').tap();
  await screen.getByRole('alertdialog', 'Remove Jean Ramos as payroll user?').getByRole('button', 'Remove as payroll user').tap();
  await expect.poll(() => flagField('members', hr.uid, 'payroll'), { timeout: 10_000 }).not.toBe(true);

  // Without it she still keeps time, and what she closed stays.
  await signInElsewhere(app, screen, hr);
  await expect(railEntry(screen)).toBeHidden();
  await expect(screen.getByRole('navigation', 'Keystone').getByRole('button', /Timekeeping$/)).toBeVisible();
  expect(await documentIds('pay')).toHaveLength(2);
});

test('marketing and interns do not open Payroll, and HR does, by their role (docs/adr/0092)', async ({ app, screen }) => {
  await recordsInCloud();
  await app.open('/');
  await signIn(screen, await makeAccount('marketing', 'Paolo Cruz'));
  await expectHome(screen);
  await expect(railEntry(screen)).toBeHidden();
  await app.open('/#payroll');
  await expect(screen.getByRole('heading', { name: 'Payroll', level: 1 })).toBeHidden();

  await signInElsewhere(app, screen, await makeAccount('hr-intern', 'Lea Ramos'));
  await expect(railEntry(screen)).toBeHidden();
  await expect(screen.getByRole('navigation', 'Keystone').getByRole('button', /Timekeeping$/)).toBeHidden();

  await signInElsewhere(app, screen, await makeAccount('hr', 'Bea Santos'));
  await railEntry(screen).tap();
  await expect(screen.getByRole('heading', { name: 'Payroll', level: 1 })).toBeVisible();
  await screen.getByRole('navigation', 'Keystone').getByRole('button', /Timekeeping$/).tap();
  await expect(screen.getByRole('table', 'Today')).toBeVisible();
});

test('two computers timing people in at once keep both, and each shows the other\'s', async ({ app, screen, browser }) => {
  const mark = await makeAccount('owner', 'Mark Reyes');
  const ana = await makeAccount('staff', 'Ana Cruz');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, mark);
  await expectHome(screen);
  await app.open('/#timekeeping');
  const anas = await anotherComputer(browser, ana);

  try {
    await anas.page.goto(`${new URL(anas.page.url()).origin}/#timekeeping`);
    const hers = anas.page.getByRole('table', { name: 'Today' });
    const his = screen.getByRole('table', 'Today');

    await hers.getByRole('button', { name: 'Time in Angelica S. Bautista' }).click();
    await his.getByRole('button', 'Time in Juan Miguel P. Reyes').tap();

    // Both forms open; both are saved at the same moment.
    await Promise.all([
      anas.page.getByRole('form', { name: 'Time in Angelica S. Bautista' }).getByRole('button', { name: 'Time in' }).click(),
      screen.getByRole('form', 'Time in Juan Miguel P. Reyes').getByRole('button', 'Time in').tap(),
    ]);

    await expect(his.getByRole('button', 'Time out Angelica S. Bautista')).toBeVisible({ timeout: 15_000 });
    await expect(his.getByRole('row', /^Angelica S\. Bautista /)).toContainText('Assisted by Ana Cruz: Forgot ID card');
    await hers.getByRole('button', { name: 'Time out Juan Miguel P. Reyes' }).waitFor({ timeout: 15_000 });
    const ids = await documentIds('dtr');

    expect(ids).toHaveLength(2);
    // A day's document is named by its record's key, encoded, so the address encodes that again.
    const kept = await Promise.all(ids.map((id) => record('dtr', encodeURIComponent(id))));

    expect(kept.map((d) => d?.by).sort()).toEqual(['Ana Cruz', 'Mark Reyes']);
  } finally {
    await anas.close();
  }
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

  // HR and IT read and write pay by their role, and interns and Marketing do not (docs/adr/0092).
  for (const [role, answer] of [['hr', 200], ['it-intern', 200], ['marketing', 403], ['intern', 403], ['hr-intern', 403]] as const) {
    const token = await idToken(await makeAccount(role, 'Bea Santos'));

    expect(await asMember(token, '/pay')).toBe(answer);
    expect(await asMember(token, '/pay/setup-4', { body: '{}' })).toBe(answer);
  }

  // Any member records a day, and nothing beside its text.
  expect(await asMember(asAna, '/dtr/day-1', { body: '{}' })).toBe(200);
  expect(await asMember(asHr, '/dtr/day-1')).toBe(200);
  expect(await asMember(asAna, '/dtr/day-2', { body: '{}', uid: ana.uid })).toBe(403);

  // Someone signed in who is not a member is given neither.
  const asOutsider = await idToken(await makeAccount());

  expect(await asMember(asOutsider, '/dtr/day-1')).toBe(403);
  expect(await asMember(asOutsider, '/pay/setup-1')).toBe(403);
});
