import { test } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import {
  asMember, deleteAsMember, documentIds, emptyCloud, expectHome, field, flagField, idToken, listField, makeAccount, record, recordsInCloud, setMember, setMemberFieldAs, setMemberListAs, signBackIn,
  signIn, whole, words, type FirestoreValue,
} from './emulators';
import { setDepartments, setOffice } from '../support/letters';
import { expectSignedInAs, openAccountMenu, openSettings, settingsList } from '../support/rail';

// The CEO making and removing accounts, and anyone changing their own password (docs/adr/0014–0016,
// packages/modules/accounts) or, on My Profile, their own name and password (docs/adr/0020, packages/modules/profile): from User Accounts, the CEO makes a staff account, and that person signs in with it on
// another computer and opens the records; once the CEO removes it, they open nothing. Staff see who has an account and
// make or remove none, and firestore.rules hold the same line for a member who goes past Keystone.
// app.clearState() is another computer, signed out and empty.

test.beforeEach(async () => {
  await emptyCloud();
});

const liza = { name: 'Liza Bautista', email: 'liza.bautista@keystone.test', password: 'starting-password-1' };

/** Fills in the CEO's Make account dialog and sends it. */
async function makeAccountFor(screen: Screen, person: { name: string; email: string; password: string }) {
  await screen.getByRole('button', 'Make account').tap();
  const dialog = screen.getByRole('dialog', 'Make account');

  await dialog.getByRole('textbox', 'Name').fill(person.name);
  await dialog.getByRole('textbox', 'Email').fill(person.email);
  await dialog.getByLabel('Password').fill(person.password);
  // Nobody has a role until the CEO picks one (docs/adr/0092).
  await dialog.getByRole('combobox', 'Role').tap();
  await screen.getByRole('option', 'Staff').tap();
  await dialog.getByRole('button', 'Make account').tap();

  return dialog;
}

test('the CEO makes a staff account, and that person signs in with it on another computer', async ({ app, screen, browser }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Ana Cruz');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);

  await app.open('/#accounts');
  await expect(screen.getByText('2 people can open APG\'s records. Make an account for each new staff member.')).toBeVisible();
  const table = screen.getByRole('table', 'User accounts');

  await expect(table.getByRole('row', /^Mark Reyes \(you\) — CEO$/)).toBeVisible();
  await expect(table.getByRole('row', /^Ana Cruz — Staff Employee or intern not set Actions for Ana Cruz$/)).toBeVisible();

  // A slip is caught on the form, and nothing is made.
  const dialog = await makeAccountFor(screen, { ...liza, password: 'short' });

  await expect(dialog.getByRole('alert')).toHaveText('The password needs at least 8 characters.');
  // The field it is about has the focus and says it under itself too; the others are not marked. (A password field's
  // attributes are not read here, so its mark shows as the sentence under it.)
  await expect(dialog.getByLabel('Password')).toBeFocused();
  await expect(dialog.getByText('The password needs at least 8 characters.')).toHaveCount(2);
  await expect(dialog.getByRole('textbox', 'Email')).not.toHaveAttribute('aria-invalid', 'true');
  await dialog.getByRole('button', 'Cancel').tap();
  expect(await documentIds('members')).toHaveLength(2);

  const logged = (await documentIds('log')).length;

  await makeAccountFor(screen, liza);
  await expect(screen.getByRole('dialog', 'Liza Bautista can now sign in as liza.bautista@keystone.test.')).toBeVisible();
  await expect(table.getByRole('row', /^Liza Bautista liza\.bautista@keystone\.test Staff Employee or intern not set Actions for Liza Bautista$/)).toBeVisible();
  await expect(screen.getByText('3 people can open APG\'s records. Make an account for each new staff member.')).toBeVisible();

  // Its log line reaches the cloud. Making it signed nobody else in here: reopened, Keystone is still the CEO's.
  await expect.poll(async () => (await documentIds('log')).length, { timeout: 10_000 }).toBe(logged + 1);
  await browser.reload();
  await expectSignedInAs(screen, 'Mark Reyes', 'CEO', { timeout: 15_000 });

  // The new member is in the cloud as staff.
  const uid = (await documentIds('members')).find((id) => id !== owner.uid && id !== hr.uid) ?? '';

  expect(await field('members', uid, 'role')).toBe('staff');
  expect(await field('members', uid, 'name')).toBe('Liza Bautista');
  expect(await field('members', uid, 'email')).toBe('liza.bautista@keystone.test');

  // The Activity Log says who made whose account, and never the password.
  await app.open('/#activity');
  await screen.getByRole('group', 'Module').getByRole('button', 'User Accounts').tap();
  const entries = screen.getByRole('region', 'Entries').getByRole('listitem');

  await expect(entries).toHaveCount(1);
  await expect(entries.first()).toContainText('Account made for Liza Bautista (liza.bautista@keystone.test), staff.');

  // Liza signs in on her own computer and opens the same records, as staff.
  await app.clearState();
  await app.open('/');
  await signIn(screen, { ...liza, uid });
  await expectHome(screen);
  await expectSignedInAs(screen, 'Liza Bautista', 'Staff');

  // Staff see who has an account, and make none.
  await openSettings(screen, 'User Accounts');
  await expect(screen.getByText('3 people can open APG\'s records. Only the CEO makes accounts.')).toBeVisible();
  await expect(screen.getByRole('table', 'User accounts').getByRole('row', /^Liza Bautista \(you\) liza\.bautista@keystone\.test Staff$/)).toBeVisible();
  await expect(screen.getByRole('button', 'Make account')).toBeHidden();
});

