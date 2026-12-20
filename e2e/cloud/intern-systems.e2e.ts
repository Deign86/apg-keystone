import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import {
  asAnyone,
  asMember,
  bytes,
  commitAs,
  deleteAsMember,
  emptyCloud,
  field,
  flag,
  idToken,
  list,
  makeAccount,
  savedAfterAs,
  setAs,
  time,
  whole,
  wholeField,
  words,
  type Account,
  type FirestoreValue,
} from './emulators';

// APG Intern Systems (Deign86/apg-onboarding-system), the interns' systems as a desktop app (docs/adr/0070). Keystone
// does not write its records: the app does, with the Firebase SDK, signed in as a Keystone member. Its Daily Progress
// records are a head and the parts of each version's text under isys_progress. These tests ask firestore.rules what
// that app is allowed: a member saves a version as themselves and removes the parts it replaced; nobody removes the
// head or writes another member's name on it; and someone who is not a member reads and writes nothing.

test.beforeEach(async () => {
  await emptyCloud();
});

/** The head of version `version` in `parts` parts, saved by `by`, as the app writes it (client/src/progress/services/firebaseBackend.ts). */
const head = (by: Account, version: number, parts = 1, over: Record<string, FirestoreValue> = {}) => ({
  version: whole(version),
  savedAt: words('2026-12-14T02:00:00.000Z'),
  savedBy: words('Ana Cruz'),
  uid: words(by.uid),
  parts: whole(parts),
  ...over,
});

const part = (text: string) => ({ text: words(text) });

test('a member saves the Daily Progress records, another member opens them and saves the next version', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const other = await makeAccount('staff', 'Ben Santos');
  const hrToken = await idToken(hr);
  const otherToken = await idToken(other);

  // The first version, as one transaction: its part and the head.
  expect(await commitAs(hrToken, [['/isys_progress/v1p0', part('{"schemaVersion":1')], ['/isys_progress/head', head(hr, 1)]])).toBe(200);
  expect(await field('isys_progress', 'v1p0', 'text')).toBe('{"schemaVersion":1');

  // Another computer reads them and saves version 2 in two parts, then removes version 1's part.
  expect(await asMember(otherToken, '/isys_progress/head')).toBe(200);
  expect(await asMember(otherToken, '/isys_progress/v1p0')).toBe(200);
  expect(
    await commitAs(otherToken, [
      ['/isys_progress/v2p0', part('{"schemaVersion":1,')],
      ['/isys_progress/v2p1', part('"data":{}}')],
      ['/isys_progress/head', head(other, 2, 2, { savedBy: words('Ben Santos') })],
    ]),
  ).toBe(200);
  expect(await deleteAsMember(otherToken, '/isys_progress/v1p0')).toBe(200);
  expect(await field('isys_progress', 'head', 'savedBy')).toBe('Ben Santos');
});

test('nobody removes the head, saves it in another member\'s name, or writes anything else there', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hrToken = await idToken(hr);
  const ownerToken = await idToken(owner);

  expect(await commitAs(hrToken, [['/isys_progress/v1p0', part('{}')], ['/isys_progress/head', head(hr, 1)]])).toBe(200);

  expect(await deleteAsMember(hrToken, '/isys_progress/head')).toBe(403);
  expect(await deleteAsMember(ownerToken, '/isys_progress/head')).toBe(403);
  // A save naming another member's account.
  expect(await commitAs(ownerToken, [['/isys_progress/head', head(hr, 2)]])).toBe(403);
  // A head with a field the app does not write, or no parts.
  expect(await commitAs(hrToken, [['/isys_progress/head', head(hr, 2, 1, { note: words('x') })]])).toBe(403);
  expect(await commitAs(hrToken, [['/isys_progress/head', head(hr, 2, 0)]])).toBe(403);
  // A document that is neither the head nor a part.
  expect(await commitAs(hrToken, [['/isys_progress/notes', part('x')]])).toBe(403);
  expect(await field('isys_progress', 'head', 'uid')).toBe(hr.uid);
});

test('someone who is not a member reads and writes none of it', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const outsider = await makeAccount();
  const hrToken = await idToken(hr);
  const outsiderToken = await idToken(outsider);

  expect(await commitAs(hrToken, [['/isys_progress/v1p0', part('{}')], ['/isys_progress/head', head(hr, 1)]])).toBe(200);

  expect(await asMember(outsiderToken, '/isys_progress/head')).toBe(403);
  expect(await asMember(outsiderToken, '/isys_progress/v1p0')).toBe(403);
  expect(await commitAs(outsiderToken, [['/isys_progress/v2p0', part('{}')], ['/isys_progress/head', head(outsider, 2)]])).toBe(403);
  expect(await deleteAsMember(outsiderToken, '/isys_progress/v1p0')).toBe(403);
});

