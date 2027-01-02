import { test } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import { asMember, deleteAsMember, documentIds, emptyCloud, expectHome, field, flagField, idToken, makeAccount, recordsInCloud, setMemberBankAs, setMemberFlagAs, signIn } from './emulators';

// Budget Proposals in the cloud (docs/adr/0059): a screen the CEO gives one staff member in User Accounts, whose
// proposals are hers alone. The CEO gives it; she writes a proposal and asks for its budget, which files an ordinary
// request for funds; another staff member never sees the screen. Then firestore.rules on their own, for a member who
// goes past Keystone. app.clearState() is another computer, signed out and empty.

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

/** The rail's entry for Budget Proposals. */
const railEntry = (screen: Screen) => screen.getByRole('navigation', 'Keystone').getByRole('button', /Budget Proposals$/);

test('the CEO gives one member Budget Proposals; she writes one and asks for its budget, and nobody else sees it', async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const jean = await makeAccount('staff', 'Jean Ramos');
  const ana = await makeAccount('staff', 'Ana Cruz');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);
  await expect(railEntry(screen)).toBeHidden();

  // The CEO gives it in User Accounts.
  await app.open('/#accounts');
  await screen.getByRole('button', 'Actions for Jean Ramos').tap();
  await screen.getByRole('menuitem', 'Give Budget Proposals…').tap();
  await screen.getByRole('alertdialog', 'Give Jean Ramos Budget Proposals?').getByRole('button', 'Give Budget Proposals').tap();
  await expect(screen.getByRole('dialog', 'Jean Ramos can now open Budget Proposals.')).toBeVisible();
  await expect(screen.getByRole('table', 'User accounts').getByRole('row', /^Jean Ramos .* Staff Employee or intern not set Actions for Jean Ramos$/)).toBeVisible();
  await expect.poll(() => flagField('members', jean.uid, 'proposals'), { timeout: 10_000 }).toBe(true);

  // She keeps a bank account on My Profile, which her requests for funds are paid to.
  expect(await setMemberBankAs(await idToken(jean), jean.uid, { bank: 'BDO', name: 'Jean Ramos', number: '0012 3456 7890' })).toBe(200);

  await signInElsewhere(app, screen, jean);
  await railEntry(screen).tap();
  await screen.getByRole('button', 'New proposal').tap();
  const form = screen.getByRole('form', 'New proposal');

  await expect(form.getByRole('textbox', 'Prepared by')).toHaveValue('Jean Ramos');
  await form.getByRole('textbox', 'Title').fill('Team building');
  await form.getByRole('textbox', 'Purpose').fill('A day out for the staff, before the busy season.');
  await form.getByRole('combobox', 'Line 1 description').fill('Venue');
  await form.getByRole('textbox', 'Line 1 amount').fill('15000');
  await form.getByRole('button', 'Save proposal').tap();
  await expect(screen.getByRole('dialog', 'BP-2026-0001 saved. Ask for its budget when it is ready.')).toBeVisible();
  await expect.poll(() => field('bp', 'BP-2026-0001', 'uid'), { timeout: 10_000 }).toBe(jean.uid);

  await screen.getByRole('form', 'Editing BP-2026-0001').getByRole('button', 'Ask for funds…').tap();
  await screen.getByRole('alertdialog', 'Ask for BP-2026-0001\'s budget?').getByRole('button', 'Ask for funds').tap();
  await expect(screen.getByRole('dialog', 'RF-2026-0001 sent to the CEO for approval, for BP-2026-0001.')).toBeVisible();
  // An ordinary request, hers, waiting for the CEO, which firestore.rules accepted.
  await expect.poll(() => field('rf', 'RF-2026-0001', 'status'), { timeout: 10_000 }).toBe('For Approval');
  expect(await field('rf', 'RF-2026-0001', 'uid')).toBe(jean.uid);

  // Another staff member never sees the screen, not even by its address, and their Keystone holds no proposal.
  await signInElsewhere(app, screen, ana);
  await expect(railEntry(screen)).toBeHidden();
  await app.open('/#proposals');
  await expect(screen.getByRole('heading', { name: 'Budget Proposals', level: 1 })).toBeHidden();
  expect(await documentIds('bp')).toEqual(['BP-2026-0001']);
});

test('firestore.rules keep a proposal its author\'s, and let only a member given Budget Proposals write one', async () => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const jean = await makeAccount('staff', 'Jean Ramos');
  const ana = await makeAccount('staff', 'Ana Cruz');

  await recordsInCloud();
  const asOwner = await idToken(owner);
  const asJean = await idToken(jean);
  const asAna = await idToken(ana);

  // Not given it yet: she writes none.
  expect(await asMember(asJean, '/bp/BP-2026-0001', { body: '{}', uid: jean.uid })).toBe(403);

  // The CEO gives it, as User Accounts does: a yes on her member document. She cannot give it to anyone, herself included.
  expect(await setMemberFlagAs(asJean, jean.uid, 'proposals', true)).toBe(403);
  expect(await setMemberFlagAs(asJean, ana.uid, 'proposals', true)).toBe(403);
  expect(await setMemberFlagAs(asOwner, jean.uid, 'proposals', true)).toBe(200);

  // Given it, she writes her own, as herself, and never as someone else.
  expect(await asMember(asJean, '/bp/BP-2026-0001', { body: '{}', uid: jean.uid })).toBe(200);
  expect(await asMember(asJean, '/bp/BP-2026-0002', { body: '{}', uid: ana.uid })).toBe(403);
  expect(await asMember(asJean, '/bp/BP-2026-0003', { body: '{}', uid: jean.uid, status: 'Approved' })).toBe(403);

  // Hers alone: another member neither reads it, writes over it, deletes it, nor writes a proposal of their own.
  expect(await asMember(asJean, '/bp/BP-2026-0001')).toBe(200);
  expect(await asMember(asAna, '/bp/BP-2026-0001')).toBe(403);
  expect(await asMember(asAna, '/bp/BP-2026-0001', { body: '{}', uid: ana.uid })).toBe(403);
  expect(await deleteAsMember(asAna, '/bp/BP-2026-0001')).toBe(403);
  expect(await asMember(asAna, '/bp/BP-2026-0004', { body: '{}', uid: ana.uid })).toBe(403);

  // The CEO's account reads any, for backups, and she deletes her own.
  expect(await asMember(asOwner, '/bp/BP-2026-0001')).toBe(200);
  expect(await deleteAsMember(asJean, '/bp/BP-2026-0001')).toBe(200);
});
