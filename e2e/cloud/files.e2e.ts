import { readFileSync } from 'node:fs';
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { emptyCloud, emptyFiles, expectHome, fileAs, filesInCloud, idToken, makeAccount, signIn } from './emulators';

// The files Keystone keeps beside its records in Firebase Storage (docs/adr/0064): an intern's scanned papers. Only a
// member keeps or opens one, under keystone/apg/files/<module>/, and only a PDF, a Word file or a picture. These tests
// keep one through the Interns screen, then ask storage.rules what someone going past Keystone is allowed.

const PDF = new Uint8Array(readFileSync('e2e/support/fixtures/medical-certificate.pdf'));

test.beforeEach(async () => {
  await emptyCloud();
  await emptyFiles();
});

test('keeps an intern’s scanned paper in the cloud, opened only by members', async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Liza Ramos');

  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);

  await app.open('/#interns');
  await screen.getByRole('button', 'Add intern').tap();
  const form = screen.getByRole('dialog', 'Add intern').getByRole('form', 'New intern');

  await form.getByRole('textbox', 'Name').fill('Maria Santos');
  await form.getByRole('button', 'Add intern').tap();
  await expect(screen.getByRole('dialog', 'Maria Santos added to Batch 1.')).toBeVisible();

  await screen.getByRole('table', 'Interns').getByRole('row', /Maria Santos/).tap();
  const medical = screen.getByRole('region', 'Maria Santos’s record').getByRole('region', 'Medical certificate');

  await medical.getByRole('button', 'Add scanned copy').setInputFiles('e2e/support/fixtures/medical-certificate.pdf');
  await expect(screen.getByRole('dialog', 'Maria Santos’s medical certificate kept.')).toBeVisible();
  await expect(medical.getByRole('button', 'Open medical-certificate.pdf')).toBeVisible();
  await expect.poll(async () => (await filesInCloud('keystone/apg/files/interns/')).length, { timeout: 10_000 }).toBe(1);
  const [kept] = await filesInCloud('keystone/apg/files/interns/');

  expect(kept).toMatch(/^keystone\/apg\/files\/interns\/IN-0001\/medical-[a-z0-9]+\.pdf$/);

  // A member opens it; someone signed in who is not a member opens and keeps nothing.
  const member = await idToken(owner);
  const outsider = await idToken(await makeAccount());

  expect(await fileAs(member, kept)).toBe(200);
  expect(await fileAs(outsider, kept)).toBe(403);
  expect(await fileAs(outsider, 'keystone/apg/files/interns/IN-0001/cv-x.pdf', { type: 'application/pdf', bytes: PDF })).toBe(403);

  // A member keeps only a PDF, a Word file or a picture, and only under a module's files.
  expect(await fileAs(member, 'keystone/apg/files/interns/IN-0001/cv-x.pdf', { type: 'application/pdf', bytes: PDF })).toBe(200);
  expect(await fileAs(member, 'keystone/apg/files/interns/IN-0001/cv-y.html', { type: 'text/html', bytes: PDF })).toBe(403);
  expect(await fileAs(member, 'keystone/apg/elsewhere.pdf', { type: 'application/pdf', bytes: PDF })).toBe(403);

  // Removing it on the record removes it from the cloud.
  await medical.getByRole('button', 'Remove').tap();
  await expect(screen.getByRole('dialog', 'Maria Santos’s medical certificate scanned copy removed.')).toBeVisible();
  await expect.poll(() => filesInCloud('keystone/apg/files/interns/IN-0001/medical'), { timeout: 10_000 }).toEqual([]);
});
