import { test } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import {
  asMember, commitAs, deleteAsMember, documentIds, emptyCloud, expectHome, field, idToken, list, makeAccount, recordsInCloud, setAs, setMemberFieldAs, setMemberFlagAs, signIn, whole, words, type Role,
} from './emulators';
import { expectSignedInAs, openSettings, settingsList } from '../support/rail';

// What each kind of account sees when it signs in (docs/adr/0092): the menu's screens, and the connected systems on Home.
// Every screen in the menu is named here on one side or the other, so a new one shows as a difference.

test.beforeEach(async () => {
  await emptyCloud();
});

/** Every screen the menu lists for IT, who opens them all, by its title. */
const SCREENS = [
  'Home', 'Overview', 'Check Vouchers', 'Requests for Funds', 'Billing Statements', 'Statements of Account', 'Acknowledgement Receipts',
  'Directory', 'Excuse Letters', 'Timekeeping', 'Payroll', 'Property Leads', 'Onboard', 'Daily Progress', 'Certify', 'Activity Log', 'Settings',
];

/** Every connected system on IT's Home, by its shortcut's name. */
const SYSTEMS = ['Attendance Tracker', 'Alpha Premier ID Maker', 'Alpha Branding Studio', 'APG Website', 'APG List-It', 'APG Map', 'APG Post-It'];

const INTERN = ['Home', 'Excuse Letters', 'Property Leads', 'Daily Progress', 'Settings'];
const EMPLOYEE = [...INTERN, 'Directory', 'Requests for Funds'];
const NOT_THE_WEBSITE = SYSTEMS.filter((s) => s !== 'APG Website');

const SEES: [Role, string[], string[]][] = [
  ['it-intern', SCREENS, SYSTEMS],
  ['hr', [...EMPLOYEE, 'Timekeeping', 'Payroll', 'Onboard', 'Certify'], SYSTEMS],
  ['marketing', EMPLOYEE, SYSTEMS],
  ['intern', INTERN, NOT_THE_WEBSITE],
  ['hr-intern', [...INTERN, 'Onboard', 'Certify'], NOT_THE_WEBSITE],
  // Made before there was one role for interns.
  ['accounting-intern', INTERN, NOT_THE_WEBSITE],
];

const entry = (screen: Screen, title: string) => screen.getByRole('navigation', 'Keystone').getByRole('button', new RegExp(`${title}$`));

for (const [role, screens, systems] of SEES) {
  test(`${role} sees its own screens and connected systems, and no other`, { timeout: 60_000 }, async ({ app, screen }) => {
    await recordsInCloud();
    await app.open('/');
    await signIn(screen, await makeAccount(role, 'Bianca Torres'));
    await expectHome(screen);

    for (const title of SCREENS) {
      if (screens.includes(title)) await expect(entry(screen, title)).toBeVisible();
      else await expect(entry(screen, title)).toHaveCount(0);
    }

    const connected = screen.getByRole('region', 'Connected systems');

    for (const name of SYSTEMS) {
      if (systems.includes(name)) await expect(connected.getByRole('button', `Open ${name}`)).toBeVisible();
      else await expect(connected.getByRole('button', `Open ${name}`)).toHaveCount(0);
    }
  });
}

test('an intern who types the address of a request for funds or a voucher stays on Home', async ({ app, screen }) => {
  await recordsInCloud();
  await app.open('/');
  await signIn(screen, await makeAccount('intern', 'Bianca Torres'));
  await expectHome(screen);

  for (const [at, title] of [['funds', 'Requests for Funds'], ['vouchers', 'Check Vouchers'], ['directory', 'Directory'], ['payroll', 'Payroll']]) {
    await app.open(`/#${at}`);
    await expect(screen.getByRole('heading', { name: title, level: 1 })).toHaveCount(0);
  }

  await expectHome(screen);
});

// The lists firestore.rules open to each role, going past Keystone: the ones its `withholds` in roles.ts leaves in.
const LISTS = ['dir', 'cv', 'bs', 'ids', 'log', 'ext', 'rf', 'dtr', 'drafts', 'tarps'];

const READS: [Role, string[]][] = [
  ['owner', LISTS],
  ['staff', LISTS],
  ['it-intern', LISTS],
  ['hr', ['dir', 'ids', 'log', 'ext', 'rf', 'dtr', 'tarps']],
  ['marketing', ['dir', 'ids', 'log', 'ext', 'rf', 'tarps']],
  ['intern', ['ids', 'log', 'ext', 'tarps']],
  ['hr-intern', ['ids', 'log', 'ext', 'tarps']],
  ['accounting-intern', ['ids', 'log', 'ext', 'tarps']],
  ['marketing-intern', ['ids', 'log', 'ext', 'tarps']],
];

