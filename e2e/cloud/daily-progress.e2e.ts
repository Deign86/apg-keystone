import { test } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import { asMember, deleteAsMember, documentIds, emptyCloud, expectHome, idToken, makeAccount, record, recordsInCloud, signIn } from './emulators';

// The Daily Progress Report in the cloud (docs/adr/0066): each day is a document of its own, keystone/apg/dpr/{date},
// which every member reads and writes. One member logs a day; another, on another computer, sees it and adds to it.
// Then firestore.rules on their own, for someone who goes past Keystone. app.clearState() is another computer, signed
// out and empty.

test.beforeEach(async () => {
  await emptyCloud();
});

/** Signs in on a computer with nothing of its own, to the records the CEO keeps in the cloud. */
async function signInElsewhere(app: { clearState(): Promise<void>; open(path: string): Promise<void> }, screen: Screen, account: Parameters<typeof signIn>[1]) {
  await app.clearState();
  await app.open('/');
  await signIn(screen, account);
  await expectHome(screen);
}

test('a member logs a day, kept as its own document, and another member on another computer sees it and adds to it', async ({ app, screen }) => {
  await makeAccount('owner', 'Mark Reyes');
  const jean = await makeAccount('staff', 'Jean Ramos');
  const ana = await makeAccount('staff', 'Ana Cruz');

  await recordsInCloud();
  await signInElsewhere(app, screen, jean);
  await app.open('/#daily-progress');
  const typed = screen.getByRole('form', 'Add someone by name');

  await typed.getByRole('textbox', 'Someone else').fill('Gio Sy');
  await typed.getByRole('button', 'Add').tap();
  await expect(screen.getByRole('dialog', 'Gio Sy added to Nov 2, 2026.')).toBeVisible();
  await screen.getByRole('region', 'Gio Sy').getByRole('button', 'One more listing for Gio Sy').tap();

  // One document for the day, named by its date, holding what was logged.
  await expect.poll(async () => JSON.stringify((await record('dpr', '2026-11-02'))?.tasks ?? null), { timeout: 10_000 }).toContain('"listings":1');
  expect(await documentIds('dpr')).toEqual(['2026-11-02']);

  await signInElsewhere(app, screen, ana);
  await app.open('/#daily-progress');
  await expect(screen.getByRole('region', 'Gio Sy').getByRole('group', 'Listings for Gio Sy').getByRole('status')).toHaveText('1');
  await typed.getByRole('textbox', 'Someone else').fill('Hana Go');
  await typed.getByRole('button', 'Add').tap();
  await expect.poll(async () => JSON.stringify((await record('dpr', '2026-11-02'))?.tasks ?? null), { timeout: 10_000 }).toContain('Hana Go');
  expect(JSON.stringify(await record('dpr', '2026-11-02'))).toContain('Gio Sy');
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