/** The rail's entry for a screen, by its title. */
const railEntry = (screen: Screen, title: string) => screen.getByRole('navigation', 'Keystone').getByRole('button', new RegExp(`${title}$`));

/** The screens HR opens (apps/keystone/src/roles.ts), and those they do not: hidden ones too (docs/adr/0082). */
const HR_OPENS = ['Home', 'Directory', 'Requests for Funds', 'Excuse Letters', 'Timekeeping', 'Payroll', 'Property Leads', 'Onboard', 'Daily Progress', 'Certify', 'Settings'];
const HR_CLOSED = ['Daily Progress Report', 'Overview', 'Check Vouchers', 'Billing Statements', 'Statements of Account', 'Acknowledgement Receipts', 'Activity Log'];

/** The pages of Settings a role of one department opens (docs/adr/0081): their own, and who has an account. */
const OWN_SETTINGS = ['My Profile', 'This Device', 'Appearance', 'Preferences', 'User Accounts'];

test('the CEO makes an HR account, and that person opens only HR\'s screens (docs/adr/0072)', async ({ app, screen, browser }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);
  await app.open('/#accounts');

  // The role is picked on the form, which says what it opens.
  await screen.getByRole('button', 'Make account').tap();
  const dialog = screen.getByRole('dialog', 'Make account');

  await expect(dialog.getByRole('combobox', 'Role')).toHaveText('—');
  await expect(dialog.getByText('Decides which screens and systems they open.')).toBeVisible();
  await dialog.getByRole('combobox', 'Role').tap();
  await screen.getByRole('option', { name: 'HR', exact: true }).tap();
  await expect(dialog.getByText('Opens only Home, Requests for Funds, Directory, Excuse Letters, Timekeeping, Property Leads, Onboard, Daily Progress, Certify, My Profile, This Device, Appearance, Preferences and User Accounts. Also an excuse letters approver and a Payroll user.')).toBeVisible();
  await dialog.getByRole('textbox', 'Name').fill(liza.name);
  await dialog.getByRole('textbox', 'Email').fill(liza.email);
  await dialog.getByLabel('Password').fill(liza.password);
  await dialog.getByRole('button', 'Make account').tap();

  await expect(screen.getByRole('dialog', 'Liza Bautista can now sign in as liza.bautista@keystone.test.')).toBeVisible();
  await expect(screen.getByRole('table', 'User accounts').getByRole('row', /^Liza Bautista liza\.bautista@keystone\.test HR Employee Actions for Liza Bautista$/)).toBeVisible();

  // The member is in the cloud under the role's id, which the other APG systems read too.
  const uid = (await documentIds('members')).find((id) => id !== owner.uid) ?? '';

  await expect.poll(() => field('members', uid, 'role'), { timeout: 10_000 }).toBe('hr');

  // Liza signs in on her own computer: HR's screens and her own, and no other.
  await app.clearState();
  await app.open('/');
  await signIn(screen, { ...liza, uid });
  await expectHome(screen);
  await expectSignedInAs(screen, 'Liza Bautista', 'HR');

  for (const title of HR_OPENS) await expect(railEntry(screen, title)).toBeVisible();

  for (const title of HR_CLOSED) await expect(railEntry(screen, title)).toBeHidden();

  // A screen of hers opens. The address of one that is not hers opens nothing: she stays where she is, and Keystone
  // opened at that address starts on Home.
  await railEntry(screen, 'Timekeeping').tap();
  await expect(screen.getByRole('heading', { name: 'Timekeeping', level: 1 })).toBeVisible();
  await app.open('/#vouchers');
  await expect(screen.getByRole('heading', { name: 'Timekeeping', level: 1 })).toBeVisible();
  await expect(screen.getByRole('heading', { name: 'Check Vouchers', level: 1 })).toBeHidden();
  await browser.reload();
  await expectHome(screen);
  await expect(screen.getByRole('heading', { name: 'Check Vouchers', level: 1 })).toBeHidden();

  // She sees who has an account, under her role's name, and makes none and changes no role.
  await openSettings(screen, 'User Accounts');
  await expect(settingsList(screen)).toHaveText(OWN_SETTINGS);
  await expect(screen.getByRole('table', 'User accounts').getByRole('row', /^Liza Bautista \(you\) liza\.bautista@keystone\.test HR Employee$/)).toBeVisible();
  await expect(screen.getByRole('button', 'Make account')).toBeHidden();
  await expect(screen.getByRole('button', /^Actions for/)).toBeHidden();
});