test('firestore.rules open a list only to the roles whose screens show it', async () => {
  await recordsInCloud();

  for (const [role, reads] of READS) {
    const token = await idToken(await makeAccount(role, 'Bianca Torres'));

    for (const list of LISTS) {
      expect(`${role} ${list} ${await asMember(token, `/${list}`)}`).toBe(`${role} ${list} ${reads.includes(list) ? 200 : 403}`);
    }

    // The same roles write them, and only those sent every list remove a directory record.
    expect(await asMember(token, '/cv/x', { body: '{}' })).toBe(reads.includes('cv') ? 200 : 403);
    expect(await asMember(token, '/dir/x', { body: '{}' })).toBe(reads.includes('dir') ? 200 : 403);
    expect(await asMember(token, '/dtr/x', { body: '{}' })).toBe(reads.includes('dtr') ? 200 : 403);
    expect(`${role} ${await deleteAsMember(token, '/dir/x')}`).toBe(`${role} ${reads.includes('cv') ? 200 : 403}`);
  }
});

test('firestore.rules open employees’ days to a member the CEO gave Payroll, whatever their role', async () => {
  const owner = await idToken(await makeAccount('owner'));
  const member = await makeAccount('marketing', 'Bianca Torres');
  const token = await idToken(member);

  expect(await asMember(token, '/dtr')).toBe(403);
  expect(await setMemberFlagAs(owner, member.uid, 'payroll', true)).toBe(200);
  expect(await asMember(token, '/dtr')).toBe(200);
  expect(await asMember(token, '/cv')).toBe(403);
});

/** What the Roles screen keeps for a role, as the rules take it: `at` is the time it arrives. */
const roleDoc = (by: string, kind: string, { opens = [], gives = [], lists = [] }: { opens?: string[]; gives?: string[]; lists?: string[] } = {}) => ({
  name: words('Executive Assistant'), kind: words(kind), opens: list(opens.map(words)), gives: list(gives.map(words)), lists: list(lists.map(words)), by: words(by),
});

