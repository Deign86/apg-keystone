import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import {
  asAnyone,
  asMember,
  commitAs,
  deleteAsMember,
  emptyCloud,
  emptyFiles,
  fileAs,
  filesInCloud,
  idToken,
  list,
  makeAccount,
  map,
  time,
  words,
  type FirestoreValue,
} from './emulators';

// An intern's link to APG Onboard in APG Intern Systems (docs/adr/0071). HR's app publishes what the link shows under
// isys_links/<token>; the link page on Keystone's Firebase Hosting, signed in as nobody, reads it and adds the intern's
// requests to its inbox, with their files under intake/<token> in Storage. These tests ask firestore.rules and
// storage.rules what each side is allowed: the link's holder reads only that link, only while it is open, and never
// reads back what was sent; members publish, take in and remove.

test.beforeEach(async () => {
  await emptyCloud();
  await emptyFiles();
});

const TOKEN = 'k3x9Q2mZ7pLr4Tn8Vw1yBc5D';
const DAY = 24 * 60 * 60 * 1000;

/** What HR's app publishes for a link (client/src/desktop/onboard/links.ts), open for `days` more days (negative: closed). */
const link = (days: number, over: Record<string, FirestoreValue> = {}) => ({
  view: words('{"intern":{"name":"Juan Dela Cruz"},"requirements":[]}'),
  expiresAt: time(new Date(Date.now() + days * DAY)),
  updatedAt: time(new Date()),
  ...over,
});

/** A request the link page adds (client/src/link/backend.ts), for `token`. */
const request = (token = TOKEN, over: Record<string, FirestoreValue> = {}) => ({
  kind: words('file'),
  path: words(`/submit/${token}/requirements/medical_certificate/file`),
  body: words('{}'),
  files: list([map({ field: words('file'), name: words('medical.pdf'), type: words('application/pdf'), path: words(`keystone/apg/intake/${token}/AbCdEfGhIjKlMnOpQrSt-0.pdf`) })]),
  ...over,
});

const PDF = new TextEncoder().encode('%PDF-1.4\n%intern\n');

test('a member publishes a link; whoever holds it reads it while it is open, and no other link', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const hrToken = await idToken(hr);

  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(7)]])).toBe(200);
  expect(await commitAs(hrToken, [['/isys_links/someone-elses-link-token', link(7)]])).toBe(200);

  expect(await asAnyone(`/isys_links/${TOKEN}`)).toBe(200);
  // A link that is not there answers as refused, not as missing, so trying tokens tells nobody which exist.
  expect(await asAnyone('/isys_links/notALinkAnyoneWasGiven1')).toBe(403);
  // Listing the links, or reading HR's other records.
  expect(await asAnyone('/isys_links')).toBe(403);
  expect(await asAnyone('/isys_onboard/head')).toBe(403);

  // Once it expires, its holder reads nothing; members still do.
  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(-1)]])).toBe(200);
  expect(await asAnyone(`/isys_links/${TOKEN}`)).toBe(403);
  expect(await asMember(hrToken, `/isys_links/${TOKEN}`)).toBe(200);
  expect(await deleteAsMember(hrToken, `/isys_links/${TOKEN}`)).toBe(200);
});

test('only a member publishes a link, as the app writes it', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const outsider = await makeAccount();
  const hrToken = await idToken(hr);

  expect(await commitAs(await idToken(outsider), [[`/isys_links/${TOKEN}`, link(7)]])).toBe(403);
  expect(await asAnyone(`/isys_links/${TOKEN}`, link(7))).toBe(403);
  // A field the app does not write, a token too short to be one, or an expiry that is not a time.
  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(7, { note: words('x') })]])).toBe(403);
  expect(await commitAs(hrToken, [['/isys_links/short', link(7)]])).toBe(403);
  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(7, { expiresAt: words('2099-01-01') })]])).toBe(403);
  // What it took in and refused.
  expect(
    await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(7, { received: list([words('AbCdEfGhIjKlMnOpQrSt')]), refused: map({ x: words('That file is too large.') }) })]]),
  ).toBe(200);
});

