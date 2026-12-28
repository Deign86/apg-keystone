import { describe, expect, it } from 'vitest';
import { emptyState, ONLY_ADMINS_EDIT_ROLES, type Ctx, type Member, type MemberAccount, type MemberGrant, type MemberRole } from '@keystone/core';
import { refusalOf } from '@keystone/kit/testing';
import { checkRole, deleteRefusal, draftOf, NEW_ROLE, newRoleFrom, roleId, roleRows, roleSaved, roleTakenBack, tickGroups, withTick, type Screen } from '../src/rules';

const grant = (field: string, personal?: true): MemberGrant => ({ field, label: field, as: `a ${field}`, opens: field, asks: { give: () => '', take: () => '' }, personal });

/** Made-up screens: a module cannot import the app's own list. */
const screens: Screen[] = [
  { id: 'start', title: 'Start', opensTo: 'everyone' },
  { id: 'letters', title: 'Letters', section: 'people', memberGrant: grant('answers') },
  { id: 'ledger', title: 'Ledger', section: 'finance', reads: ['cv', 'drafts', 'dir'] },
  { id: 'wages', title: 'Wages', section: 'people', reads: ['dtr'], grant: grant('payroll') },
  { id: 'plans', title: 'Plans', section: 'finance', grant: grant('plans', true) },
  { id: 'later', title: 'Later', soon: true },
  { id: 'log', title: 'Log' },
  { id: 'people', title: 'People', settings: 'admin' },
  { id: 'copies', title: 'Copies', settings: 'admin', opensTo: 'full' },
  { id: 'roles', title: 'Roles', settings: 'admin', opensTo: 'admins' },
];

const groups = tickGroups(screens, [{ id: 'finance', title: 'Finance' }, { id: 'people', title: 'People' }, { id: 'interns', title: 'Interns' }], [{ id: 'kiosk', name: 'Kiosk' }, { id: 'site', name: 'Site' }]);

const it_: MemberRole = { id: 'it-intern', label: 'IT', opens: 'all' };
const hr: MemberRole = { id: 'hr', label: 'HR', opens: ['start', 'letters', 'elsewhere'], gives: ['payroll'] };
const intern: MemberRole = { id: 'intern', label: 'Intern', formerly: ['sales-intern'], opens: ['letters'], systems: ['kiosk'] };
const roles = [it_, hr, intern];
const who: Member = { uid: 'it-1', name: 'Rai Lim', role: 'it-intern' };
const ctx: Ctx = { now: () => new Date(2026, 9, 30, 9, 5), who };
const person = (name: string, role: string): MemberAccount => ({ uid: name, name, role, email: '' });

describe('the boxes to tick', () => {
  it('are the screens under the rail\'s headings, Settings and the connected systems, without what no role decides', () => {
    expect(groups.map((g) => [g.title, g.ticks.map((t) => t.label)])).toEqual([
      ['General', ['Log']], ['Finance', ['Ledger']], ['People', ['Letters', 'Answer Letters', 'Wages']], ['Settings', ['People']], ['Connected systems on Home', ['Kiosk', 'Site']],
    ]);
  });
});

describe('the list', () => {
  it('has the CEO, IT and staff as they always are, and each other role with what it opens and who has it', () => {
    const rows = roleRows(roles, [person('Zed', 'hr'), person('Ana', 'hr'), person('Mark', 'owner')], groups);

    expect(rows.map((r) => [r.name, r.opens, r.people.join(), !!r.role])).toEqual([
      ['CEO', 'Everything, always', 'Mark', false], ['IT', 'Everything, always', '', false], ['HR', 'Letters and Wages', 'Ana,Zed', true], ['Intern', 'Letters', '', true],
      ['Staff', 'Every screen but the ones the CEO gives a person. For an account with no role yet', '', false],
    ]);
  });

  it('keeps a role someone has from being deleted, naming them', () => {
    expect(deleteRefusal({ id: 'x', name: 'Desk', opens: '', people: ['Ana'] })).toMatch(/^Ana still has the role Desk\./);
    expect(deleteRefusal({ id: 'x', name: 'Desk', opens: '', people: [] })).toBeNull();
  });
});