test('IT makes a role and ticks its screens, the CEO gives it, and that person opens those and no other (docs/adr/0095)', { timeout: 150_000 }, async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const it = await makeAccount('it-intern', 'Paolo Santos');
  const jo = await makeAccount('staff', 'Jo Lim');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, it);
  await expectHome(screen);
  await openSettings(screen, 'Roles');
  const table = screen.getByRole('table', 'Roles');

  // Those nobody changes have no menu: the CEO's, IT's own, and staff.
  await expect(table.getByRole('row', /^CEO Everything, always Mark Reyes$/)).toBeVisible();
  await expect(table.getByRole('row', /^IT Everything, always Paolo Santos$/)).toBeVisible();
  await expect(screen.getByRole('button', 'Actions for IT')).toHaveCount(0);

  // A name is asked for, and a role to start from; then its ticks are there to change.
  await screen.getByRole('button', 'New role').tap();
  const dialog = screen.getByRole('dialog', 'New role');

  await dialog.getByRole('button', 'Make role').tap();
  await expect(dialog.getByRole('alert')).toHaveText('Choose a role to start from.');
  await expect(dialog.getByRole('checkbox', 'Check Vouchers')).toHaveCount(0);
  await dialog.getByRole('combobox', 'Start from').tap();
  await screen.getByRole('option', 'Marketing').tap();
  await expect(dialog.getByText('Fills in the ticks below. Other APG systems will treat this role as Marketing.')).toBeVisible();
  await dialog.getByRole('textbox', 'Name').fill('Executive Assistant');
  await expect(dialog.getByRole('checkbox', 'Requests for Funds')).toBeChecked();
  await expect(dialog.getByRole('checkbox', 'Check Vouchers')).not.toBeChecked();
  await dialog.getByRole('checkbox', 'Check Vouchers').tap();
  await dialog.getByRole('checkbox', 'Requests for Funds').tap();
  await dialog.getByRole('checkbox', 'APG Website').tap();
  await dialog.getByRole('button', 'Make role').tap();
  await expect(table.getByRole('row', /^Executive Assistant Check Vouchers, Directory, Excuse Letters, Property Leads, Daily Progress and User Accounts/)).toBeVisible();
  await expect.poll(() => documentIds('roles')).toEqual(['executive-assistant']);

  // IT gives it to nobody: that is the CEO's.
  await openSettings(screen, 'User Accounts');
  await expect(screen.getByRole('table', 'User accounts').getByRole('row', /Jo Lim/)).toBeVisible();
  // All IT has there is whether someone is an employee or an intern (docs/adr/0103).
  await screen.getByRole('button', 'Actions for Jo Lim').tap();
  await expect(screen.getByRole('menuitem', 'Set as employee…')).toBeVisible();
  await expect(screen.getByRole('menuitem', 'Set as intern…')).toBeVisible();
  await expect(screen.getByRole('menuitem')).toHaveCount(2);

  await app.clearState();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);
  await openSettings(screen, 'User Accounts');
  await screen.getByRole('button', 'Actions for Jo Lim').tap();
  await screen.getByRole('menuitem', 'Change role…').tap();
  const change = screen.getByRole('dialog', 'Change Jo Lim\'s role');

  await change.getByRole('combobox', 'Role').tap();
  await screen.getByRole('option', 'Executive Assistant').tap();
  await change.getByRole('button', 'Change role').tap();
  // The other APG systems, which know no such role, read the one it was made from.
  await expect.poll(() => field('members', jo.uid, 'madeRole')).toBe('executive-assistant');
  expect(await field('members', jo.uid, 'role')).toBe('marketing');

  // While someone has it, it is not deleted.
  await openSettings(screen, 'Roles');
  await screen.getByRole('button', 'Actions for Executive Assistant').tap();
  await screen.getByRole('menuitem', 'Delete…').tap();
  await expect(screen.getByRole('dialog', 'Jo Lim still has the role Executive Assistant. The CEO gives them another in User Accounts first.')).toBeVisible();
  expect(await documentIds('roles')).toEqual(['executive-assistant']);

  // Jo opens what was ticked, and no other.
  await app.clearState();
  await app.open('/');
  await signIn(screen, jo);
  await expectHome(screen);
  await expectSignedInAs(screen, 'Jo Lim', 'Executive Assistant');
  const opens = ['Home', 'Check Vouchers', 'Directory', 'Excuse Letters', 'Property Leads', 'Daily Progress', 'Settings'];

  for (const title of SCREENS) await expect(entry(screen, title)).toHaveCount(opens.includes(title) ? 1 : 0);
  await expect(screen.getByRole('region', 'Connected systems').getByRole('button', 'Open APG Website')).toHaveCount(0);
  await entry(screen, 'Check Vouchers').tap();
  await expect(screen.getByRole('heading', { name: 'Check Vouchers', level: 1 })).toBeVisible();
  await expect(screen.getByText('CV-2026-0141').first()).toBeVisible();
  await openSettings(screen, 'User Accounts');
  await expect(settingsList(screen)).not.toContainText(['Roles']);

  // And the records behind them, past Keystone too.
  const token = await idToken(jo);

  for (const l of LISTS) expect(`${l} ${await asMember(token, `/${l}`)}`).toBe(`${l} ${['dir', 'cv', 'drafts', 'ids', 'log', 'ext', 'tarps'].includes(l) ? 200 : 403}`);
});

test('the CEO changes what HR opens, and puts it back as it came', { timeout: 90_000 }, async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('hr', 'Ana Cruz');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);
  await openSettings(screen, 'Roles');
  const row = screen.getByRole('table', 'Roles').getByRole('row', /^HR .*Ana Cruz/);

  await screen.getByRole('button', 'Actions for HR', { exact: true }).tap();
  await screen.getByRole('menuitem', 'Edit…').tap();
  const dialog = screen.getByRole('dialog', 'Edit HR');

  // A role Keystone came with keeps its name.
  await expect(dialog.getByRole('textbox', 'Name')).toHaveCount(0);
  await expect(dialog.getByRole('checkbox', 'Payroll')).toBeChecked();
  await dialog.getByRole('checkbox', 'Payroll').tap();
  await dialog.getByRole('checkbox', 'Billing Statements').tap();
  await dialog.getByRole('button', 'Save changes').tap();
  await expect(row).toContainText('Billing Statements');
  await expect(row).not.toContainText('Payroll');
  const token = await idToken(hr);

  await expect.poll(() => asMember(token, '/bs')).toBe(200);
  expect(await asMember(token, '/pay')).toBe(403);
  expect(await asMember(token, '/cv')).toBe(403);

  await screen.getByRole('button', 'Actions for HR', { exact: true }).tap();
  await screen.getByRole('menuitem', 'Put back as it came…').tap();
  await screen.getByRole('alertdialog', 'Put HR back?').getByRole('button', 'Put back').tap();
  await expect(row).toContainText('Payroll');
  await expect.poll(() => documentIds('roles')).toEqual([]);
  expect(await asMember(token, '/bs')).toBe(403);
  expect(await asMember(token, '/pay')).toBe(200);
});

