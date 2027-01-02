import { describe, expect, it } from 'vitest';
import { refusalOf } from '@keystone/kit/testing';
import { ONLY_OWNER_LINKS_CARDS, ONLY_OWNER_MAKES, ONLY_OWNER_REMOVES, type Ctx, type InternsKnown, type Member, type MemberAccount, type MemberGrant, type MemberRole } from '@keystone/core';
import { departmentChoices, departmentsRefusal, departmentsSet, worksAsNote, worksAsRefusal, worksAsSet } from '../src/rules';
import {
  accountMade, accountRemoved, accountsLine, cardOptions, checkAccount, checkCardChange, checkRoleChange, finishedOn, finishedReminder, grantAction, grantQuestion, grantRefusal, grantSet, grantTitle, checkRemoval, makesAccounts, membersInOrder,
  newAccountDraft, NO_SIGN_IN, removalQuestion, removeRefusal, roleChanged, roleFilters, roleOpens, roleOptions, roleRefusal,
} from '../src/rules';
import { sampleState } from '@keystone/core/sample';

/** 30 Oct 2026, 09:05 in Manila. */
const at = () => new Date(2026, 9, 30, 9, 5);
const owner: Member = { uid: 'owner-1', name: 'Mark Reyes', role: 'owner' };
const hr: Member = { uid: 'hr-1', name: 'Ana Cruz', role: 'staff' };
const asOwner: Ctx = { now: at, who: owner };
const asStaff: Ctx = { now: at, who: hr };
const local: Ctx = { now: at };

const members: MemberAccount[] = [
  { ...hr, email: 'ana.cruz@alphapremiergroup.com' },
  { ...owner, email: 'mark@alphapremiergroup.com' },
  // Added by hand in the Firebase console, before Keystone kept emails.
  { uid: 'it-1', name: 'Paolo Santos', role: 'staff', email: '' },
];

/**
 * What a connected system lets the CEO give a staff member, worded as the attendance connector contributes it
 * (packages/connectors/attendance, which a module cannot import): the sentences below are the ones the screen has
 * always shown.
 */
const admin: MemberGrant = {
  field: 'attendanceAdmin',
  label: 'Attendance admin',
  as: 'an attendance admin',
  opens: 'the attendance tracker\'s admin screens',
  asks: {
    give: (who) => `${who} will open the attendance tracker's admin screens with their own email and password: interns, attendance, payroll and its settings.`,
    take: (who) => `${who} will no longer open the attendance tracker's admin screens with this account. An admin card they hold still works there.`,
  },
};

const draft = { name: '  Liza   Bautista ', email: ' Liza.Bautista@AlphaPremierGroup.com ', password: 'correct horse', role: 'staff' };

/** Roles a Keystone names besides staff (docs/adr/0072), made up here: a module cannot import the app's own list. */
const roles: MemberRole[] = [
  { id: 'desk-intern', label: 'Desk Intern', opens: ['home', 'accounts', 'ledger'] },
  { id: 'it-intern', label: 'IT Intern', opens: 'all' },
];

describe('who makes accounts', () => {
  it('is the CEO signed in to the cloud, and nobody else', () => {
    expect(makesAccounts(asOwner)).toBe(true);
    expect(makesAccounts(asStaff)).toBe(false);
    expect(makesAccounts(local)).toBe(false);
  });

  it('is what the line under the title says', () => {
    expect(accountsLine(members, asOwner)).toBe('3 people can open APG\'s records. Make an account for each new staff member.');
    expect(accountsLine(members.slice(0, 1), asStaff)).toBe('1 person can open APG\'s records. Only the CEO makes accounts.');
    expect(accountsLine(null, asOwner)).toBe('Who can open APG\'s records. Make an account for each new staff member.');
    expect(accountsLine(null, local)).toBe(NO_SIGN_IN);
  });

  it('lists owners first, then everyone by name', () => {
    expect(membersInOrder(members).map((m) => m.name)).toEqual(['Mark Reyes', 'Ana Cruz', 'Paolo Santos']);
  });
});

