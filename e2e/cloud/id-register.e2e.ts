import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import {
  asMember, commitAs, createAsMember, deleteAsMember, emptyCloud, field, flag, idToken, internsAs, list, makeAccount, map, setDevice, whole, words,
  type Account, type FirestoreValue,
} from './emulators';

// The register of issued employee IDs (docs/adr/0025, 0078). The Alpha Premier ID Maker (apg-id-creator) writes it, not
// Keystone, over Firestore's REST API, signed in as a Keystone member. These tests ask firestore.rules what that app is
// allowed: a member adds an ID under its own number, as themselves, and never the same number twice; edits or removes
// one; puts a replacement under the card it replaces; and someone who is not a member reads and writes nothing.

test.beforeEach(async () => {
  await emptyCloud();
});

/**
 * Whether a create was turned away because the number already has a document. Firestore answers 409 (already there)
 * when it looks before asking the rules and 403 when the rules, which allow no update, answer first; either way
 * nothing was written, and the ID Maker treats both the same.
 */
const taken = (status: number) => status === 409 || status === 403;

/** An issued ID as the ID Maker sends it (apg-id-creator, windows/IdMaker.Core/Register.cs › Document). */
const issued = (by: Account, over: Record<string, FirestoreValue> = {}) => ({
  id: words('APG-2026-124'),
  year: whole(2026),
  seq: whole(124),
  name: words('Ana Reyes'),
  title: words('HR Associate'),
  issuedAt: words('2026-11-17T01:30:00.000Z'),
  replacement: flag(false),
  last: words('Reyes'),
  first: words('Ana'),
  middle: words(''),
  suffix: words(''),
  role1: words('HR Associate'),
  role2: words(''),
  by: words(by.uid),
  byEmail: words(by.email),
  ...over,
});

test('a member issues an ID under its own number, and the same number cannot be issued again', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const other = await makeAccount('staff', 'Ben Santos');
  const hrToken = await idToken(hr);
  const otherToken = await idToken(other);

  expect(await createAsMember(hrToken, '/idreg', 'APG-2026-124', issued(hr))).toBe(200);
  expect(await field('idreg', 'APG-2026-124', 'name')).toBe('Ana Reyes');
  expect(await field('idreg', 'APG-2026-124', 'by')).toBe(hr.uid);

  // Every member reads it: that is the duplicate check.
  expect(await asMember(otherToken, '/idreg/APG-2026-124')).toBe(200);
  expect(await asMember(otherToken, '/idreg')).toBe(200);

  // Another computer issuing the same number is refused, and the first card stands.
  expect(taken(await createAsMember(otherToken, '/idreg', 'APG-2026-124', issued(other, { name: words('Ben Cruz') })))).toBe(true);
  expect(taken(await createAsMember(hrToken, '/idreg', 'APG-2026-124', issued(hr)))).toBe(true);
  expect(await field('idreg', 'APG-2026-124', 'name')).toBe('Ana Reyes');
});

test('a member edits an issued ID, signed as themselves, and who issued it stays', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const other = await makeAccount('staff', 'Ben Santos');
  const outsider = await makeAccount();
  const otherToken = await idToken(other);
  const card = '/idreg/APG-2026-124';
  const edited = (over: Record<string, FirestoreValue> = {}) => issued(hr, { name: words('Ana R. Cruz'), editedBy: words(other.uid), editedAt: words('2026-12-24T06:00:00.000Z'), ...over });

  expect(await createAsMember(await idToken(hr), '/idreg', 'APG-2026-124', issued(hr))).toBe(200);

  // Not without saying who edited it, in somebody else's name, under another number, or as if somebody else issued it.
  expect(await commitAs(otherToken, [[card, issued(hr, { name: words('Ana R. Cruz') })]])).toBe(403);
  expect(await commitAs(otherToken, [[card, edited({ editedBy: words(hr.uid) })]])).toBe(403);
  expect(await commitAs(otherToken, [[card, edited({ id: words('APG-2026-125') })]])).toBe(403);
  expect(await commitAs(otherToken, [[card, edited({ by: words(other.uid) })]])).toBe(403);
  expect(await commitAs(otherToken, [[card, edited({ name: words('') })]])).toBe(403);
  expect(await commitAs(await idToken(outsider), [[card, edited({ editedBy: words(outsider.uid) })]])).toBe(403);
  expect(await field('idreg', 'APG-2026-124', 'name')).toBe('Ana Reyes');

  expect(await commitAs(otherToken, [[card, edited()]])).toBe(200);
  expect(await field('idreg', 'APG-2026-124', 'name')).toBe('Ana R. Cruz');
  expect(await field('idreg', 'APG-2026-124', 'by')).toBe(hr.uid);
});

