import { describe, expect, it } from 'vitest';
import { editsRoles, memberRoleOf, roleGives, roleInUse, roleKept, roleLabel, ROLE_LISTS, rolesInForce, savedRoleOf, withheldFrom, type MemberRole, type SavedRole } from '../src';

// Roles ticked on the Roles screen (docs/adr/0095), as every part reads them.

const named: MemberRole[] = [
  { id: 'it-intern', label: 'IT', opens: 'all', gives: ['payroll'] },
  { id: 'hr', label: 'HR', opens: ['directory'], gives: ['payroll'], withholds: [{ list: 'cv' }] },
  { id: 'intern', label: 'Intern', formerly: ['marketing-intern'], opens: ['home'] },
];

const desk: SavedRole = { id: 'desk', name: 'HR Desk', kind: 'hr', opens: ['directory', 'vouchers'], gives: [], lists: ['dir', 'cv', 'drafts'] };

describe('the roles in force', () => {
  it('are the ones Keystone came with while none is ticked', () => {
    expect(rolesInForce(named, [])).toEqual(named);
  });

  it('take what was ticked for one Keystone came with, under its own name, and leave its other names', () => {
    const [, hr, intern] = rolesInForce(named, [{ ...desk, id: 'hr', name: 'Something else' }, { ...desk, id: 'intern', kind: 'intern', systems: ['x'] }]);

    expect(hr).toMatchObject({ id: 'hr', label: 'HR', ticked: true, opens: desk.opens, gives: [] });
    expect(hr.kind).toBeUndefined();
    expect(roleGives([hr], 'hr', 'payroll')).toBe(false);
    expect(intern).toMatchObject({ formerly: ['marketing-intern'], systems: ['x'] });
  });

  it('add the company\'s own by name after them, each with the lists its screens work from and no other', () => {
    const now = rolesInForce(named, [desk, { ...desk, id: 'aide', name: 'Aide' }]);

    expect(now.map((r) => roleLabel({ role: r.id }, now))).toEqual(['IT', 'HR', 'Intern', 'Aide', 'HR Desk']);
    expect(withheldFrom(now, 'desk', [])).toEqual(ROLE_LISTS.filter((l) => !desk.lists.includes(l)));
    // Payroll given to one person brings employees' days with it.
    expect(withheldFrom(now, 'desk', ['payroll'])).not.toContain('dtr');
  });

  it('never change one that opens everything, nor take one made from it, from nothing known, or under a name that is taken', () => {
    const wrong = [{ id: 'it-intern' }, { kind: 'it-intern' }, { kind: 'sales' }, { id: 'owner' }, { id: 'staff' }, { id: 'marketing-intern' }];

    for (const w of wrong) expect(rolesInForce(named, [{ ...desk, ...w }])).toEqual(named);
  });
});

describe('a member given a role of the company\'s own', () => {
  const now = rolesInForce(named, [desk]);

  it('keeps the role it was made from for the other systems, and its own beside it', () => {
    expect(roleKept(now, 'desk')).toEqual({ role: 'hr', made: 'desk' });
    expect(roleKept(now, 'hr')).toEqual({ role: 'hr' });
    expect(roleKept(now, 'staff')).toEqual({ role: 'staff' });
  });

  it('has it while it exists, then the one it was made from; a CEO stays the CEO', () => {
    expect(memberRoleOf('hr', now, 'desk')).toBe('desk');
    expect(memberRoleOf('hr', named, 'desk')).toBe('hr');
    expect(memberRoleOf('owner', now, 'desk')).toBe('owner');
    // Only a made role is read from there: naming IT beside a lesser role gives nothing.
    expect(memberRoleOf('intern', now, 'it-intern')).toBe('intern');
  });
});

describe('a role\'s document', () => {
  it('is read leniently, and not at all without an id, a name and the role it was made from', () => {
    expect(savedRoleOf('desk', { name: desk.name, kind: desk.kind, opens: [...desk.opens], gives: [], lists: [...desk.lists], by: 'u1' })).toEqual(desk);
    expect(savedRoleOf('desk', { name: 'X', kind: 'hr' })).toEqual({ id: 'desk', name: 'X', kind: 'hr', opens: [], gives: [], lists: [] });
    expect(savedRoleOf('desk', { name: ' ', kind: 'hr' })).toBeNull();
    expect(savedRoleOf('desk', { name: 'X' })).toBeNull();
    expect(savedRoleOf('Desk!', { name: 'X', kind: 'hr' })).toBeNull();
  });
});

it('only the CEO and IT edit roles', () => {
  expect(['owner', 'it-intern'].map((role) => editsRoles({ role }, named))).toEqual([true, true]);
  expect(['staff', 'hr', 'intern', 'nobody'].map((role) => editsRoles({ role }, named))).toEqual([false, false, false, false]);
  expect(editsRoles(undefined, named)).toBe(false);
});

it('a role in use says who has it', () => {
  expect(roleInUse('HR Desk', ['Ana Lim'])).toBe('Ana Lim still has the role HR Desk. The CEO gives them another in User Accounts first.');
  expect(roleInUse('HR Desk', ['Ana Lim', 'Bea Sy', 'Cy Go'])).toBe('Ana Lim, Bea Sy and Cy Go still have the role HR Desk. The CEO gives them another in User Accounts first.');
});