test('the CEO changes a member\'s role, and their screens follow the next time they open Keystone', async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const ana = await makeAccount('staff', 'Ana Cruz');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);
  await app.open('/#accounts');
  const table = screen.getByRole('table', 'User accounts');
  const logged = (await documentIds('log')).length;

  // Never the CEO's own role.
  await expect(screen.getByRole('button', 'Actions for Mark Reyes')).toBeHidden();
  await screen.getByRole('button', 'Actions for Ana Cruz').tap();
  await screen.getByRole('menuitem', 'Change role…').tap();
  const dialog = screen.getByRole('dialog', 'Change Ana Cruz\'s role');

  await expect(dialog.getByText('Now: Staff.')).toBeVisible();
  await dialog.getByRole('combobox', 'Role').tap();
  await screen.getByRole('option', 'Marketing').tap();
  await expect(dialog.getByText('Opens only Home, Requests for Funds, Directory, Excuse Letters, Property Leads, Daily Progress, My Profile, This Device, Appearance, Preferences and User Accounts.')).toBeVisible();
  await dialog.getByRole('button', 'Change role').tap();

  await expect(screen.getByRole('dialog', 'Ana Cruz\'s role is now Marketing. It takes effect the next time they open Keystone.')).toBeVisible();
  await expect(table.getByRole('row', /^Ana Cruz .* Marketing Employee Actions for Ana Cruz$/)).toBeVisible();
  await expect.poll(() => field('members', ana.uid, 'role'), { timeout: 10_000 }).toBe('marketing');
  expect(await field('members', ana.uid, 'name')).toBe('Ana Cruz');
  await expect.poll(async () => (await documentIds('log')).length, { timeout: 10_000 }).toBe(logged + 1);

  // The Activity Log says whose role changed, from what to what. (An account made in the console has no email to name.)
  await app.open('/#activity');
  await screen.getByRole('group', 'Module').getByRole('button', 'User Accounts').tap();
  await expect(screen.getByRole('region', 'Entries').getByRole('listitem').first()).toContainText('Role of Ana Cruz changed from Staff to Marketing.');

  // Ana opens Keystone: her own screens and the Directory, and none of the records' screens.
  await app.clearState();
  await app.open('/');
  await signIn(screen, ana);
  await expectHome(screen);
  await expectSignedInAs(screen, 'Ana Cruz', 'Marketing');

  for (const title of ['Home', 'Directory', 'Requests for Funds', 'Daily Progress', 'Settings']) await expect(railEntry(screen, title)).toBeVisible();

  for (const title of ['Check Vouchers', 'Onboard', 'Certify', 'Timekeeping', 'Payroll', 'Activity Log']) await expect(railEntry(screen, title)).toBeHidden();

  await railEntry(screen, 'Settings').tap();
  await expect(settingsList(screen)).toHaveText(OWN_SETTINGS);
});

test('the CEO and IT say who is an employee and who is an intern, and My Profile shows it (docs/adr/0103)', async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const it = await makeAccount('it-intern', 'Carlo Mendoza');
  const ana = await makeAccount('staff', 'Ana Cruz');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);

  await app.open('/#accounts');
  const table = screen.getByRole('table', 'User accounts');

  await screen.getByRole('button', 'Actions for Ana Cruz').tap();
  await screen.getByRole('menuitem', 'Set as employee…').tap();
  await screen.getByRole('alertdialog', 'Set Ana Cruz as an employee?').getByRole('button', 'Set as employee').tap();
  await expect(screen.getByRole('dialog', 'Ana Cruz is now an employee.')).toBeVisible();
  await expect(table.getByRole('row', /^Ana Cruz — Staff Employee Actions for Ana Cruz$/)).toBeVisible();
  await expect.poll(() => field('members', ana.uid, 'worksAs'), { timeout: 10_000 }).toBe('employee');

  // IT, an intern by the role until someone says otherwise, sets their own account, and is offered nothing else.
  await app.clearState();
  await app.open('/');
  await signIn(screen, it);
  await expectHome(screen);
  await app.open('/#accounts');
  await expect(table.getByRole('row', /^Carlo Mendoza \(you\) — IT Intern Actions for Carlo Mendoza$/)).toBeVisible();
  await expect(screen.getByRole('button', 'Actions for Mark Reyes')).toBeHidden();
  await screen.getByRole('button', 'Actions for Carlo Mendoza').tap();
  await expect(screen.getByRole('menuitem')).toHaveCount(1);
  await screen.getByRole('menuitem', 'Set as employee…').tap();
  await screen.getByRole('alertdialog', 'Set Carlo Mendoza as an employee?').getByRole('button', 'Set as employee').tap();
  await expect.poll(() => field('members', it.uid, 'worksAs'), { timeout: 10_000 }).toBe('employee');

  // Ana sees it, and may not change it.
  await app.clearState();
  await app.open('/');
  await signIn(screen, ana);
  await expectHome(screen);
  await app.open('/#profile');
  await expect(screen.getByText('You are an employee. The CEO and IT set this in User Accounts.')).toBeVisible();
  await app.open('/#accounts');
  await expect(table.getByRole('row', /^Carlo Mendoza — IT Employee$/)).toBeVisible();
  await expect(screen.getByRole('button', /^Actions for/)).toHaveCount(0);
});

