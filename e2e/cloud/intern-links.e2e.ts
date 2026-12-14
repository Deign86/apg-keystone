import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import {
  asAnyone,
  asMember,
  commitAs,
  deleteAsMember,
  emailLinkToken,
  emptyCloud,
  emptyFiles,
  fileAs,
  filesInCloud,
  idToken,
  list,
  makeAccount,
  map,
  time,
  unverifiedToken,
  words,
  type FirestoreValue,
} from './emulators';

// An intern's link to APG Onboard in APG Intern Systems (docs/adr/0071). HR's app publishes what the link shows under
// isys_links/<token>, with the intern's email address. The link page on Keystone's Firebase Hosting signs the intern in
// with that address, from a link Firebase emails to it, then reads the document and adds the intern's requests to its
// inbox, with their files under intake/<token> in Storage. These tests ask firestore.rules and storage.rules what each
// side is allowed: having the link opens nothing; the intern, signed in with their verified address, reads only their
// link, only while it is open, and never reads back what they sent; members publish, take in and remove.

test.beforeEach(async () => {
  await emptyCloud();
  await emptyFiles();
});

const TOKEN = 'k3x9Q2mZ7pLr4Tn8Vw1yBc5D';
const EMAIL = 'juan.delacruz@example.com';
const DAY = 24 * 60 * 60 * 1000;

/** What HR's app publishes for a link (client/src/desktop/onboard/links.ts), open for `days` more days (negative: closed). */
const link = (days: number, over: Record<string, FirestoreValue> = {}) => ({
  view: words('{"firstName":"Juan","profile":{"email":"juan.delacruz@example.com"}}'),
  email: words(EMAIL),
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

test('having the link opens nothing: only the intern, signed in with the address on their record, reads it while it is open', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const hrToken = await idToken(hr);

  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(7)]])).toBe(200);
  expect(await commitAs(hrToken, [['/isys_links/someone-elses-link-token', link(7, { email: words('maria@example.com') })]])).toBe(200);

  // Not signed in, signed in with another address, or with this address but never verified (a password account anyone
  // could make for it).
  expect(await asAnyone(`/isys_links/${TOKEN}`)).toBe(403);
  expect(await asAnyone(`/isys_links/${TOKEN}`, undefined, await emailLinkToken('someone@example.com'))).toBe(403);
  expect(await asAnyone(`/isys_links/${TOKEN}`, undefined, await unverifiedToken('JUAN.delacruz@example.com'))).toBe(403);

  // The intern, from the sign-in link emailed to them, in whatever case they typed it.
  const intern = await emailLinkToken('Juan.DelaCruz@example.com');

  expect(await asAnyone(`/isys_links/${TOKEN}`, undefined, intern)).toBe(200);
  // Not another intern's link, not a token that names nothing, not the list, not HR's records.
  expect(await asAnyone('/isys_links/someone-elses-link-token', undefined, intern)).toBe(403);
  expect(await asAnyone('/isys_links/notALinkAnyoneWasGiven1', undefined, intern)).toBe(403);
  expect(await asAnyone('/isys_links', undefined, intern)).toBe(403);
  expect(await asAnyone('/isys_onboard/head', undefined, intern)).toBe(403);
  expect(await asAnyone('/members', undefined, intern)).toBe(403);

  // Once it expires, the intern reads nothing; members still do.
  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(-1)]])).toBe(200);
  expect(await asAnyone(`/isys_links/${TOKEN}`, undefined, intern)).toBe(403);
  expect(await asMember(hrToken, `/isys_links/${TOKEN}`)).toBe(200);
  expect(await deleteAsMember(hrToken, `/isys_links/${TOKEN}`)).toBe(200);
});

test('only a member publishes a link, as the app writes it, with the intern\'s address', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const outsider = await makeAccount();
  const hrToken = await idToken(hr);

  expect(await commitAs(await idToken(outsider), [[`/isys_links/${TOKEN}`, link(7)]])).toBe(403);
  expect(await commitAs(await emailLinkToken(EMAIL), [[`/isys_links/${TOKEN}`, link(30)]])).toBe(403);
  // A field the app does not write, a token too short to be one, an expiry that is not a time.
  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(7, { note: words('x') })]])).toBe(403);
  expect(await commitAs(hrToken, [['/isys_links/short', link(7)]])).toBe(403);
  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(7, { expiresAt: words('2099-01-01') })]])).toBe(403);
  // No address, one in capitals (the rules compare it in lower case), or one that is not an address.
  const { email: _, ...noEmail } = link(7);
  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, noEmail]])).toBe(403);
  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(7, { email: words('Juan@Example.com') })]])).toBe(403);
  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(7, { email: words('not an address') })]])).toBe(403);
  // What it took in and refused.
  expect(
    await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(7, { received: list([words('AbCdEfGhIjKlMnOpQrSt')]), refused: map({ x: words('That file is too large.') }) })]]),
  ).toBe(200);
});