describe('making an account', () => {
  it('takes the name on one line, the email in lower case, and the password exactly as typed', () => {
    expect(checkAccount(draft, members, asOwner)).toEqual({
      name: 'Liza Bautista', email: 'liza.bautista@alphapremiergroup.com', password: 'correct horse',
    });
  });

  it('is refused to staff and with nobody signed in, whatever they typed', () => {
    expect(() => checkAccount(draft, members, asStaff)).toThrow(ONLY_OWNER_MAKES);
    expect(() => checkAccount(draft, members, local)).toThrow(ONLY_OWNER_MAKES);
  });

  it('needs a name, an email and a password of at least 8 characters', () => {
    expect(refusalOf(() => checkAccount({ ...draft, name: '  ' }, members, asOwner))).toEqual({ error: 'Enter the person\'s name, as Keystone should show it.', fields: ['name'] });
    expect(refusalOf(() => checkAccount(newAccountDraft(), members, asOwner))).toEqual({ error: 'Enter the person\'s name, as Keystone should show it.', fields: ['name'] });

    for (const email of ['', 'liza', 'liza@alphapremiergroup', 'liza bautista@apg.com', '@apg.com']) {
      expect(refusalOf(() => checkAccount({ ...draft, email }, members, asOwner))).toEqual({ error: 'Enter the email they will sign in with, like ana.cruz@alphapremiergroup.com.', fields: ['email'] });
    }

    expect(refusalOf(() => checkAccount({ ...draft, password: '1234567' }, members, asOwner))).toEqual({ error: 'The password needs at least 8 characters.', fields: ['password'] });
    expect(checkAccount({ ...draft, password: '12345678' }, members, asOwner).password).toBe('12345678');
  });

  it('refuses an email that already has an account, whatever its case, naming whose it is', () => {
    expect(refusalOf(() => checkAccount({ ...draft, email: 'ANA.CRUZ@alphapremiergroup.com' }, members, asOwner)))
      .toEqual({ error: 'ana.cruz@alphapremiergroup.com already has an account: Ana Cruz.', fields: ['email'] });
  });

  it('logs who it is for and their email, never the password', () => {
    const made: MemberAccount = { uid: 'new-1', name: 'Liza Bautista', email: 'liza.bautista@alphapremiergroup.com', role: 'staff' };
    const s = sampleState();
    const r = accountMade(s, made, asOwner);

    expect(r.record).toBe(made);
    expect(r.message).toBe('Liza Bautista can now sign in as liza.bautista@alphapremiergroup.com.');
    expect(r.state.log[0]).toEqual({ when: '2026-10-30 09:05', mod: 'ACCT', text: 'Account made for Liza Bautista (liza.bautista@alphapremiergroup.com), staff.', by: 'Mark Reyes' });
    expect(r.state.log.slice(1)).toEqual(s.log);
    expect(JSON.stringify(r.state)).not.toContain('correct horse');
  });
});