test('firestore.rules let only the CEO and IT say who is an employee, and IT write nothing else of a member (docs/adr/0103)', async () => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const it = await makeAccount('it-intern', 'Carlo Mendoza');
  const hr = await makeAccount('hr', 'Ines Navarro');
  const ana = await makeAccount('staff', 'Ana Cruz');
  const [asOwner, asIt, asHr, asAna] = await Promise.all([owner, it, hr, ana].map(idToken));

  for (const token of [asHr, asAna]) expect(await setMemberFieldAs(token, ana.uid, 'worksAs', 'employee')).toBe(403);

  for (const token of [asOwner, asIt]) expect(await setMemberFieldAs(token, ana.uid, 'worksAs', 'intern')).toBe(200);
  expect(await setMemberFieldAs(asIt, it.uid, 'worksAs', 'employee')).toBe(200);
  // Only those two words, and never of a CEO.
  expect(await setMemberFieldAs(asIt, ana.uid, 'worksAs', 'owner')).toBe(403);
  expect(await setMemberFieldAs(asIt, owner.uid, 'worksAs', 'intern')).toBe(403);
  // It opens nothing else of a member to IT.

  for (const [name, value] of [['role', 'owner'], ['name', 'Someone Else'], ['internId', 'APG-2026-102'], ['madeRole', 'desk']]) expect(await setMemberFieldAs(asIt, ana.uid, name, value)).toBe(403);
  expect(await setMemberFieldAs(asIt, it.uid, 'role', 'owner')).toBe(403);
});

test('IT says which departments someone is in, and their next excuse letter starts in theirs (docs/adr/0108)', { timeout: 90_000 }, async ({ app, screen }) => {
  const it = await makeAccount('it-intern', 'Carlo Mendoza');
  const ana = await makeAccount('intern', 'Ana Cruz');
  const table = screen.getByRole('table', 'User accounts');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, it);
  await expectHome(screen);

  // None to pick until Letter settings name the departments.
  await app.open('/#accounts');
  await screen.getByRole('button', 'Actions for Ana Cruz').tap();
  await expect(screen.getByRole('menuitem', /^Set as/)).toBeVisible();
  await expect(screen.getByRole('menuitem', 'Departments…')).toHaveCount(0);
  await app.open('/#excuses');
  await setOffice(screen, 'Ines Navarro');
  await setDepartments(screen, [['IT', 'Carlo Mendoza', 'IT Head'], ['Marketing', 'Rosa Lim', 'Marketing Head']]);
  await expect.poll(async () => JSON.stringify(await record('ext', 'excuses')), { timeout: 10_000 }).toContain('Marketing Head');

  await app.open('/#accounts');
  await screen.getByRole('button', 'Actions for Ana Cruz').tap();
  await screen.getByRole('menuitem', 'Departments…').tap();
  const form = screen.getByRole('form', 'Departments');

  await form.getByRole('checkbox', 'Marketing').tap();
  await form.getByRole('button', 'Save').tap();
  await expect(screen.getByRole('dialog', 'Ana Cruz is now in Marketing.')).toBeVisible();
  await expect(table.getByRole('row', /^Ana Cruz .*Marketing Actions for Ana Cruz$/)).toBeVisible();
  await expect.poll(() => listField('members', ana.uid, 'departments'), { timeout: 10_000 }).toEqual(['Marketing']);

  // Ana's letter starts in it, and is signed by its signatory.
  await app.clearState();
  await app.open('/');
  await signIn(screen, ana);
  await expectHome(screen);
  await app.open('/#excuses');
  await screen.getByRole('button', 'New letter').tap();
  await expect(screen.getByRole('article', 'Excuse letter EL-2026-0001')).toContainText('Noted by: Rosa Lim Marketing Head Ines Navarro HR Officer');
  await app.open('/#profile');
  await expect(screen.getByText('You are an intern in Marketing. The CEO and IT set this in User Accounts.')).toBeVisible();

  // IT gives a second, and takes both off again.
  await app.clearState();
  await app.open('/');
  await signIn(screen, it);
  await expectHome(screen);
  await app.open('/#accounts');
  await screen.getByRole('button', 'Actions for Ana Cruz').tap();
  await screen.getByRole('menuitem', 'Departments…').tap();
  await form.getByRole('checkbox', 'IT').tap();
  await form.getByRole('button', 'Save').tap();
  await expect(screen.getByRole('dialog', 'Ana Cruz is now in IT and Marketing.')).toBeVisible();
  await expect(table.getByRole('row', /^Ana Cruz .*IT and Marketing Actions for Ana Cruz$/)).toBeVisible();
  await screen.getByRole('button', 'Actions for Ana Cruz').tap();
  await screen.getByRole('menuitem', 'Departments…').tap();
  await form.getByRole('checkbox', 'IT').tap();
  await form.getByRole('checkbox', 'Marketing').tap();
  await form.getByRole('button', 'Save').tap();
  await expect(screen.getByRole('dialog', 'Ana Cruz is now in no department.')).toBeVisible();
  await expect.poll(() => listField('members', ana.uid, 'departments'), { timeout: 10_000 }).toEqual([]);
});