test('what an ID said before each edit stays with it: an edit adds its own entry, and changes no earlier one', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const other = await makeAccount('staff', 'Ben Santos');
  const token = await idToken(other);
  const card = '/idreg/APG-2026-124';
  const entry = (by: Account, at: string, was: string, now: string): FirestoreValue => map({ at: words(at), by: words(by.uid), was: map({ name: words(was) }), now: map({ name: words(now) }) });
  const edited = (name: string, at: string, over: Record<string, FirestoreValue> = {}) => issued(hr, { name: words(name), editedBy: words(other.uid), editedAt: words(at), ...over });
  const [one, two] = ['2026-12-25T06:00:00.000Z', '2026-12-25T07:00:00.000Z'];
  const first = entry(other, one, 'Ana Reyes', 'Ana Cruz');
  const second = entry(other, two, 'Ana Cruz', 'Ana Santos');

  expect(await createAsMember(await idToken(hr), '/idreg', 'APG-2026-124', issued(hr))).toBe(200);
  // Not in somebody else's name, at another time, two at once, or as anything but a list.
  expect(await commitAs(token, [[card, edited('Ana Cruz', one, { edits: list([entry(hr, one, 'Ana Reyes', 'Ana Cruz')]) })]])).toBe(403);
  expect(await commitAs(token, [[card, edited('Ana Cruz', one, { edits: list([entry(other, two, 'Ana Reyes', 'Ana Cruz')]) })]])).toBe(403);
  expect(await commitAs(token, [[card, edited('Ana Cruz', one, { edits: list([first, first]) })]])).toBe(403);
  expect(await commitAs(token, [[card, edited('Ana Cruz', one, { edits: words('none') })]])).toBe(403);
  expect(await commitAs(token, [[card, edited('Ana Cruz', one, { edits: list([first]) })]])).toBe(200);

  // The next edit keeps the first entry as it was. An ID Maker from before this (2.2.0) sends the list back as it found it.
  expect(await commitAs(token, [[card, edited('Ana Santos', two)]])).toBe(403);
  expect(await commitAs(token, [[card, edited('Ana Santos', two, { edits: list([second]) })]])).toBe(403);
  expect(await commitAs(token, [[card, edited('Ana Santos', two, { edits: list([entry(other, one, 'Somebody', 'Ana Cruz'), second]) })]])).toBe(403);
  expect(await commitAs(token, [[card, edited('Ana Santos', two, { edits: list([first, second]) })]])).toBe(200);
  expect(await commitAs(token, [[card, edited('Ana Lim', '2026-12-25T08:00:00.000Z', { edits: list([first, second]) })]])).toBe(200);
});

test('a member removes an issued ID, and its number can be given again; someone who is not a member cannot', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const outsider = await makeAccount();
  const token = await idToken(hr);

  expect(await createAsMember(token, '/idreg', 'APG-2026-124', issued(hr))).toBe(200);
  expect(await deleteAsMember(await idToken(outsider), '/idreg/APG-2026-124')).toBe(403);
  expect(await deleteAsMember(token, '/idreg/APG-2026-124')).toBe(200);
  expect(await createAsMember(token, '/idreg', 'APG-2026-124', issued(hr, { name: words('Ben Cruz') }))).toBe(200);
});

test('an ID is refused unless it is named by its own number and signed by whoever is asking', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const other = await makeAccount('staff', 'Ben Santos');
  const token = await idToken(hr);

  // Under a number that is not its own, or not an employee number at all.
  expect(await createAsMember(token, '/idreg', 'APG-2026-125', issued(hr))).toBe(403);
  expect(await createAsMember(token, '/idreg', 'whatever', issued(hr, { id: words('whatever') }))).toBe(403);
  // In somebody else's name.
  expect(await createAsMember(token, '/idreg', 'APG-2026-124', issued(other))).toBe(403);
  // Without a name, with the number as text, or carrying something the register does not hold (a photograph, say).
  expect(await createAsMember(token, '/idreg', 'APG-2026-124', issued(hr, { name: words('') }))).toBe(403);
  expect(await createAsMember(token, '/idreg', 'APG-2026-124', issued(hr, { seq: words('124') }))).toBe(403);
  expect(await createAsMember(token, '/idreg', 'APG-2026-124', issued(hr, { photo: words('data:image/png;base64,AAAA') }))).toBe(403);

  // And as it should be, it is taken.
  expect(await createAsMember(token, '/idreg', 'APG-2026-124', issued(hr))).toBe(200);
});

