import { readFileSync } from 'node:fs';
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { emptyCloud, emptyFiles, fileAs, filesInCloud, idToken, list, makeAccount, setAs, words, type Role } from './emulators';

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

test('storage.rules open a client’s contracts and documents only to the roles the Directory opens for (docs/adr/0100)', async () => {
  const contract = 'keystone/apg/files/directory/C-001/contract-k3x9.pdf';
  const paper = { type: 'application/pdf', bytes: PDF };
  const owner = await makeAccount('owner', 'Liza Ramos');
  const ownerToken = await idToken(owner);

  expect(await fileAs(ownerToken, contract, paper)).toBe(200);

  for (const role of ['owner', 'staff', 'it-intern', 'hr', 'marketing'] satisfies Role[]) {
    const token = await idToken(await makeAccount(role, 'Ben Santos'));

    expect([role, await fileAs(token, contract), await fileAs(token, `keystone/apg/files/directory/C-001/document-${role}.pdf`, paper)]).toEqual([role, 200, 200]);
  }

  const intern = await idToken(await makeAccount('intern', 'Gio Sy'));

  for (const token of [intern, await idToken(await makeAccount('hr-intern', 'Mia Sy')), await idToken(await makeAccount('marketing-intern', 'Leo Sy')), await idToken(await makeAccount())]) {
    expect([await fileAs(token, contract), await fileAs(token, 'keystone/apg/files/directory/C-001/document-x.pdf', paper)]).toEqual([403, 403]);
  }

  // As ticked on the Roles screen (docs/adr/0095): open to interns once the Directory is, closed to HR once it is not.
  const tick = (id: string, lists: string[]) => setAs(ownerToken, `/roles/${id}`, { name: words(id), kind: words(id), opens: list([]), gives: list([]), lists: list(lists.map(words)), by: words(owner.uid) });

  expect(await tick('intern', ['dir'])).toBe(200);
  expect(await tick('hr', [])).toBe(200);
  expect(await fileAs(intern, contract)).toBe(200);
  expect(await fileAs(await idToken(await makeAccount('hr', 'Hugo Tan')), contract)).toBe(403);
});

test('storage.rules open a proof of payment only to the roles billing statements open for (docs/adr/0110)', async () => {
  const proof = 'keystone/apg/files/billing/888110226/proof-k3x9.pdf';
  const paper = { type: 'application/pdf', bytes: PDF };
  const owner = await makeAccount('owner', 'Liza Ramos');
  const ownerToken = await idToken(owner);

  expect(await fileAs(ownerToken, proof, paper)).toBe(200);

  for (const role of ['staff', 'it-intern'] satisfies Role[]) {
    const token = await idToken(await makeAccount(role, 'Ben Santos'));

    expect([role, await fileAs(token, proof), await fileAs(token, `keystone/apg/files/billing/888110226/proof-${role}.pdf`, paper)]).toEqual([role, 200, 200]);
  }

  const hr = await idToken(await makeAccount('hr', 'Hugo Tan'));

  for (const token of [hr, await idToken(await makeAccount('marketing', 'Mara Lim')), await idToken(await makeAccount('intern', 'Gio Sy')), await idToken(await makeAccount('hr-intern', 'Mia Sy')), await idToken(await makeAccount())]) {
    expect([await fileAs(token, proof), await fileAs(token, 'keystone/apg/files/billing/888110226/proof-x.pdf', paper)]).toEqual([403, 403]);
  }

  // Ticked on the Roles screen (docs/adr/0095): open to HR once Billing Statements is, and not for the Directory alone.
  const tick = (lists: string[]) => setAs(ownerToken, '/roles/hr', { name: words('hr'), kind: words('hr'), opens: list([]), gives: list([]), lists: list(lists.map(words)), by: words(owner.uid) });

  expect(await tick(['dir'])).toBe(200);
  expect(await fileAs(hr, proof)).toBe(403);
  expect(await tick(['dir', 'bs'])).toBe(200);
  expect(await fileAs(hr, proof)).toBe(200);
});