// Daily Progress also saves each task on its own, as it changes, under isys_progress_tasks (docs/adr/0074,
// client/src/progress/services/liveFirestore.ts): every field of it, only the fields that changed merged into what is
// there with the counts added, or that it was removed. Each save is stamped with the time the server took it, which
// every computer orders saves by and listens from, and with the member who saved it. Nothing removes one.

const TASK = '/isys_progress_tasks/task-1';

/** A task as the app saves it whole, by `by`; its `at` is left to the server (setAs). */
const task = (by: Account, name: string, over: Record<string, FirestoreValue> = {}) => ({
  id: words('task-1'),
  year: whole(2026),
  month: whole(12),
  day: whole(18),
  date: words('2026-12-18'),
  assignedPerson: words('Juan Dela Cruz'),
  employeeNo: words('APG-2026-001'),
  task: words('Listing checks'),
  time: words('9:00 AM - 12:00 PM'),
  inquiriesCount: whole(3),
  listingsCount: whole(12),
  status: words('In progress'),
  details: list([words('Checked the new listings')]),
  by: words(name),
  uid: words(by.uid),
  ...over,
});

test('a member saves a task with the server\'s time, another member changes one field of it, and each hears of the other\'s save', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const other = await makeAccount('staff', 'Ben Santos');
  const hrToken = await idToken(hr);
  const otherToken = await idToken(other);
  const before = new Date(Date.now() - 60_000);

  expect(await setAs(hrToken, TASK, task(hr, 'Ana Cruz'))).toBe(200);
  // The other computer, listening for the tasks saved after a time, hears of it.
  expect(await savedAfterAs(otherToken, 'isys_progress_tasks', before)).toEqual({ status: 200, ids: ['task-1'] });
  expect(await savedAfterAs(otherToken, 'isys_progress_tasks', new Date(Date.now() + 3_600_000))).toEqual({ status: 200, ids: [] });

  // It changes the status and adds two listings, as itself; the fields it did not send stay.
  const change = { id: words('task-1'), status: words('Completed'), by: words('Ben Santos'), uid: words(other.uid) };
  expect(await setAs(otherToken, TASK, change, { merge: true, counts: { listingsCount: 2 } })).toBe(200);
  expect(await field('isys_progress_tasks', 'task-1', 'status')).toBe('Completed');
  expect(await field('isys_progress_tasks', 'task-1', 'task')).toBe('Listing checks');
  expect(await wholeField('isys_progress_tasks', 'task-1', 'listingsCount')).toBe(14);
  expect(await field('isys_progress_tasks', 'task-1', 'by')).toBe('Ben Santos');
  expect(await field('isys_progress_tasks', 'task-1', 'uid')).toBe(other.uid);
  expect(await savedAfterAs(hrToken, 'isys_progress_tasks', before)).toEqual({ status: 200, ids: ['task-1'] });

  // A removed task is saved as removed, never deleted.
  expect(await setAs(hrToken, TASK, { id: words('task-1'), removed: flag(true), by: words('Ana Cruz'), uid: words(hr.uid) })).toBe(200);
  expect(await field('isys_progress_tasks', 'task-1', 'by')).toBe('Ana Cruz');
});

test('a task saved with the computer\'s time, another member\'s account, a field the app does not write or removed: false is refused, and none is deleted', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const other = await makeAccount('staff', 'Ben Santos');
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hrToken = await idToken(hr);
  const ownerToken = await idToken(owner);

  // A time the computer gives, even its own now, is not the time the server took the save.
  expect(await setAs(hrToken, TASK, task(hr, 'Ana Cruz', { at: time(new Date()) }))).toBe(403);
  expect(await setAs(hrToken, TASK, task(other, 'Ben Santos'))).toBe(403);
  expect(await setAs(hrToken, TASK, task(hr, 'Ana Cruz', { note: words('x') }))).toBe(403);
  expect(await setAs(hrToken, TASK, task(hr, 'Ana Cruz', { removed: flag(false) }))).toBe(403);
  // A save that says neither which task nor who saved it.
  expect(await setAs(hrToken, TASK, task(hr, 'Ana Cruz', { id: words('') }))).toBe(403);
  expect(await setAs(hrToken, TASK, { id: words('task-1'), status: words('Completed'), uid: words(hr.uid) }, { merge: true })).toBe(403);
  expect(await field('isys_progress_tasks', 'task-1', 'id')).toBeNull();

  expect(await setAs(hrToken, TASK, task(hr, 'Ana Cruz'))).toBe(200);
  // Changing one field of it in another member's name, or with the computer's time.
  expect(await setAs(hrToken, TASK, { id: words('task-1'), status: words('Blocked'), by: words('Ben Santos'), uid: words(other.uid) }, { merge: true })).toBe(403);
  expect(await setAs(hrToken, TASK, { id: words('task-1'), status: words('Blocked'), at: time(new Date()), by: words('Ana Cruz'), uid: words(hr.uid) }, { merge: true })).toBe(403);

  expect(await deleteAsMember(hrToken, TASK)).toBe(403);
  expect(await deleteAsMember(ownerToken, TASK)).toBe(403);
  expect(await field('isys_progress_tasks', 'task-1', 'status')).toBe('In progress');
});