test('an ID says whether it is for an intern, an employee or a partner, or says nothing, and nothing else', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const token = await idToken(hr);
  const numbered = (seq: number) => ({ id: words(`APG-2026-${seq}`), seq: whole(seq) });

  // The ID Maker asks who each ID is for since v2.0.4; the attendance tracker takes interns, and only interns, from it.
  expect(await createAsMember(token, '/idreg', 'APG-2026-201', issued(hr, { ...numbered(201), kind: words('intern') }))).toBe(200);
  expect(await createAsMember(token, '/idreg', 'APG-2026-202', issued(hr, { ...numbered(202), kind: words('employee') }))).toBe(200);
  // A partner is neither, such as a virtual office client (the ID Maker 2.5.0).
  expect(await createAsMember(token, '/idreg', 'APG-2026-9001', issued(hr, { ...numbered(9001), kind: words('partner') }))).toBe(200);
  expect(await field('idreg', 'APG-2026-9001', 'kind')).toBe('partner');
  expect(await field('idreg', 'APG-2026-201', 'kind')).toBe('intern');

  // An ID Maker from before it asked sends none, and is still taken.
  expect(await createAsMember(token, '/idreg', 'APG-2026-203', issued(hr, numbered(203)))).toBe(200);
  expect(await field('idreg', 'APG-2026-203', 'kind')).toBe(null);

  // Anything else is refused: another word, a different case, or not text.
  expect(await createAsMember(token, '/idreg', 'APG-2026-204', issued(hr, { ...numbered(204), kind: words('contractor') }))).toBe(403);
  expect(await createAsMember(token, '/idreg', 'APG-2026-204', issued(hr, { ...numbered(204), kind: words('Intern') }))).toBe(403);
  expect(await createAsMember(token, '/idreg', 'APG-2026-204', issued(hr, { ...numbered(204), kind: flag(true) }))).toBe(403);
  expect(await createAsMember(token, '/idreg', 'APG-2026-204', issued(hr, { ...numbered(204), kind: words('') }))).toBe(403);
});

test('a replacement is recorded under the card it replaces, which stays as it was', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const token = await idToken(hr);
  const again = issued(hr, { issuedAt: words('2026-12-01T02:00:00.000Z'), replacement: flag(true) });

  expect(await createAsMember(token, '/idreg', 'APG-2026-124', issued(hr))).toBe(200);
  expect(taken(await createAsMember(token, '/idreg', 'APG-2026-124', again))).toBe(true);
  expect(await createAsMember(token, '/idreg/APG-2026-124/replacements', '20261201T020000000Z', again)).toBe(200);
  expect(await field('idreg', 'APG-2026-124', 'issuedAt')).toBe('2026-11-17T01:30:00.000Z');

  // Only a replacement goes there, under its own number.
  expect(await createAsMember(token, '/idreg/APG-2026-124/replacements', '20261202T020000000Z', issued(hr))).toBe(403);
  expect(await createAsMember(token, '/idreg/APG-2026-999/replacements', '20261201T020000000Z', again)).toBe(403);
  expect(await asMember(token, '/idreg/APG-2026-124/replacements/20261201T020000000Z', { name: 'Someone Else' })).toBe(403);
  expect(await deleteAsMember(token, '/idreg/APG-2026-124/replacements/20261201T020000000Z')).toBe(200);
});

test('someone who is not a member reads and writes nothing in the register', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const outsider = await makeAccount();
  const outsiderToken = await idToken(outsider);

  expect(await createAsMember(await idToken(hr), '/idreg', 'APG-2026-124', issued(hr))).toBe(200);

  expect(await asMember(outsiderToken, '/idreg/APG-2026-124')).toBe(403);
  expect(await asMember(outsiderToken, '/idreg')).toBe(403);
  expect(await createAsMember(outsiderToken, '/idreg', 'APG-2026-125', issued(outsider, { id: words('APG-2026-125'), seq: whole(125) }))).toBe(403);
});