test('firestore.rules let only the CEO and IT say what a role opens, and nobody lock them out or raise themselves', async () => {
  const owner = await makeAccount('owner');
  const it = await makeAccount('it-intern');
  const ownerToken = await idToken(owner);
  const itToken = await idToken(it);

  expect(await setAs(itToken, '/roles/aide', roleDoc(it.uid, 'marketing', { lists: ['cv'] }))).toBe(200);
  expect(await setAs(ownerToken, '/roles/aide', roleDoc(owner.uid, 'marketing', { lists: ['bs'] }))).toBe(200);

  for (const role of ['staff', 'hr', 'marketing', 'intern', 'hr-intern'] as const) {
    const member = await makeAccount(role);
    const token = await idToken(member);

    expect(await asMember(token, '/roles')).toBe(200);
    expect(await setAs(token, '/roles/aide', roleDoc(member.uid, 'marketing', { lists: ['cv'] }))).toBe(403);
    expect(await setAs(token, '/roles/hr', roleDoc(member.uid, 'hr', { gives: ['payroll'] }))).toBe(403);
    expect(await deleteAsMember(token, '/roles/aide')).toBe(403);
    // Nor give themselves one.
    expect(await setMemberFieldAs(token, member.uid, 'madeRole', 'aide')).toBe(403);
  }

  // IT gives nobody a role, themselves included.
  expect(await setMemberFieldAs(itToken, it.uid, 'madeRole', 'aide')).toBe(403);

  // No role that opens everything is written, nor one made from it, nor another kind, list or gift than there is.
  for (const id of ['owner', 'it-intern', 'staff', 'marketing-intern', 'Aide']) expect(await setAs(itToken, `/roles/${id}`, roleDoc(it.uid, 'marketing'))).toBe(403);

  for (const [id, wrong] of [
    ['desk', roleDoc(it.uid, 'it-intern')], ['desk', roleDoc(it.uid, 'staff')], ['hr', roleDoc(it.uid, 'marketing')], ['aide', roleDoc(it.uid, 'hr')],
    ['desk', roleDoc(owner.uid, 'hr')], ['desk', roleDoc(it.uid, 'hr', { lists: ['members'] })], ['desk', roleDoc(it.uid, 'hr', { gives: ['proposals'] })],
  ] as const) expect(await setAs(itToken, `/roles/${id}`, wrong)).toBe(403);

  // Whatever is written, the CEO and IT open every list.
  for (const token of [ownerToken, itToken]) {
    for (const l of LISTS) expect(await asMember(token, `/${l}`)).toBe(200);
  }
});

test('firestore.rules open Onboard, pay and letters by what is ticked, and by the role it was made from once it is deleted', async () => {
  const owner = await makeAccount('owner');
  const ownerToken = await idToken(owner);
  const member = await makeAccount('hr');
  const token = await idToken(member);
  const reads = async () => [await asMember(token, '/isys_onboard/head'), await asMember(token, '/pay'), await asMember(token, '/dtr'), await asMember(token, '/cv')].map((s) => (s === 403 ? 'no' : 'yes')).join(' ');

  expect(await reads()).toBe('yes yes yes no');
  expect(await setAs(ownerToken, '/roles/aide', roleDoc(owner.uid, 'hr', { lists: ['cv'] }))).toBe(200);
  expect(await setMemberFieldAs(ownerToken, member.uid, 'madeRole', 'aide')).toBe(200);
  expect(await reads()).toBe('no no no yes');
  // Payroll comes with employees' days, given to one person or ticked.
  expect(await setMemberFlagAs(ownerToken, member.uid, 'payroll', true)).toBe(200);
  expect(await reads()).toBe('no yes yes yes');
  expect(await setMemberFlagAs(ownerToken, member.uid, 'payroll', false)).toBe(200);
  expect(await setAs(ownerToken, '/roles/aide', roleDoc(owner.uid, 'hr', { opens: ['certify'], gives: ['payroll'], lists: ['bs'] }))).toBe(200);
  expect(await reads()).toBe('yes yes yes no');
  // A save of as many records as Firestore takes at once is no more than the rules can answer for a made role.
  const days = Array.from({ length: 500 }, (_, n) => [`/dtr/day-${n}`, { pos: whole(n), body: words('{}') }] as const);

  expect(await commitAs(token, days)).toBe(200);
  expect(await deleteAsMember(ownerToken, '/roles/aide')).toBe(200);
  expect(await reads()).toBe('yes yes yes no');
});
