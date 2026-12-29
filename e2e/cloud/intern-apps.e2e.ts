import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import {
  asMember, commitAs, deleteAsMember, emptyCloud, expectHome, field, flag, idToken, list, makeAccount, map, record, recordsInCloud, signIn, whole, words,
  type Account, type FirestoreValue, type Role,
} from './emulators';

// The interns' apps as part of Keystone (docs/adr/0088): the menu by role, what they share on Home and in Go to a
// screen, and firestore.rules for the short lists between them. The apps' own pages are another repository's, so
// here an entry is followed only as far as the address it leaves for.

test.beforeEach(async () => {
  await emptyCloud();
});

const intern = (id: number, employeeId: string, fullName: string) => ({ id: whole(id), employeeId: words(employeeId), fullName: words(fullName) });

/** What Onboard shares for whoever opens it (client/src/desktop/onboard/keystoneLists.ts there). */
const onboard = (by: Account, over: Record<string, FirestoreValue> = {}) => ({
  current: list([map(intern(1, 'APG-2026-101', 'Juan Dela Cruz')), map(intern(2, 'APG-2026-102', 'Maria Bautista'))]),
  waiting: list([
    map({ ...intern(2, 'APG-2026-102', 'Maria Bautista'), papers: whole(2), checks: whole(0), certificate: flag(false) }),
    map({ ...intern(1, 'APG-2026-101', 'Juan Dela Cruz'), papers: whole(0), checks: whole(0), certificate: flag(true) }),
  ]),
  version: whole(4), on: words('2026-11-02'), uid: words(by.uid), ...over,
});

const roster = (by: Account, over: Record<string, FirestoreValue> = {}) => ({
  interns: list([map({ employeeId: words('APG-2026-101'), fullName: words('Juan Dela Cruz'), department: words('IT'), status: words('Active') })]),
  version: whole(4), on: words('2026-11-02'), uid: words(by.uid), ...over,
});

const progress = (by: Account, over: Record<string, FirestoreValue> = {}) => ({ date: words('2026-11-02'), present: whole(3), of: whole(5), uid: words(by.uid), ...over });

test('HR sees the interns\' apps in the menu and what waits in them on Home, and finds an intern by name', { timeout: 90_000 }, async ({ app, screen, browser }) => {
  const hr = await makeAccount('hr-intern', 'Liza Bautista');

  await recordsInCloud();
  expect(await commitAs(await idToken(hr), [['/isys_shared/onboard', onboard(hr)], ['/isys_shared/progress', progress(hr)]])).toBe(200);
  await app.open('/');
  await signIn(screen, hr);
  await expectHome(screen);

  const rail = screen.getByRole('navigation', 'Keystone');

  for (const name of ['Onboard', 'Daily Progress', 'Certify']) await expect(rail.getByRole('button', name)).toBeVisible();
  // The desktop app's shortcut stays: it is what updates the installed copies (docs/adr/0099).
  await expect(screen.getByRole('button', 'Open Intern Systems')).toBeVisible();

  const waiting = screen.getByRole('region', 'Waiting on you');

  await expect(waiting.getByRole('button', /APG-2026-102.*2 new papers.*Maria Bautista/)).toBeVisible();
  await expect(waiting.getByRole('button', /APG-2026-101.*Certificate ready.*Juan Dela Cruz/)).toBeVisible();
  await expect(screen.getByRole('region', 'Interns').getByText('3 of 5')).toBeVisible();

  // Going there leaves Keystone for that intern's own page. Written down in place of going: the page is not in this suite.
  await browser.evaluate(() => {
    addEventListener('beforeunload', () => sessionStorage.setItem('left', '1'));
  });
  await rail.getByRole('button', 'Go to a screen…').tap();
  await screen.getByRole('combobox').fill('maria');
  await expect(screen.getByRole('option', /Maria Bautista/)).toBeVisible();
  await screen.getByRole('option', /Maria Bautista/).tap();
  await expect.poll(() => browser.evaluate(() => sessionStorage.getItem('left')), { timeout: 10_000 }).toBe('1');
});

for (const role of ['accounting-intern', 'marketing-intern'] satisfies Role[]) {
  test(`${role} has Daily Progress in the menu, no Onboard or Certify, and is told nothing of them`, async ({ app, screen }) => {
    const hr = await makeAccount('staff', 'Ana Cruz');
    const other = await makeAccount(role, 'Bianca Torres');

    await recordsInCloud();
    expect(await commitAs(await idToken(hr), [['/isys_shared/onboard', onboard(hr)]])).toBe(200);
    await app.open('/');
    await signIn(screen, other);
    await expectHome(screen);

    const rail = screen.getByRole('navigation', 'Keystone');

    await expect(rail.getByRole('button', 'Daily Progress')).toBeVisible();
    await expect(rail.getByRole('button', 'Onboard')).toHaveCount(0);
    await expect(rail.getByRole('button', 'Certify')).toHaveCount(0);
    await expect(screen.getByText('Maria Bautista')).toHaveCount(0);
    await expect(screen.getByText('Certificate ready')).toHaveCount(0);
  });
}