test('firestore.rules let only the CEO and IT say which departments someone is in (docs/adr/0108)', async () => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const it = await makeAccount('it-intern', 'Carlo Mendoza');
  const hr = await makeAccount('hr', 'Ines Navarro');
  const ana = await makeAccount('staff', 'Ana Cruz');
  const [asOwner, asIt, asHr, asAna] = await Promise.all([owner, it, hr, ana].map(idToken));

  const it1 = [words('IT')];

  for (const token of [asHr, asAna]) expect(await setMemberListAs(token, ana.uid, 'departments', it1)).toBe(403);

  for (const token of [asOwner, asIt]) expect(await setMemberListAs(token, ana.uid, 'departments', it1)).toBe(200);
  // Ten names fit. Never an empty or an endless list, anything that is not a name, wherever it is in the list, or a CEO.
  const ten = new Array<FirestoreValue>(10).fill(words('IT'));

  expect(await setMemberListAs(asIt, ana.uid, 'departments', ten)).toBe(200);

  for (const wrong of [[], [whole(1)], [...ten.slice(1), whole(1)], [words('x'.repeat(801))], new Array<FirestoreValue>(11).fill(words('IT'))]) expect(await setMemberListAs(asIt, ana.uid, 'departments', wrong)).toBe(403);
  expect(await setMemberFieldAs(asIt, ana.uid, 'departments', 'IT')).toBe(403);
  expect(await setMemberListAs(asIt, owner.uid, 'departments', it1)).toBe(403);
});

test('firestore.rules let only the CEO change a role, whatever the role', async () => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('hr-intern', 'Ana Cruz');
  const it = await makeAccount('it-intern', 'Paolo Santos');
  const hrToken = await idToken(hr);
  const itToken = await idToken(it);

  // A member with a role is a member: they read the members, as staff do.
  expect(await asMember(hrToken, `/members/${owner.uid}`)).toBe(200);

  // No member changes their own role or another's, and an intern whose role opens every screen is no CEO.
  expect(await setMemberFieldAs(hrToken, hr.uid, 'role', 'it-intern')).toBe(403);
  expect(await setMemberFieldAs(hrToken, hr.uid, 'role', 'staff')).toBe(403);
  expect(await setMemberFieldAs(hrToken, hr.uid, 'role', 'owner')).toBe(403);
  expect(await setMemberFieldAs(itToken, hr.uid, 'role', 'staff')).toBe(403);
  expect(await setMemberFieldAs(itToken, it.uid, 'role', 'owner')).toBe(403);
  expect(await field('members', hr.uid, 'role')).toBe('hr-intern');
  expect(await field('members', it.uid, 'role')).toBe('it-intern');

  // The CEO does.
  expect(await setMemberFieldAs(await idToken(owner), hr.uid, 'role', 'accounting-intern')).toBe(200);
  expect(await field('members', hr.uid, 'role')).toBe('accounting-intern');
});

test('an email that already has a sign-in is refused, and nothing is made', async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  // Made in the Firebase console, never made a member.
  const outsider = await makeAccount();

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);
  await app.open('/#accounts');

  const dialog = await makeAccountFor(screen, { ...liza, email: outsider.email });

  await expect(dialog.getByRole('alert')).toHaveText('That email already has a sign-in. If it cannot open the records yet, add it under keystone/apg/members in the Firebase console (docs/FIREBASE.md).');
  await expect(dialog.getByRole('button', 'Make account')).toBeEnabled();
  expect(await documentIds('members')).toEqual([owner.uid]);
});