test('the holder of an open link sends a request and its file, never reads them back, and members take them in', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const outsider = await makeAccount();
  const hrToken = await idToken(hr);
  const outsiderToken = await idToken(outsider);
  const file = `keystone/apg/intake/${TOKEN}/AbCdEfGhIjKlMnOpQrSt-0.pdf`;

  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(7)]])).toBe(200);

  expect(await fileAs('', file, { type: 'application/pdf', bytes: PDF })).toBe(200);
  expect(await asAnyone(`/isys_links/${TOKEN}/inbox/AbCdEfGhIjKlMnOpQrSt`, request())).toBe(200);

  // The sender reads back neither, and nobody else who is not a member does.
  expect(await asAnyone(`/isys_links/${TOKEN}/inbox/AbCdEfGhIjKlMnOpQrSt`)).toBe(403);
  expect(await fileAs('', file)).toBe(403);
  expect(await fileAs(outsiderToken, file)).toBe(403);
  // Nor writes over what was sent.
  expect(await fileAs('', file, { type: 'application/pdf', bytes: PDF })).toBe(403);

  // HR's app reads both, then removes them once taken in.
  expect(await asMember(hrToken, `/isys_links/${TOKEN}/inbox/AbCdEfGhIjKlMnOpQrSt`)).toBe(200);
  expect(await fileAs(hrToken, file)).toBe(200);
  expect(await deleteAsMember(hrToken, `/isys_links/${TOKEN}/inbox/AbCdEfGhIjKlMnOpQrSt`)).toBe(200);
  expect(await filesInCloud(`keystone/apg/intake/${TOKEN}/`)).toEqual([file]);
});

test('nothing is sent on a closed link, to another link, or as something Onboard does not take', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const hrToken = await idToken(hr);
  const inbox = `/isys_links/${TOKEN}/inbox`;

  // No link at all.
  expect(await asAnyone(`${inbox}/AbCdEfGhIjKlMnOpQrS1`, request())).toBe(403);
  expect(await fileAs('', `keystone/apg/intake/${TOKEN}/AbCdEfGhIjKlMnOpQrS1-0.pdf`, { type: 'application/pdf', bytes: PDF })).toBe(403);

  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(7)]])).toBe(200);
  // A request addressed to another link's token, of a kind Onboard has no route for, or with too many files.
  expect(await asAnyone(`${inbox}/AbCdEfGhIjKlMnOpQrS2`, request('someone-elses-link-token'))).toBe(403);
  expect(await asAnyone(`${inbox}/AbCdEfGhIjKlMnOpQrS3`, request(TOKEN, { kind: words('approve') }))).toBe(403);
  expect(await asAnyone(`${inbox}/AbCdEfGhIjKlMnOpQrS4`, request(TOKEN, { files: list(Array.from({ length: 11 }, () => words('x'))) }))).toBe(403);
  // A file that is not a PDF or a picture, or not named as the page names one.
  expect(await fileAs('', `keystone/apg/intake/${TOKEN}/AbCdEfGhIjKlMnOpQrS5-0.html`, { type: 'text/html', bytes: PDF })).toBe(403);
  expect(await fileAs('', `keystone/apg/intake/${TOKEN}/medical.pdf`, { type: 'application/pdf', bytes: PDF })).toBe(403);

  // Once it expires.
  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(-1)]])).toBe(200);
  expect(await asAnyone(`${inbox}/AbCdEfGhIjKlMnOpQrS6`, request())).toBe(403);
  expect(await fileAs('', `keystone/apg/intake/${TOKEN}/AbCdEfGhIjKlMnOpQrS6-0.pdf`, { type: 'application/pdf', bytes: PDF })).toBe(403);
});