describe('removing an account', () => {
  const [ana, mark, paolo] = members;

  it('is for the CEO, and only for staff other than themselves', () => {
    expect(removeRefusal(ana, asOwner)).toBeNull();
    expect(removeRefusal(paolo, asOwner)).toBeNull();
    expect(removeRefusal(mark, asOwner)).toBe('You cannot remove your own account.');
    expect(removeRefusal({ ...mark, uid: 'owner-2', name: 'Liza Bautista' }, asOwner))
      .toBe('Liza Bautista is the CEO. A CEO\'s account is removed in the Firebase console (docs/FIREBASE.md).');
    expect(removeRefusal(paolo, asStaff)).toBe(ONLY_OWNER_REMOVES);
    expect(removeRefusal(paolo, local)).toBe(ONLY_OWNER_REMOVES);

    expect(() => checkRemoval(ana, asOwner)).not.toThrow();
    expect(() => checkRemoval(ana, asStaff)).toThrow(ONLY_OWNER_REMOVES);
    expect(() => checkRemoval(mark, asOwner)).toThrow('You cannot remove your own account.');
  });

  it('says what removing does before it is done, with the email when there is one', () => {
    expect(removalQuestion(ana)).toBe(
      'Ana Cruz (ana.cruz@alphapremiergroup.com) can no longer open APG\'s records, on any computer or phone. What they filed keeps their '
      + 'name. Their sign-in stays but opens nothing; to let them back in, add them again in the Firebase console (docs/FIREBASE.md).',
    );
    expect(removalQuestion(paolo)).toMatch(/^Paolo Santos can no longer open APG's records/);
  });

  it('logs whose account was removed', () => {
    const s = sampleState();
    const r = accountRemoved(s, ana, asOwner);

    expect(r.record).toBe(ana);
    expect(r.message).toBe('Ana Cruz can no longer open APG\'s records.');
    expect(r.state.log[0]).toEqual({
      when: '2026-10-30 09:05', mod: 'ACCT', text: 'Account removed for Ana Cruz (ana.cruz@alphapremiergroup.com); they can no longer open APG\'s records.', by: 'Mark Reyes',
    });
    expect(r.state.log.slice(1)).toEqual(s.log);
    expect(accountRemoved(s, paolo, asOwner).state.log[0].text).toBe('Account removed for Paolo Santos; they can no longer open APG\'s records.');
  });
});

describe('who opens the attendance tracker\'s admin screens', () => {
  const ana: MemberAccount = { ...hr, email: 'ana.cruz@alphapremiergroup.com' };
  const ceo: MemberAccount = { ...owner, email: 'mark@alphapremiergroup.com' };

  it('only the CEO decides, and never for a CEO, who opens them already', () => {
    expect(grantRefusal(ana, admin, asOwner)).toBeNull();
    expect(grantRefusal(ana, admin, asStaff)).toBe('Only the CEO decides who opens the attendance tracker\'s admin screens.');
    expect(grantRefusal(ana, admin, local)).toBe('Only the CEO decides who opens the attendance tracker\'s admin screens.');
    expect(grantRefusal(ceo, admin, asOwner)).toBe('Mark Reyes is the CEO, who opens the attendance tracker\'s admin screens already.');
    expect(() => grantSet(sampleState(), ana, admin, true, asStaff)).toThrow('Only the CEO decides');
    expect(() => grantSet(sampleState(), ceo, admin, true, asOwner)).toThrow('is the CEO');
  });

  it('never gives a CEO a screen of a staff member\'s own (docs/adr/0059)', () => {
    const own = { ...admin, label: 'Budget Proposals', opens: 'Budget Proposals', personal: true };

    expect(grantRefusal(ana, own, asOwner)).toBeNull();
    expect(grantRefusal(ceo, own, asOwner)).toBe('Mark Reyes is the CEO; Budget Proposals is given to staff.');
    expect([grantAction(ana, own), grantTitle(ana, own)]).toEqual(['Give Budget Proposals', 'Give Ana Cruz Budget Proposals?']);
    expect([grantAction({ ...ana, grants: [own.field] }, own), grantTitle({ ...ana, grants: [own.field] }, own)]).toEqual(['Take back Budget Proposals', 'Take Budget Proposals back from Ana Cruz?']);
  });

  it('logs who was let in and who was stopped, and says so beside their role', () => {
    const s = sampleState();
    const made = grantSet(s, ana, admin, true, asOwner);

    expect(made.record).toEqual({ ...ana, grants: ['attendanceAdmin'] });
    expect(made.message).toBe('Ana Cruz can now open the attendance tracker\'s admin screens.');
    expect(made.state.log[0]).toEqual({ when: '2026-10-30 09:05', mod: 'ACCT', text: 'Ana Cruz (ana.cruz@alphapremiergroup.com) made an attendance admin.', by: 'Mark Reyes' });
    expect(made.state.log.slice(1)).toEqual(s.log);

    const stopped = grantSet(s, made.record, admin, false, asOwner);

    expect(stopped.record.grants).toEqual([]);
    expect(stopped.message).toBe('Ana Cruz no longer opens the attendance tracker\'s admin screens.');
    expect(stopped.state.log[0].text).toBe('Ana Cruz (ana.cruz@alphapremiergroup.com) is no longer an attendance admin.');
  });

  const made = (): MemberAccount => ({ ...ana, grants: ['attendanceAdmin'] });

  it('asks in words that say what the person will be able to open', () => {
    expect(grantQuestion(ana, admin)).toMatch(/^Ana Cruz \(ana\.cruz@alphapremiergroup\.com\) will open the attendance tracker's admin screens with their own email and password/);
    expect(grantQuestion({ ...ana, grants: ['attendanceAdmin'] }, admin)).toMatch(/will no longer open .* An admin card they hold still works there\.$/);
    // The menu item, the question's title and its button, for giving it and for taking it back.
    expect([grantAction(ana, admin), grantTitle(ana, admin)]).toEqual(['Make attendance admin', 'Make Ana Cruz an attendance admin?']);
    expect([grantAction(made(), admin), grantTitle(made(), admin)]).toEqual(['Remove as attendance admin', 'Remove Ana Cruz as attendance admin?']);
  });
});

describe('a member\'s role (docs/adr/0072)', () => {
  const [ana, mark] = members;
  const screens = [{ id: 'home', title: 'Home' }, { id: 'vouchers', title: 'Check Vouchers' }, { id: 'ledger', title: 'Ledger' }, { id: 'accounts', title: 'User Accounts' }];

  it('offers the roles this Keystone names, then staff, and picks none for a new account', () => {
    expect(roleOptions(roles)).toEqual([{ value: 'desk-intern', label: 'Desk Intern' }, { value: 'it-intern', label: 'IT Intern' }, { value: 'staff', label: 'Staff' }]);
    expect([newAccountDraft(roles).role, newAccountDraft().role]).toEqual(['', 'staff']);
    expect(roleOptions([])).toEqual([{ value: 'staff', label: 'Staff' }]);
  });

  it('says what a role opens, by the installed screens\' titles in rail order', () => {
    expect(roleOpens('staff', roles, screens)).toBe('Opens every screen.');
    expect(roleOpens('it-intern', roles, screens)).toBe('Opens every screen.');
    expect(roleOpens('desk-intern', roles, screens)).toBe('Opens only Home, Ledger and User Accounts.');
    // A screen the role names that is not installed is not said.
    expect(roleOpens('desk-intern', roles, screens.slice(0, 2))).toBe('Opens only Home.');
    expect(roleOpens('desk-intern', roles, [])).toBe('Opens none of the screens installed here.');
    expect(roleOpens('', roles, screens)).toBe('Decides which screens and systems they open.');
  });

  it('says which connected systems are on its Home, where not all are (docs/adr/0092)', () => {
    const some = roles.map((r) => (r.id === 'desk-intern' ? { ...r, systems: ['tracker', 'gone'] } : r));
    const systems = [{ id: 'tracker', name: 'Attendance Tracker' }, { id: 'site', name: 'APG Website' }];

    expect(roleOpens('desk-intern', some, screens.slice(0, 1), [], systems)).toBe('Opens only Home. On Home: Attendance Tracker.');
    expect(roleOpens('it-intern', some, screens, [], systems)).toBe('Opens every screen.');
  });

  it('says what a role comes with, which is then neither given nor taken back one by one (docs/adr/0084)', () => {
    const withGrant = roles.map((r) => (r.id === 'desk-intern' ? { ...r, gives: [admin.field] } : r));
    const bea = { ...ana, role: 'desk-intern' };

    expect(roleOpens('desk-intern', withGrant, screens.slice(0, 2), [admin])).toBe(`Opens only Home. Also ${admin.as}.`);
    expect(roleOpens('staff', withGrant, screens, [admin])).toBe('Opens every screen.');
    // Nobody offers it any more: nothing is said of it.
    expect(roleOpens('desk-intern', withGrant, screens.slice(0, 2))).toBe('Opens only Home.');
    expect(grantRefusal(bea, admin, asOwner, withGrant)).toMatch(/already, as Desk Intern\.$/);
    expect(grantRefusal(ana, admin, asOwner, withGrant)).toBeNull();
  });

  it('makes an account with the role picked, and a staff account names none, as before', () => {
    expect(checkAccount({ ...draft, role: 'desk-intern' }, members, asOwner, roles)).toEqual({
      name: 'Liza Bautista', email: 'liza.bautista@alphapremiergroup.com', password: 'correct horse', role: 'desk-intern',
    });
    expect(checkAccount(draft, members, asOwner, roles)).toEqual({ name: 'Liza Bautista', email: 'liza.bautista@alphapremiergroup.com', password: 'correct horse' });
  });

  it('refuses a role this Keystone does not name, and never makes a CEO', () => {
    for (const role of ['owner', 'desk-intern ', 'sales-intern', '']) {
      expect(refusalOf(() => checkAccount({ ...draft, role }, members, asOwner, roles))).toEqual({ error: 'Choose a role from the list.', fields: ['role'] });
    }

    // Where no role is named, only staff accounts are made.
    expect(refusalOf(() => checkAccount({ ...draft, role: 'desk-intern' }, members, asOwner))).toEqual({ error: 'Choose a role from the list.', fields: ['role'] });
  });

  it('logs an account made with a role by the role\'s name', () => {
    const made: MemberAccount = { uid: 'new-1', name: 'Liza Bautista', email: 'liza.bautista@alphapremiergroup.com', role: 'desk-intern' };

    expect(accountMade(sampleState(), made, asOwner, roles).state.log[0].text).toBe('Account made for Liza Bautista (liza.bautista@alphapremiergroup.com), Desk Intern.');
  });

  it('filters the list by the roles people have, staff first, and offers nothing to choose with one kind', () => {
    const liza: MemberAccount = { uid: 'new-1', name: 'Liza Bautista', email: 'liza.bautista@alphapremiergroup.com', role: 'desk-intern' };

    expect(roleFilters([...members, liza], roles)).toEqual([
      { value: 'all', label: 'Everyone', count: 4 }, { value: 'staff', label: 'Staff', count: 2 }, { value: 'desk-intern', label: 'Desk Intern', count: 1 },
    ]);
    expect(roleFilters(members, roles)).toEqual([]);
    // A Keystone that does not name the role shows what it opens there: staff.
    expect(roleFilters([...members, liza])).toEqual([]);
  });

  it('is changed by the CEO only, never their own and never a CEO\'s', () => {
    expect(roleRefusal(ana, asOwner)).toBeNull();
    expect(roleRefusal(mark, asOwner)).toBe('You cannot change your own role.');
    expect(roleRefusal({ ...mark, uid: 'owner-2', name: 'Jo Tan' }, asOwner)).toBe('Jo Tan is the CEO. A CEO\'s role is changed in the Firebase console (docs/FIREBASE.md).');
    expect(roleRefusal(ana, asStaff)).toBe('Only the CEO changes roles.');
    expect(roleRefusal(ana, local)).toBe('Only the CEO changes roles.');
    expect(() => checkRoleChange(ana, 'desk-intern', roles, asStaff)).toThrow('Only the CEO changes roles.');
  });

  it('is changed to staff or a role this Keystone names, and not to the one they have', () => {
    expect(checkRoleChange(ana, 'desk-intern', roles, asOwner)).toBe('desk-intern');
    expect(checkRoleChange({ ...ana, role: 'desk-intern' }, 'staff', roles, asOwner)).toBe('staff');
    expect(refusalOf(() => checkRoleChange(ana, 'owner', roles, asOwner))).toEqual({ error: 'This Keystone has no such role.', fields: ['role'] });
    expect(refusalOf(() => checkRoleChange(ana, 'sales-intern', roles, asOwner))).toEqual({ error: 'This Keystone has no such role.', fields: ['role'] });
    expect(refusalOf(() => checkRoleChange(ana, 'staff', roles, asOwner))).toEqual({ error: 'Ana Cruz is staff already. Choose another role.', fields: ['role'] });
    expect(refusalOf(() => checkRoleChange({ ...ana, role: 'desk-intern' }, 'desk-intern', roles, asOwner)))
      .toEqual({ error: 'Ana Cruz is Desk Intern already. Choose another role.', fields: ['role'] });
  });

  it('logs the change with both roles, and says when it takes effect', () => {
    const s = sampleState();
    const r = roleChanged(s, ana, 'desk-intern', roles, asOwner);

    expect(r.record).toEqual({ ...ana, role: 'desk-intern' });
    expect(r.message).toBe('Ana Cruz\'s role is now Desk Intern. It takes effect the next time they open Keystone.');
    expect(r.state.log[0]).toEqual({ when: '2026-10-30 09:05', mod: 'ACCT', text: 'Role of Ana Cruz (ana.cruz@alphapremiergroup.com) changed from Staff to Desk Intern.', by: 'Mark Reyes' });
    expect(r.state.log.slice(1)).toEqual(s.log);
    // What the CEO gave them stays with them.
    expect(roleChanged(s, { ...ana, grants: ['attendanceAdmin'] }, 'desk-intern', roles, asOwner).record.grants).toEqual(['attendanceAdmin']);
    expect(() => roleChanged(s, ana, 'desk-intern', roles, asStaff)).toThrow('Only the CEO changes roles.');
  });
});

describe('an intern\'s account (docs/adr/0083)', () => {
  const ana: MemberAccount = { ...hr, email: 'ana.cruz@alphapremiergroup.com', internId: 'APG-2026-101' };
  const everyone: MemberAccount[] = [ana, ...members.slice(1)];

  const known: InternsKnown = {
    cards: [{ id: 'APG-2026-103', name: 'Gio Sy' }, { id: 'APG-2026-102', name: 'Hana Go' }, { id: 'APG-2026-101', name: 'Ana Cruz' }],
    // Ana's last day was yesterday, Gio's is still ahead.
    ended: [{ id: 'APG-2026-101', endedOn: '2026-10-29' }, { id: 'APG-2026-103', endedOn: '2026-11-13' }],
  };

  const values = (options: { value: string }[]) => options.map((o) => o.value);

  it('is picked from cards no other account has, and for a new account from interns still here', () => {
    expect(values(cardOptions(known, everyone, asOwner))).toEqual(['', 'APG-2026-103', 'APG-2026-102']);
    // For one already made, those who finished too, so an account kept from before is reminded of.
    expect(cardOptions(known, members, asOwner, members[2]).at(-1)).toEqual({ value: 'APG-2026-101', label: 'Ana Cruz · APG-2026-101 · finished' });
    // Their own card stays on the list, also when the ID Maker no longer has it.
    expect(values(cardOptions({ cards: [], ended: [] }, everyone, asOwner, ana))).toEqual(['', 'APG-2026-101']);
  });

  it('is one account to a card, and only the CEO says so', () => {
    expect(refusalOf(() => checkAccount({ ...draft, internId: 'APG-2026-101' }, everyone, asOwner))?.error).toContain('Ana Cruz');
    expect(refusalOf(() => checkCardChange(members[2], 'APG-2026-101', everyone, asOwner))?.error).toContain('Ana Cruz');
    expect(checkCardChange(members[2], 'APG-2026-102', everyone, asOwner)).toBe('APG-2026-102');
    expect(checkCardChange(ana, '', everyone, asOwner)).toBeNull();
    expect(refusalOf(() => checkCardChange(ana, '', everyone, asStaff))?.error).toBe(ONLY_OWNER_LINKS_CARDS);
  });

  it('is reminded of from the last day on, never before, and never without knowing', () => {
    expect(finishedOn(ana, known, asOwner)).toBe('2026-10-29');
    expect(finishedOn({ ...ana, internId: 'APG-2026-103' }, known, asOwner)).toBeNull();
    expect(finishedOn({ ...ana, internId: 'APG-2026-103' }, known, { ...asOwner, now: () => new Date(2026, 10, 13, 9, 5) })).toBe('2026-11-13');
    expect(finishedReminder(everyone, known, asOwner)?.title).toBe('1 finished intern still has an account');
    expect(finishedReminder(members, known, asOwner)).toBeNull();
    expect(finishedReminder(everyone, null, asOwner)).toBeNull();
    expect(finishedReminder(everyone, known, asStaff)).toBeNull();
  });
});

describe('departments (docs/adr/0108)', () => {
  const named: MemberRole[] = [{ id: 'it-intern', label: 'IT', opens: 'all' }, { id: 'intern', label: 'Intern', opens: [] }];
  const as = (role: string, ...departments: string[]): MemberAccount => ({ uid: `u-${role}`, name: 'Ana Cruz', email: '', role, ...(departments.length && { departments }) });
  const asIt: Ctx = { now: at, who: as('it-intern') };

  it('is said by the CEO and IT, of themselves too, and never of a CEO', () => {
    for (const ctx of [asOwner, asIt]) expect(departmentsRefusal(as('it-intern'), ctx, named)).toBeNull();
    expect(departmentsRefusal(as('intern'), asStaff, named)).toBe('Only the CEO and IT say which departments someone is in.');
    expect(departmentsRefusal(as('owner'), asIt, named)).toBe('Ana Cruz is the CEO, and in no one department.');
    expect(refusalOf(() => departmentsSet(sampleState(), as('intern'), ['IT'], asStaff, named))).toMatchObject({ error: 'Only the CEO and IT say which departments someone is in.' });
  });

  it('are any of the company\'s, one they had, or none, and are logged', () => {
    expect(departmentChoices(as('intern', 'Legal'), ['IT', 'HR'])).toEqual(['IT', 'HR', 'Legal']);
    const set = departmentsSet(sampleState(), as('intern'), ['IT'], asIt, named);

    expect(set.record.departments).toEqual(['IT']);
    expect(set.state.log[0]).toMatchObject({ mod: 'ACCT', text: 'Ana Cruz set in IT.' });
    const two = departmentsSet(set.state, set.record, ['HR', 'Marketing'], asIt, named);

    expect(two.message).toBe('Ana Cruz is now in HR and Marketing.');
    const none = departmentsSet(two.state, two.record, [], asOwner, named);

    expect(none.record).not.toHaveProperty('departments');
    expect(none.message).toBe('Ana Cruz is now in no department.');
  });
});

describe('an employee or an intern (docs/adr/0103)', () => {
  const named: MemberRole[] = [{ id: 'it-intern', label: 'IT', opens: 'all' }, { id: 'intern', label: 'Intern', opens: [] }];
  const as = (role: string, worksAs?: 'employee' | 'intern'): MemberAccount => ({ uid: `u-${role}`, name: 'Ana Cruz', email: '', role, ...(worksAs && { worksAs }) });
  const asIt: Ctx = { now: at, who: as('it-intern') };

  it('is said by the CEO and IT, of themselves too, and never of a CEO', () => {
    expect(worksAsRefusal(as('intern'), asOwner, named)).toBeNull();
    expect(worksAsRefusal(as('intern'), asIt, named)).toBeNull();
    expect(worksAsRefusal(as('it-intern'), asIt, named)).toBeNull();
    expect(worksAsRefusal(as('intern'), asStaff, named)).toBe('Only the CEO and IT say who is an employee and who is an intern.');
    expect(worksAsRefusal(as('owner'), asIt, named)).toBe('Ana Cruz is the CEO, and so an employee.');
    expect(refusalOf(() => worksAsSet(sampleState(), as('intern'), 'employee', asStaff, named))).toMatchObject({ error: 'Only the CEO and IT say who is an employee and who is an intern.' });
  });

  it('is logged, and shown under the role where the role does not say it', () => {
    const { state, record, message } = worksAsSet(sampleState(), as('it-intern', 'intern'), 'employee', asIt, named);

    expect(record.worksAs).toBe('employee');
    expect(message).toBe('Ana Cruz is now an employee.');
    expect(state.log[0]).toMatchObject({ mod: 'ACCT', text: 'Ana Cruz set as an employee.' });
    expect(worksAsNote(record, asStaff, named)).toBe('Employee');
    expect(worksAsNote(as('intern', 'intern'), asOwner, named)).toBeNull();
    expect(worksAsNote(as('owner', 'employee'), asOwner, named)).toBeNull();
    // Only whoever may set it is told that nobody did.
    expect(worksAsNote(as('staff'), asOwner, named)).toBe('Employee or intern not set');
    expect(worksAsNote(as('staff'), asStaff, named)).toBeNull();
  });
});