test('Make account asks for a name and a whole email, and refuses one a member already has', async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);
  await app.open('/#accounts');

  const dialog = await makeAccountFor(screen, { ...liza, name: ' ' });

  await expect(dialog.getByRole('alert')).toHaveText('Enter the person\'s name, as Keystone should show it.');
  await expect(dialog.getByRole('textbox', 'Name')).toBeFocused();
  await dialog.getByRole('textbox', 'Name').fill(liza.name);
  await dialog.getByRole('textbox', 'Email').fill('liza@keystone');
  await dialog.getByRole('button', 'Make account').tap();
  await expect(dialog.getByRole('alert')).toHaveText('Enter the email they will sign in with, like ana.cruz@alphapremiergroup.com.');
  await expect(dialog.getByRole('textbox', 'Email')).toBeFocused();
  expect(await documentIds('members')).toEqual([owner.uid]);

  // Put right, it is made; the same email again, in capitals, is hers already.
  await dialog.getByRole('textbox', 'Email').fill(liza.email);
  await dialog.getByRole('button', 'Make account').tap();
  await expect(screen.getByRole('dialog', 'Liza Bautista can now sign in as liza.bautista@keystone.test.')).toBeVisible();
  await makeAccountFor(screen, { ...liza, name: 'Liza Reyes', email: 'LIZA.BAUTISTA@keystone.test' });
  await expect(dialog.getByRole('alert')).toHaveText('liza.bautista@keystone.test already has an account: Liza Bautista.');
  expect(await documentIds('members')).toHaveLength(2);
});

test('an owner no longer one by the time they make an account is refused, and leaves no sign-in behind', async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);
  await app.open('/#accounts');

  // Made staff in the console while Keystone is open: the screen still offers Make account, and firestore.rules refuse it.
  await setMember(owner.uid, 'staff', 'Mark Reyes');
  const dialog = await makeAccountFor(screen, liza);

  await expect(dialog.getByRole('alert')).toHaveText('Only the CEO makes accounts.');
  expect(await documentIds('members')).toEqual([owner.uid]);

  // Owner again, the same email is free: the refused attempt took its sign-in back.
  await setMember(owner.uid, 'owner', 'Mark Reyes');
  await dialog.getByRole('button', 'Make account').tap();
  await expect(screen.getByRole('dialog', 'Liza Bautista can now sign in as liza.bautista@keystone.test.')).toBeVisible();
  expect(await documentIds('members')).toHaveLength(2);
});