// A kiosk's device account (docs/adr/0026): the attendance tracker signs in as one to take new interns from the
// register. It asks two things, how many interns there are and which, and is allowed nothing else.
test('a kiosk device reads the register, counts and lists its interns, and can do nothing else', async () => {
  const owner = await makeAccount('owner');
  const hr = await makeAccount('staff', 'Ana Cruz');
  const kiosk = await makeAccount();
  const hrToken = await idToken(hr);
  const kioskToken = await idToken(kiosk);

  const card = (seq: number, over: Record<string, FirestoreValue> = {}) =>
    issued(hr, { id: words(`APG-2026-${seq}`), seq: whole(seq), ...over });

  expect(await createAsMember(hrToken, '/idreg', 'APG-2026-124', card(124))).toBe(200);
  expect(await createAsMember(hrToken, '/idreg', 'APG-2026-126', card(126, { kind: words('intern') }))).toBe(200);
  expect(await createAsMember(hrToken, '/idreg', 'APG-2026-127', card(127, { kind: words('employee') }))).toBe(200);
  expect(await createAsMember(hrToken, '/idreg', 'APG-2026-128', card(128, { kind: words('intern') }))).toBe(200);

  // An account nobody listed as a device is an outsider.
  expect(await internsAs(kioskToken)).toEqual({ count: 403, counted: null, list: 403, numbers: [] });

  await setDevice(kiosk.uid, 'Attendance kiosk');
  const seen = await internsAs(kioskToken);
  expect(seen.count).toBe(200);
  expect(seen.counted).toBe(2);
  expect(seen.list).toBe(200);
  expect(seen.numbers.sort()).toEqual(['APG-2026-126', 'APG-2026-128']);
  expect(await asMember(kioskToken, '/idreg/APG-2026-126')).toBe(200);
  expect(await asMember(kioskToken, `/devices/${kiosk.uid}`)).toBe(200);

  // It writes nothing: no card, no change, no removal, not even its own listing.
  expect(await createAsMember(kioskToken, '/idreg', 'APG-2026-129', issued(kiosk, { id: words('APG-2026-129'), seq: whole(129) }))).toBe(403);
  expect(await asMember(kioskToken, '/idreg/APG-2026-126', { name: 'Someone Else' })).toBe(403);
  expect(await deleteAsMember(kioskToken, '/idreg/APG-2026-126')).toBe(403);
  expect(await createAsMember(kioskToken, '/devices', 'another', { name: words('Another kiosk') })).toBe(403);
  expect(await deleteAsMember(kioskToken, `/devices/${kiosk.uid}`)).toBe(403);

  // It is not a member: Keystone's records, its members and other devices are closed to it.
  expect(await asMember(kioskToken, '')).toBe(403);
  expect(await asMember(kioskToken, '/members')).toBe(403);
  expect(await asMember(kioskToken, `/members/${hr.uid}`)).toBe(403);
  expect(await asMember(kioskToken, '/dir')).toBe(403);
  expect(await asMember(kioskToken, '/dir/0', { body: 'x' })).toBe(403);
  expect(await asMember(kioskToken, '/rf')).toBe(403);
  expect(await asMember(kioskToken, '/company/details')).toBe(403);
  expect(await asMember(kioskToken, '/devices')).toBe(403);
  expect(await asMember(kioskToken, '/idreg/APG-2026-124/replacements')).toBe(403);

  // Only an owner lists or removes a device; a staff member cannot make one, or see them.
  const ownerToken = await idToken(owner);
  expect(await createAsMember(hrToken, '/devices', hr.uid, { name: words('Mine') })).toBe(403);
  expect(await asMember(hrToken, '/devices')).toBe(403);
  expect(await createAsMember(ownerToken, '/devices', 'second-kiosk', { name: words('Second kiosk') })).toBe(200);
  expect(await createAsMember(ownerToken, '/devices', 'third-kiosk', { name: words('Third'), role: words('owner') })).toBe(403);
  expect(await asMember(ownerToken, '/devices')).toBe(200);

  // Removed from the list, the kiosk is an outsider again.
  expect(await deleteAsMember(ownerToken, `/devices/${kiosk.uid}`)).toBe(200);
  expect(await internsAs(kioskToken)).toEqual({ count: 403, counted: null, list: 403, numbers: [] });
  expect(await asMember(kioskToken, '/idreg/APG-2026-126')).toBe(403);
});