test('the CEO names who signs certificates in Company Details, where Certify reads them', { timeout: 60_000 }, async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);
  await app.open('/#company');
  await screen.getByRole('textbox', 'President/CEO', { exact: true }).fill('Mr. Ramon D. Villareal');
  await screen.getByRole('button', 'Save company details').tap();
  await expect.poll(async () => JSON.stringify((await record('company', 'details'))?.certificates ?? null), { timeout: 10_000 })
    .toBe('[{"key":"president","name":"Mr. Ramon D. Villareal","title":"President/CEO"}]');
});

test('only those who open Onboard share its lists, as themselves; every member reads the roster, and only they what waits', async () => {
  const [hr, other, stranger] = [await makeAccount('hr-intern', 'Liza Bautista'), await makeAccount('marketing-intern', 'Bianca Torres'), await makeAccount()];
  const [hrToken, otherToken, strangerToken] = await Promise.all([hr, other, stranger].map(idToken));

  expect(await commitAs(hrToken, [['/isys_shared/roster', roster(hr)], ['/isys_shared/onboard', onboard(hr)]])).toBe(200);
  expect(await commitAs(otherToken, [['/isys_shared/progress', progress(other)]])).toBe(200);

  expect(await asMember(otherToken, '/isys_shared/roster')).toBe(200);
  expect(await asMember(otherToken, '/isys_shared/onboard')).toBe(403);
  expect(await asMember(hrToken, '/isys_shared/onboard')).toBe(200);

  for (const id of ['roster', 'onboard', 'progress']) expect(await asMember(strangerToken, `/isys_shared/${id}`)).toBe(403);

  const refused: [string, string, Record<string, FirestoreValue>][] = [
    [otherToken, 'roster', roster(other)], [otherToken, 'onboard', onboard(other)], [strangerToken, 'progress', progress(stranger)],
    // In someone else's name, with something else in it, under another name, or not a day.
    [hrToken, 'roster', roster(other)], [hrToken, 'roster', roster(hr, { papers: words('NBI clearance') })], [hrToken, 'onboard', onboard(hr, { reason: words('x') })],
    [hrToken, 'notes', roster(hr)], [otherToken, 'progress', progress(other, { date: words('today') })], [otherToken, 'progress', progress(other, { present: whole(-1) })],
  ];

  for (const [token, id, fields] of refused) expect(await commitAs(token, [[`/isys_shared/${id}`, fields]])).toBe(403);
  expect(await deleteAsMember(hrToken, '/isys_shared/roster')).toBe(403);
});

test('an approved letter\'s days are told with it, by whoever approves it, and never more than who and when', async () => {
  const [hr, bianca, other] = [await makeAccount('hr-intern', 'Liza Bautista'), await makeAccount('marketing-intern', 'Bianca Torres'), await makeAccount('staff', 'Ana Cruz')];
  const [hrToken, biancaToken, otherToken] = await Promise.all([hr, bianca, other].map(idToken));
  const no = 'EL-2026-0001';
  const letter = (status: string, more: Record<string, FirestoreValue> = {}) => ({ pos: whole(0), body: words(`{"no":"${no}","reason":"as I am ill"}`), status: words(status), uid: words(bianca.uid), uids: list([words(bianca.uid)]), ...more });
  const days = (more: Record<string, FirestoreValue> = {}) => ({ no: words(no), names: list([words('Bianca Torres')]), uids: list([words(bianca.uid)]), from: words('2026-11-05'), to: words('2026-11-05'), ...more });
  const decision = map({ by: words('Liza Bautista'), uid: words(hr.uid), at: words('2026-11-02 10:00') });

  expect(await commitAs(biancaToken, [[`/el/${no}`, letter('For Review')]])).toBe(200);
  // Not before it is approved, and not by the one who asks.
  expect(await commitAs(hrToken, [[`/excused/${no}`, days()]])).toBe(403);
  expect(await commitAs(biancaToken, [[`/excused/${no}`, days()]])).toBe(403);
  // With the reason in it, or for someone who is not on the letter, the approval itself is refused with it.
  expect(await commitAs(hrToken, [[`/el/${no}`, letter('Approved', { decision })], [`/excused/${no}`, days({ reason: words('ill') })]])).toBe(403);
  expect(await commitAs(hrToken, [[`/el/${no}`, letter('Approved', { decision })], [`/excused/${no}`, days({ uids: list([words(other.uid)]) })]])).toBe(403);
  expect(await field('el', no, 'status')).toBe('For Review');

  expect(await commitAs(hrToken, [[`/el/${no}`, letter('Approved', { decision })], [`/excused/${no}`, days()]])).toBe(200);
  // Every member hears who and when; the letter stays between the people on it and HR.
  expect(await asMember(otherToken, `/excused/${no}`)).toBe(200);
  expect(await asMember(otherToken, `/el/${no}`)).toBe(403);
  expect(await deleteAsMember(hrToken, `/excused/${no}`)).toBe(403);
});