test('the CEO makes a staff member an attendance admin, and takes it back', async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Ana Cruz');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);
  await app.open('/#accounts');
  const table = screen.getByRole('table', 'User accounts');

  expect(await flagField('members', hr.uid, 'attendanceAdmin')).toBeNull();
  await table.getByRole('button', 'Actions for Ana Cruz').tap();
  await screen.getByRole('menuitem', 'Make attendance admin…').tap();
  const question = screen.getByRole('alertdialog', 'Make Ana Cruz an attendance admin?');

  await expect(question.getByText(/will open the attendance tracker's admin screens with their own email and password/)).toBeVisible();
  await question.getByRole('button', 'Make attendance admin').tap();

  // Said once it is written. The register does not list it (docs/adr/0085): the menu does, by offering to take it back.
  await expect(screen.getByRole('dialog', 'Ana Cruz can now open the attendance tracker\'s admin screens.')).toBeVisible();
  await expect(table.getByRole('row', /^Ana Cruz — Staff Employee or intern not set Actions for Ana Cruz$/)).toBeVisible();
  expect(await flagField('members', hr.uid, 'attendanceAdmin')).toBe(true);
  // Their role and name are as they were: only the one field was written.
  expect(await field('members', hr.uid, 'role')).toBe('staff');
  expect(await field('members', hr.uid, 'name')).toBe('Ana Cruz');

  await table.getByRole('button', 'Actions for Ana Cruz').tap();
  await screen.getByRole('menuitem', 'Remove as attendance admin…').tap();
  await screen.getByRole('alertdialog', 'Remove Ana Cruz as attendance admin?').getByRole('button', 'Remove as attendance admin').tap();

  await expect(screen.getByRole('dialog', 'Ana Cruz no longer opens the attendance tracker\'s admin screens.')).toBeVisible();
  await expect(table.getByRole('row', /^Ana Cruz — Staff Employee or intern not set Actions for Ana Cruz$/)).toBeVisible();
  expect(await flagField('members', hr.uid, 'attendanceAdmin')).toBe(false);
});

test('the CEO removes a staff account after asking, and that person can no longer open the records', async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Ana Cruz');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);
  await app.open('/#accounts');
  const table = screen.getByRole('table', 'User accounts');

  // The CEO's own row has no menu; a staff row's has Remove…, which asks first.
  await expect(table.getByRole('row', /^Ana Cruz — Staff Employee or intern not set Actions for Ana Cruz$/)).toBeVisible();
  await expect(table.getByRole('button', 'Actions for Mark Reyes')).toBeHidden();
  await table.getByRole('button', 'Actions for Ana Cruz').tap();
  await screen.getByRole('menuitem', 'Remove…').tap();
  const question = screen.getByRole('alertdialog', 'Remove Ana Cruz?');

  await expect(question.getByText(/^Ana Cruz can no longer open APG's records, on any computer or phone\./)).toBeVisible();
  await question.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await question.getByRole('button', 'Remove account').tap();

  await expect(screen.getByRole('dialog', 'Ana Cruz can no longer open APG\'s records.')).toBeVisible();
  await expect(table.getByRole('row', /^Ana Cruz/)).toBeHidden();
  await expect(screen.getByText('1 person can open APG\'s records. Make an account for each new staff member.')).toBeVisible();
  expect(await documentIds('members')).toEqual([owner.uid]);

  await app.open('/#activity');
  await screen.getByRole('group', 'Module').getByRole('button', 'User Accounts').tap();
  await expect(screen.getByRole('region', 'Entries').getByRole('listitem').first())
    .toContainText('Account removed for Ana Cruz; they can no longer open APG\'s records.');

  // Ana, on her own computer, still has a sign-in, and it opens nothing.
  await app.clearState();
  await app.open('/');
  await signIn(screen, hr);
  await expect(screen.getByRole('alert')).toHaveText('This account may not open APG\'s records. Ask the CEO to add it in the Firebase console (keystone/apg/members).');
  await expect(screen.getByRole('navigation', 'Keystone')).toBeHidden();
});

test('staff change their own password, checked against the current one, and sign in with the new one after', async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Ana Cruz');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);

  // Ana, on her own computer.
  await app.clearState();
  await app.open('/');
  await signIn(screen, hr);
  await expectHome(screen);
  // On My Profile (docs/adr/0081), beside their name.
  await app.open('/#profile');
  await screen.getByRole('button', 'Change password').tap();
  const dialog = screen.getByRole('dialog', 'Change password');

  const change = async (current: string) => {
    await dialog.getByLabel('Current password').fill(current);
    await dialog.getByLabel('New password', { exact: true }).fill('anas-new-password');
    await dialog.getByLabel('New password again').fill('anas-new-password');
    await dialog.getByRole('button', 'Change password').tap();
  };

  // A slip is caught on the form, and marks the field it is about until it is typed in again. (A password field's
  // attributes are not read here, so its mark shows as the sentence under it as well as at the foot.)
  const again = dialog.getByLabel('New password again');

  await dialog.getByLabel('New password', { exact: true }).fill('anas-new-password');
  await again.fill('anas-new-passwort');
  await dialog.getByLabel('Current password').fill(hr.password);
  await dialog.getByRole('button', 'Change password').tap();
  await expect(dialog.getByRole('alert')).toHaveText('The new password and its repeat do not match.');
  await expect(again).toBeFocused();
  await expect(dialog.getByText('The new password and its repeat do not match.')).toHaveCount(2);
  await again.fill('anas-new-password');
  await expect(dialog.getByText('The new password and its repeat do not match.')).toHaveCount(1);

  // The current password is checked by the sign-in itself.
  await change(`${hr.password}-not-it`);
  await expect(dialog.getByRole('alert')).toHaveText('That is not your current password.');

  await change(hr.password);
  await expect(screen.getByRole('dialog', 'Your password is changed. Sign in with the new one from now on.')).toBeVisible();
  await expectSignedInAs(screen, 'Ana Cruz', 'Staff');

  // Signed out, the old password no longer opens Keystone and the new one does.
  await openAccountMenu(screen, 'Ana Cruz');
  await screen.getByRole('navigation', 'Keystone').getByRole('button', 'Sign out').tap();
  await signBackIn(screen, hr);
  await expect(screen.getByRole('form', 'Sign in').getByText('That email and password do not match an account.')).toBeVisible();
  await signBackIn(screen, { password: 'anas-new-password' });
  // Signing out kept the address, so Keystone reopens on My Profile.
  await expectSignedInAs(screen, 'Ana Cruz', 'Staff', { timeout: 15_000 });
  await expect(screen.getByRole('heading', { name: 'My Profile', level: 1 })).toBeVisible();
});

test('staff change their own name on My Profile, and every computer shows it', async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Ana Cruz');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);

  // Ana, on her own computer.
  await app.clearState();
  await app.open('/');
  await signIn(screen, hr);
  await expectHome(screen);
  await app.open('/#profile');
  const form = screen.getByRole('form', 'Your profile');

  await expect(form.getByRole('textbox', 'Your name')).toHaveValue('Ana Cruz');
  // Saving the name she has is refused: the field is marked and has the focus, and typing in it clears the mark.
  await form.getByRole('button', 'Save name').tap();
  await expect(form.getByRole('alert')).toHaveText('That is already your name.');
  await expect(form.getByRole('textbox', 'Your name')).toHaveAttribute('aria-invalid', 'true');
  await expect(form.getByRole('textbox', 'Your name')).toBeFocused();
  await form.getByRole('textbox', 'Your name').fill('Ana Cruz-Reyes');
  await expect(form.getByRole('textbox', 'Your name')).not.toHaveAttribute('aria-invalid', 'true');
  await form.getByRole('button', 'Save name').tap();

  await expect(screen.getByRole('dialog', 'Keystone shows you as Ana Cruz-Reyes from now on.')).toBeVisible();
  await expectSignedInAs(screen, 'Ana Cruz-Reyes', 'Staff');
  expect(await field('members', hr.uid, 'name')).toBe('Ana Cruz-Reyes');
  expect(await field('members', hr.uid, 'role')).toBe('staff');

  // The CEO, on theirs, sees the new name among the accounts.
  await app.clearState();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);
  await app.open('/#accounts');
  await expect(screen.getByRole('table', 'User accounts').getByRole('row', /^Ana Cruz-Reyes /)).toBeVisible();
});

