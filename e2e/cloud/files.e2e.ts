import { readFileSync } from 'node:fs';
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { emptyCloud, emptyFiles, fileAs, filesInCloud, idToken, makeAccount } from './emulators';

// The files Keystone keeps beside its records in Firebase Storage (docs/adr/0064): the interns' scanned papers. Only a
// member keeps or opens one, under keystone/apg/files/<module>/, and only a PDF, a Word file or a picture. Interns, the
// one screen that keeps them, is hidden (docs/adr/0082), so these ask storage.rules directly; the papers already kept
// still open for a member.

const PDF = new Uint8Array(readFileSync('e2e/support/fixtures/medical-certificate.pdf'));
const KEPT = 'keystone/apg/files/interns/IN-0001/medical-k3x9.pdf';

test.beforeEach(async () => {
  await emptyCloud();
  await emptyFiles();
});

test('storage.rules let only members keep and open an intern’s scanned paper', async () => {
  const member = await idToken(await makeAccount('owner', 'Liza Ramos'));
  const outsider = await idToken(await makeAccount());

  expect(await fileAs(member, KEPT, { type: 'application/pdf', bytes: PDF })).toBe(200);
  expect(await filesInCloud('keystone/apg/files/interns/')).toEqual([KEPT]);

  // A member opens it; someone signed in who is not a member opens and keeps nothing.
  expect(await fileAs(member, KEPT)).toBe(200);
  expect(await fileAs(outsider, KEPT)).toBe(403);
  expect(await fileAs(outsider, 'keystone/apg/files/interns/IN-0001/cv-x.pdf', { type: 'application/pdf', bytes: PDF })).toBe(403);

  // A member keeps only a PDF, a Word file or a picture, and only under a module's files.
  expect(await fileAs(member, 'keystone/apg/files/interns/IN-0001/cv-y.html', { type: 'text/html', bytes: PDF })).toBe(403);
  expect(await fileAs(member, 'keystone/apg/elsewhere.pdf', { type: 'application/pdf', bytes: PDF })).toBe(403);
});
