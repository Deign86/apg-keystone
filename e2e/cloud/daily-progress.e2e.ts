import { readFile } from 'node:fs/promises';
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { asMember, deleteAsMember, documentIds, emptyCloud, expectHome, idToken, makeAccount, record, recordsInCloud, saveElsewhere, signIn } from './emulators';

// The Daily Progress Report in the cloud (docs/adr/0066): each day is a document of its own, keystone/apg/dpr/{date},
// which every member reads and writes. The screen is hidden (docs/adr/0082), and its days stay where they are: a save
// leaves them alone, and a backup holds them. Then firestore.rules on their own, for someone who goes past Keystone.

const DAY = {
  date: '2026-11-02',
  tasks: [{ id: 'd20261102-1', who: 'Gio Sy', idNo: 'APG-2026-015', task: 'Listings and inquiries', time: '', listings: 4, inquiries: 1, status: 'In progress', checklist: [] }],
};

test.beforeEach(async () => {
  await emptyCloud();
});

test('a day logged before the screen was hidden stays in the cloud through a save, and is in the backup', async ({ app, screen, browser }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');

  await recordsInCloud();
  await saveElsewhere('dpr', DAY.date, DAY);
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);

  // A save writes only what it changed.
  await app.open('/#vouchers');
  await screen.getByRole('button', 'Actions for CV-2026-0141').tap();
  await screen.getByRole('menuitem', 'Mark approved').tap();
  await expect.poll(async () => (await record('cv', 'CV-2026-0141'))?.status ?? null, { timeout: 10_000 }).toBe('Approved');
  expect(await documentIds('dpr')).toEqual([DAY.date]);
  expect(await record('dpr', DAY.date)).toEqual(DAY);

  await app.open('/#data');
  const backup = await browser.waitForDownload(() => screen.getByRole('region', 'Back up').getByRole('button', 'Back up data…').tap());

  expect(JSON.parse(await readFile(backup.absolutePath, 'utf8')).ext['daily-progress'].days).toEqual([DAY]);
});

test('firestore.rules let members read and write a day, with nothing beside it, and nobody else', async () => {
  const jean = await makeAccount('staff', 'Jean Ramos');
  const stranger = await makeAccount();
  const day = { body: JSON.stringify({ date: '2026-11-02', tasks: [] }) };

  await recordsInCloud();
  const member = await idToken(jean);
  const outsider = await idToken(stranger);

  expect(await asMember(member, '/dpr/2026-11-02', day)).toBe(200);
  expect(await asMember(member, '/dpr/2026-11-02')).toBe(200);
  // Only its place and its body: anything beside them is refused.
  expect(await asMember(member, '/dpr/2026-11-03', { ...day, uid: 'someone' })).toBe(403);
  // Someone signed in whom nobody made a member reads and writes nothing.
  expect(await asMember(outsider, '/dpr/2026-11-02')).toBe(403);
  expect(await asMember(outsider, '/dpr/2026-11-04', day)).toBe(403);
  expect(await deleteAsMember(outsider, '/dpr/2026-11-02')).toBe(403);
  expect(await deleteAsMember(member, '/dpr/2026-11-02')).toBe(200);
});