test('someone who is not a member, or not signed in, reads and saves no task', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const outsider = await makeAccount();
  const hrToken = await idToken(hr);
  const outsiderToken = await idToken(outsider);
  const before = new Date(Date.now() - 60_000);

  expect(await setAs(hrToken, TASK, task(hr, 'Ana Cruz'))).toBe(200);

  expect(await asAnyone(TASK, undefined, outsiderToken)).toBe(403);
  expect(await asAnyone(TASK)).toBe(403);
  expect((await savedAfterAs(outsiderToken, 'isys_progress_tasks', before)).status).toBe(403);
  expect((await savedAfterAs(undefined, 'isys_progress_tasks', before)).status).toBe(403);

  expect(await setAs(outsiderToken, TASK, task(outsider, 'Someone'))).toBe(403);
  expect(await setAs(undefined, '/isys_progress_tasks/task-2', task(hr, 'Ana Cruz', { id: words('task-2') }))).toBe(403);
  expect(await setAs(outsiderToken, TASK, { id: words('task-1'), status: words('Blocked'), by: words('Someone'), uid: words(outsider.uid) }, { merge: true })).toBe(403);
  expect(await deleteAsMember(outsiderToken, TASK)).toBe(403);
  expect(await field('isys_progress_tasks', 'task-1', 'status')).toBe('In progress');
});

// APG Onboard and APG Certify in the same app keep each one's SQLite file the same way, under isys_onboard and
// isys_certify, with each part as bytes (docs/adr/0071, client/src/desktop/server/system.ts).

const database = (bytesOf: string) => ({ data: bytes(new TextEncoder().encode(bytesOf)) });

for (const collection of ['isys_onboard', 'isys_certify']) {
  test(`a member saves ${collection} as bytes; nobody removes its head, writes text there, or reads it unless a member`, async () => {
    const hr = await makeAccount('staff', 'Ana Cruz');
    const other = await makeAccount('staff', 'Ben Santos');
    const outsider = await makeAccount();
    const hrToken = await idToken(hr);
    const otherToken = await idToken(other);
    const outsiderToken = await idToken(outsider);

    expect(await commitAs(hrToken, [[`/${collection}/v1p0`, database('SQLite format 3')], [`/${collection}/head`, head(hr, 1)]])).toBe(200);
    expect(await asMember(otherToken, `/${collection}/v1p0`)).toBe(200);
    expect(
      await commitAs(otherToken, [
        [`/${collection}/v2p0`, database('SQLite')],
        [`/${collection}/v2p1`, database(' format 3')],
        [`/${collection}/head`, head(other, 2, 2, { savedBy: words('Ben Santos') })],
      ]),
    ).toBe(200);
    expect(await deleteAsMember(otherToken, `/${collection}/v1p0`)).toBe(200);

    expect(await deleteAsMember(hrToken, `/${collection}/head`)).toBe(403);
    // A part as text, as Daily Progress keeps its own, or a head in another member's name.
    expect(await commitAs(hrToken, [[`/${collection}/v3p0`, part('SQLite format 3')]])).toBe(403);
    expect(await commitAs(hrToken, [[`/${collection}/head`, head(other, 3)]])).toBe(403);

    expect(await asMember(outsiderToken, `/${collection}/head`)).toBe(403);
    expect(await commitAs(outsiderToken, [[`/${collection}/v3p0`, database('x')]])).toBe(403);
    expect(await field(collection, 'head', 'savedBy')).toBe('Ben Santos');
  });
}