test('firestore.rules let a member change their own name, and nothing else of theirs or anyone\'s', async () => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Ana Cruz');
  const hrToken = await idToken(hr);
  const ownerToken = await idToken(owner);

  expect(await setMemberFieldAs(hrToken, hr.uid, 'name', 'Ana Cruz-Reyes')).toBe(200);
  expect(await field('members', hr.uid, 'name')).toBe('Ana Cruz-Reyes');

  // Never their role, never a blank name, never someone else's name.
  expect(await setMemberFieldAs(hrToken, hr.uid, 'role', 'owner')).toBe(403);
  // Nor make themselves an attendance admin (docs/adr/0030); the CEO does that, for them.
  expect(await setMemberFieldAs(hrToken, hr.uid, 'attendanceAdmin', 'true')).toBe(403);
  expect(await setMemberFieldAs(ownerToken, hr.uid, 'attendanceAdmin', 'true')).toBe(200);
  expect(await setMemberFieldAs(hrToken, hr.uid, 'name', '')).toBe(403);
  expect(await setMemberFieldAs(hrToken, owner.uid, 'name', 'Someone else')).toBe(403);
  expect(await field('members', hr.uid, 'role')).toBe('staff');
  expect(await field('members', owner.uid, 'name')).toBe('Mark Reyes');
});

test('firestore.rules let a member link their own sign-in to a signature, and the CEO link anyone\'s (docs/adr/0058)', async () => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Ana Cruz');
  const it = await makeAccount('staff', 'Paolo Santos');
  const [ownerToken, hrToken, itToken] = await Promise.all([owner, hr, it].map(idToken));

  expect(await setMemberFieldAs(hrToken, hr.uid, 'signatory', 'ANA M. CRUZ')).toBe(200);
  expect(await field('members', hr.uid, 'signatory')).toBe('ANA M. CRUZ');

  // Never someone else's, never blank or too long.
  expect(await setMemberFieldAs(itToken, hr.uid, 'signatory', 'PAOLO SANTOS')).toBe(403);
  expect(await setMemberFieldAs(hrToken, hr.uid, 'signatory', '')).toBe(403);
  expect(await setMemberFieldAs(hrToken, hr.uid, 'signatory', 'A'.repeat(81))).toBe(403);

  // The CEO links anyone, from Company Details.
  expect(await setMemberFieldAs(ownerToken, it.uid, 'signatory', 'PAOLO R. SANTOS')).toBe(200);
  expect(await field('members', it.uid, 'signatory')).toBe('PAOLO R. SANTOS');
});

test('firestore.rules let only the CEO remove a member', async () => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Ana Cruz');
  const it = await makeAccount('staff', 'Paolo Santos');
  const [ownerToken, hrToken] = await Promise.all([owner, hr].map(idToken));

  // Staff remove nobody, not even themselves, and never the CEO.
  expect(await deleteAsMember(hrToken, `/members/${it.uid}`)).toBe(403);
  expect(await deleteAsMember(hrToken, `/members/${owner.uid}`)).toBe(403);
  expect(await deleteAsMember(hrToken, `/members/${hr.uid}`)).toBe(403);
  expect(await documentIds('members')).toHaveLength(3);

  // The CEO can, and then the removed member reads nothing.
  expect(await deleteAsMember(ownerToken, `/members/${it.uid}`)).toBe(200);
  expect(await documentIds('members')).toEqual([owner.uid, hr.uid].sort());
  expect(await asMember(await idToken(it), `/members/${owner.uid}`)).toBe(403);
});

test('firestore.rules let only the CEO make someone a member', async () => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Ana Cruz');
  const outsider = await makeAccount();
  const [ownerToken, hrToken, outsiderToken] = await Promise.all([owner, hr, outsider].map(idToken));
  const member = { role: 'staff', name: 'Someone', email: outsider.email };

  // Staff can read who is a member, but cannot add one, nor make themselves the CEO; an outsider cannot add itself.
  expect(await asMember(hrToken, `/members/${owner.uid}`)).toBe(200);
  expect(await asMember(hrToken, `/members/${outsider.uid}`, member)).toBe(403);
  expect(await asMember(hrToken, `/members/${hr.uid}`, { role: 'owner', name: 'Ana Cruz' })).toBe(403);
  expect(await asMember(outsiderToken, `/members/${outsider.uid}`, member)).toBe(403);
  expect(await field('members', hr.uid, 'role')).toBe('staff');

  // The CEO can.
  expect(await asMember(ownerToken, `/members/${outsider.uid}`, member)).toBe(200);
  expect(await field('members', outsider.uid, 'role')).toBe('staff');
});
