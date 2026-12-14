import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { asMember, commitAs, deleteAsMember, emptyCloud, field, idToken, makeAccount, whole, words, type Account, type FirestoreValue } from './emulators';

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