describe('the form', () => {
  const ledger = groups[1].ticks[0];

  it('makes a role from another: its ticks, then what is changed, and the lists the ticked screens work from', () => {
    const start = newRoleFrom(hr, groups, '  Executive   Assistant ');

    expect(start).toMatchObject({ from: 'hr', systems: ['kiosk', 'site'] });
    const d = withTick(withTick(start, ledger, true), groups[2].ticks[2], false);

    expect(checkRole(d, roles, screens, groups, who)).toEqual({
      // A screen this build does not have keeps its tick, and with every system ticked none is named.
      id: 'executive-assistant', name: 'Executive Assistant', kind: 'hr', opens: ['start', 'letters', 'elsewhere', 'ledger'], gives: [], lists: ['dir', 'cv', 'drafts'],
    });
    expect(checkRole(withTick(d, groups[4].ticks[1], false), roles, screens, groups, who).systems).toEqual(['kiosk']);
  });

  it('opens the lists of a screen that is given, once what gives it is ticked', () => {
    expect(checkRole(draftOf(hr, groups), roles, screens, groups, who)).toMatchObject({ id: 'hr', kind: 'hr', gives: ['payroll'], lists: ['dtr'] });
  });

  it('never opens what no role decides, whatever a draft says', () => {
    const d = { ...newRoleFrom(intern, groups, 'Aide'), opens: ['copies', 'roles'] };

    expect(checkRole(d, roles, [...screens, { id: 'copies', title: 'Copies', opensTo: 'full', reads: ['bs'] }], groups, who).lists).toEqual([]);
  });

  it('a role made from one of the company\'s own is of the same kind', () => {
    const own: MemberRole = { id: 'desk', label: 'Desk', kind: 'hr', opens: [] };

    expect(checkRole(newRoleFrom(own, groups, 'Desk Two'), [...roles, own], screens, groups, who).kind).toBe('hr');
    // Changing its name keeps its id, which its members' documents name.
    expect(checkRole({ ...draftOf(own, groups), name: 'Front Desk' }, [...roles, own], screens, groups, who)).toMatchObject({ id: 'desk', name: 'Front Desk' });
  });

  it('refuses a missing or taken name, no role to start from, one that opens everything, and anyone but the CEO and IT', () => {
    const d = newRoleFrom(hr, groups, 'Aide');
    const refused = (x: typeof d, by: Member = who) => refusalOf(() => checkRole(x, roles, screens, groups, by));

    expect(refused({ ...d, name: ' ' })).toEqual({ error: 'Enter the role\'s name, like Executive Assistant.', fields: ['name'] });
    expect(refused({ ...d, name: 'x'.repeat(41) })).toMatchObject({ fields: ['name'] });

    for (const name of ['hr', 'CEO', 'staff', 'Intern']) expect(refused({ ...d, name })).toMatchObject({ fields: ['name'] });
    expect(refused({ ...NEW_ROLE, name: 'Aide' })).toMatchObject({ fields: ['from'] });
    expect(refused({ ...d, from: 'it-intern' })).toMatchObject({ fields: ['from'] });
    expect(refused({ ...d, editing: 'it-intern' })).toMatchObject({ fields: ['from'] });
    expect(refused(d, { ...who, role: 'hr' })).toMatchObject({ error: ONLY_ADMINS_EDIT_ROLES });
  });

  it('names a role\'s id from its name, never one that is or was taken', () => {
    expect(roleId('Señor Aide (2nd floor)', roles)).toBe('senor-aide-2nd-floor');
    expect(roleId('HR', roles)).toBe('hr-2');
    expect(roleId('Sales Intern', roles)).toBe('sales-intern-2');
    expect(roleId('Staff', roles)).toBe('staff-2');
    expect(roleId('経理', roles)).toBe('role');
    expect(roleId('x'.repeat(60), roles)).toHaveLength(32);
  });
});

describe('the log', () => {
  it('says what was made, changed, deleted and put back', () => {
    const role = checkRole(newRoleFrom(hr, groups, 'Aide'), roles, screens, groups, who);

    expect(roleSaved(emptyState(), role, true, groups, ctx).state.log[0]).toMatchObject({ mod: 'ROLE', by: 'Rai Lim', text: 'Role Aide made. It opens Letters and Wages.' });
    expect(roleSaved(emptyState(), { ...role, opens: [], gives: [] }, false, groups, ctx).state.log[0].text).toBe('Role Aide changed. It opens only what everyone opens.');
    expect(roleTakenBack(emptyState(), { ...hr, kind: 'hr', label: 'Aide' }, ctx).state.log[0].text).toBe('Role Aide deleted.');
    expect(roleTakenBack(emptyState(), hr, ctx).state.log[0].text).toBe('Role HR put back as Keystone came with it.');
  });
});