test('the intern sends a request and its file, never reads them back, and members take them in', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const outsider = await makeAccount();
  const hrToken = await idToken(hr);
  const outsiderToken = await idToken(outsider);
  const file = `keystone/apg/intake/${TOKEN}/AbCdEfGhIjKlMnOpQrSt-0.pdf`;

  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(7)]])).toBe(200);

  const intern = await emailLinkToken(EMAIL);

  expect(await fileAs(intern, file, { type: 'application/pdf', bytes: PDF })).toBe(200);
  expect(await asAnyone(`/isys_links/${TOKEN}/inbox/AbCdEfGhIjKlMnOpQrSt`, request(), intern)).toBe(200);

  // The sender reads back neither, and nobody else who is not a member does.
  expect(await asAnyone(`/isys_links/${TOKEN}/inbox/AbCdEfGhIjKlMnOpQrSt`, undefined, intern)).toBe(403);
  expect(await fileAs(intern, file)).toBe(403);
  expect(await fileAs(outsiderToken, file)).toBe(403);
  // Nor writes over what was sent.
  expect(await fileAs(intern, file, { type: 'application/pdf', bytes: PDF })).toBe(403);

  // HR's app reads both, then removes them once taken in.
  expect(await asMember(hrToken, `/isys_links/${TOKEN}/inbox/AbCdEfGhIjKlMnOpQrSt`)).toBe(200);
  expect(await fileAs(hrToken, file)).toBe(200);
  expect(await deleteAsMember(hrToken, `/isys_links/${TOKEN}/inbox/AbCdEfGhIjKlMnOpQrSt`)).toBe(200);
  expect(await filesInCloud(`keystone/apg/intake/${TOKEN}/`)).toEqual([file]);
});

test('nothing is sent without signing in as the intern, on a closed link, to another link, or as something Onboard does not take', async () => {
  const hr = await makeAccount('staff', 'Ana Cruz');
  const hrToken = await idToken(hr);
  const inbox = `/isys_links/${TOKEN}/inbox`;
  const pdf = (n: number) => ({ path: `keystone/apg/intake/${TOKEN}/AbCdEfGhIjKlMnOpQrS${n}-0.pdf`, write: { type: 'application/pdf', bytes: PDF } });
  // Someone made a password account for the intern's address before the intern signed in; it was never verified.
  const unverified = await unverifiedToken(EMAIL);
  const intern = await emailLinkToken(EMAIL);

  // No link at all.
  expect(await asAnyone(`${inbox}/AbCdEfGhIjKlMnOpQrS1`, request(), intern)).toBe(403);
  expect(await fileAs(intern, pdf(1).path, pdf(1).write)).toBe(403);

  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(7)]])).toBe(200);

  // Holding the link but not signed in, signed in with another address, or with this one unverified.
  for (const who of ['', await emailLinkToken('someone@example.com'), unverified]) {
    expect(await asAnyone(`${inbox}/AbCdEfGhIjKlMnOpQrS2`, request(), who || undefined)).toBe(403);
    expect(await fileAs(who, pdf(2).path, pdf(2).write)).toBe(403);
  }

  // A member whose own address the link names: the link page is never for a member's account (it replaces the password
  // of the account it signs in).
  const member = await makeAccount('staff', 'Ben Santos');

  expect(await commitAs(hrToken, [['/isys_links/a-link-for-a-members-address', link(7, { email: words(member.email.toLowerCase()) })]])).toBe(200);

  const memberLinkToken = await emailLinkToken(member.email);
  const forMember = request('a-link-for-a-members-address');
  expect(await asAnyone('/isys_links/a-link-for-a-members-address/inbox/AbCdEfGhIjKlMnOpQrS7', forMember, memberLinkToken)).toBe(403);
  expect(await fileAs(memberLinkToken, 'keystone/apg/intake/a-link-for-a-members-address/AbCdEfGhIjKlMnOpQrS7-0.pdf', pdf(7).write)).toBe(403);

  // A request addressed to another link's token, of a kind Onboard has no route for, or with too many files.
  expect(await asAnyone(`${inbox}/AbCdEfGhIjKlMnOpQrS3`, request('someone-elses-link-token'), intern)).toBe(403);
  expect(await asAnyone(`${inbox}/AbCdEfGhIjKlMnOpQrS4`, request(TOKEN, { kind: words('approve') }), intern)).toBe(403);
  expect(await asAnyone(`${inbox}/AbCdEfGhIjKlMnOpQrS5`, request(TOKEN, { files: list(Array.from({ length: 11 }, () => words('x'))) }), intern)).toBe(403);
  // A file that is not a PDF or a picture, or not named as the page names one.
  expect(await fileAs(intern, `keystone/apg/intake/${TOKEN}/AbCdEfGhIjKlMnOpQrS5-0.html`, { type: 'text/html', bytes: PDF })).toBe(403);
  expect(await fileAs(intern, `keystone/apg/intake/${TOKEN}/medical.pdf`, { type: 'application/pdf', bytes: PDF })).toBe(403);

  // Once it expires.
  expect(await commitAs(hrToken, [[`/isys_links/${TOKEN}`, link(-1)]])).toBe(200);
  expect(await asAnyone(`${inbox}/AbCdEfGhIjKlMnOpQrS6`, request(), intern)).toBe(403);
  expect(await fileAs(intern, pdf(6).path, pdf(6).write)).toBe(403);
});
