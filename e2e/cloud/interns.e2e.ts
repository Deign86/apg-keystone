import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import {
  asMember, commitAs, deleteAsMember, emptyCloud, expectHome, flag, idToken, makeAccount, recordsInCloud, setDevice, setMemberFieldAs, signIn, whole, words,
  type FirestoreValue,
} from './emulators';

// The two lists that connect the systems an intern passes through (docs/adr/0083). Keystone writes neither: the
// attendance kiosk writes interns' hours from the INTERN DTR sheet, and APG Onboard, signed in as a member, writes their
// last days. These tests ask firestore.rules who may, and what of it; and walk what Keystone does with the last days:
// reminding the CEO of an account a finished intern still has.

test.beforeEach(async () => {
  await emptyCloud();
});

const hours = (id: string, more: Record<string, FirestoreValue> = {}) => ({
  id: words(id), hours: whole(445), days: whole(434), required: whole(400), upTo: words('2026-10-30'), tab: words('Ana Reyes'), problem: words(''),
  at: words('2026-10-30T09:20:00Z'), ...more,
});

const lastDay = (id: string, by: string, on = '2026-10-30') => ({ id: words(id), endedOn: words(on), by: words(by), at: words('2026-10-30T09:20:00Z') });

test('only the kiosk writes interns\' hours, in the one shape, and members read them', async () => {
  const [owner, staff, kiosk, stranger] = [await makeAccount('owner'), await makeAccount('staff', 'Ana Cruz'), await makeAccount(), await makeAccount()];

  await setDevice(kiosk.uid, 'Attendance kiosk');
  const [ownerToken, staffToken, kioskToken, strangerToken] = await Promise.all([owner, staff, kiosk, stranger].map(idToken));
  const at = '/internhours/APG-2026-101';

  expect(await commitAs(kioskToken, [[at, hours('APG-2026-101')], ['/internhours/status', { at: words('2026-10-30T09:20:00Z') }]])).toBe(200);
  expect(await commitAs(kioskToken, [[at, hours('APG-2026-101', { hours: { doubleValue: 453.25 }, problem: words('two-tabs') })]])).toBe(200);

  for (const token of [ownerToken, staffToken, strangerToken]) expect(await commitAs(token, [[at, hours('APG-2026-101')]])).toBe(403);
  expect(await asMember(staffToken, '/internhours')).toBe(200);
  expect(await asMember(strangerToken, at)).toBe(403);

  const wrong: Record<string, FirestoreValue>[] = [
    hours('APG-2026-102'), hours('APG-2026-101', { hours: whole(-1) }), hours('APG-2026-101', { hours: whole(5001) }), hours('APG-2026-101', { upTo: words('Oct 30') }),
    hours('APG-2026-101', { problem: words('late') }), hours('APG-2026-101', { daily_rate: whole(500) }), { id: words('APG-2026-101') },
  ];

  for (const fields of wrong) expect(await commitAs(kioskToken, [[at, fields]])).toBe(403);
  expect(await commitAs(kioskToken, [['/internhours/anyone', hours('anyone')]])).toBe(403);
  expect(await deleteAsMember(staffToken, at)).toBe(403);
  expect(await deleteAsMember(kioskToken, at)).toBe(200);
});

test('a member shares an intern\'s last day as themselves, with nothing else about it, and the kiosk only reads it', async () => {
  const [staff, kiosk, stranger] = [await makeAccount('staff', 'Ana Cruz'), await makeAccount(), await makeAccount()];

  await setDevice(kiosk.uid, 'Attendance kiosk');
  const [staffToken, kioskToken, strangerToken] = await Promise.all([staff, kiosk, stranger].map(idToken));
  const at = '/internended/APG-2026-101';

  expect(await commitAs(staffToken, [[at, lastDay('APG-2026-101', staff.uid)]])).toBe(200);
  expect(await commitAs(staffToken, [[at, lastDay('APG-2026-101', staff.uid, '2026-12-18')]])).toBe(200);
  expect(await asMember(kioskToken, at)).toBe(200);
  expect(await asMember(strangerToken, at)).toBe(403);

  // Not as someone else, not under another number, and not why it ended.
  expect(await commitAs(staffToken, [[at, lastDay('APG-2026-101', kiosk.uid)]])).toBe(403);
  expect(await commitAs(staffToken, [[at, lastDay('APG-2026-102', staff.uid)]])).toBe(403);
  expect(await commitAs(staffToken, [[at, { ...lastDay('APG-2026-101', staff.uid), outcome: words('terminated') }]])).toBe(403);
  expect(await commitAs(kioskToken, [[at, lastDay('APG-2026-101', kiosk.uid)]])).toBe(403);
  expect(await commitAs(strangerToken, [[at, lastDay('APG-2026-101', stranger.uid)]])).toBe(403);
  expect(await deleteAsMember(kioskToken, at)).toBe(403);
  expect(await deleteAsMember(staffToken, at)).toBe(200);
});

/** An intern's issued ID card, as the ID Maker writes it. */
const card = (id: string, seq: number, name: string, by: string) => ({
  id: words(id), year: whole(2026), seq: whole(seq), name: words(name), issuedAt: words('2026-09-01T01:00:00Z'), replacement: flag(false), kind: words('intern'), by: words(by),
});

test('the CEO says whose account it is by ID card, and is reminded of it once their last day has come', async ({ app, screen, browser }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hana = await makeAccount('staff', 'Hana Go');
  const gio = await makeAccount('staff', 'Gio Sy');
  const ownerToken = await idToken(owner);

  await recordsInCloud();
  expect(await commitAs(ownerToken, [
    ['/idreg/APG-2026-101', card('APG-2026-101', 101, 'Hana Go', owner.uid)], ['/idreg/APG-2026-102', card('APG-2026-102', 102, 'Gio Sy', owner.uid)],
    ['/internended/APG-2026-101', lastDay('APG-2026-101', owner.uid)],
    // Set ahead: they still come in, so there is nothing to remind of yet.
    ['/internended/APG-2026-102', lastDay('APG-2026-102', owner.uid, '2026-12-18')],
  ])).toBe(200);
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);
  await app.open('/#accounts');
  const table = screen.getByRole('table', 'User accounts');

  await expect(table.getByRole('row', /^Hana Go/)).toBeVisible();
  await expect(screen.getByText(/finished intern/)).toHaveCount(0);

  for (const [name, option] of [['Hana Go', 'Hana Go · APG-2026-101 · finished'], ['Gio Sy', 'Gio Sy · APG-2026-102']] as const) {
    await table.getByRole('button', `Actions for ${name}`).tap();
    await screen.getByRole('menuitem', 'ID card…').tap();
    const dialog = screen.getByRole('dialog', `${name}'s ID card`);

    await dialog.getByRole('combobox', 'ID card').tap();
    await screen.getByRole('option', option).tap();
    await dialog.getByRole('button', 'Save').tap();
    await expect(dialog).toHaveCount(0);
  }

  await expect(screen.getByText('1 finished intern still has an account')).toBeVisible();
  await expect(table.getByText('Internship finished Oct 30, 2026')).toBeVisible();
  await expect(screen.getByText(/Gio Sy finished/)).toHaveCount(0);

  // Read again from the cloud, it still says so. An intern cannot say whose card theirs is.
  await browser.reload();
  await expect(screen.getByText('1 finished intern still has an account')).toBeVisible();
  expect(await setMemberFieldAs(await idToken(hana), hana.uid, 'internId', 'APG-2026-102')).toBe(403);
  expect(gio.uid).not.toBe(hana.uid);
});
