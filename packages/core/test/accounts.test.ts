import { describe, expect, it } from 'vitest';
import { ceoRoleStays, givenRole, isOwner, memberRoleOf, roleLabel, rolesInForce, roleProblem, withheldFrom, worksAsOf, STAFF, type MemberRole } from '../src';

// A member's role (docs/adr/0072): the CEO, staff, or one a Keystone names, which opens only its screens. What a role
// is called, which may be given, and how one is read from a member document.

const roles: MemberRole[] = [
  { id: 'hr-intern', label: 'HR Intern', opens: ['home', 'interns'] },
  { id: 'it-intern', label: 'IT Intern', opens: 'all' },
];

describe('what a role is called', () => {
  it('is the CEO for an owner, the role\'s own name for one a Keystone names, and staff for any other', () => {
    expect(roleLabel({ role: 'owner' }, roles)).toBe('CEO');
    expect(roleLabel({ role: 'staff' }, roles)).toBe('Staff');
    expect(roleLabel({ role: 'hr-intern' }, roles)).toBe('HR Intern');
    // A Keystone that does not name it shows what the role opens there: what staff open.
    expect(roleLabel({ role: 'hr-intern' })).toBe('Staff');
    expect(roleLabel({ role: 'sales-intern' }, roles)).toBe('Staff');
  });

  it('never makes a named role the CEO', () => {
    for (const r of roles) expect(isOwner({ role: r.id })).toBe(false);

    expect(isOwner({ role: 'owner' })).toBe(true);
  });
});

describe('a role a Keystone may name', () => {
  it('has an id of lowercase letters and dashes, and a name', () => {
    expect(roles.map(roleProblem)).toEqual([null, null]);
    expect(roleProblem({ id: 'HR Intern', label: 'HR Intern', opens: 'all' })).toBe('the id "HR Intern" must be lowercase letters, digits and dashes');
    expect(roleProblem({ id: 'hr_intern', label: 'HR Intern', opens: 'all' })).toBe('the id "hr_intern" must be lowercase letters, digits and dashes');
    expect(roleProblem({ id: 'hr-intern', label: '  ', opens: 'all' })).toBe('it has no name');
  });

  it('is never the CEO\'s or staff\'s own', () => {
    expect(roleProblem({ id: 'owner', label: 'Second CEO', opens: 'all' })).toBe('"owner" is Keystone\'s own');
    expect(roleProblem({ id: 'staff', label: 'Narrow staff', opens: ['home'] })).toBe('"staff" is Keystone\'s own');
  });
});

describe('a role the CEO may give', () => {
  it('is staff or one this Keystone names, never an owner', () => {
    expect(givenRole(roles, STAFF)).toBe(true);
    expect(givenRole(roles, 'hr-intern')).toBe(true);
    expect(givenRole(roles, 'owner')).toBe(false);
    expect(givenRole(roles, 'sales-intern')).toBe(false);
    expect(givenRole([], 'hr-intern')).toBe(false);
    expect(givenRole([], STAFF)).toBe(true);
  });

  it('is refused for a CEO in one sentence', () => {
    expect(ceoRoleStays('Mark Reyes')).toBe('Mark Reyes is the CEO. A CEO\'s role is changed in the Firebase console (docs/FIREBASE.md).');
  });
});

describe('a role read from a member document', () => {
  it('is the owner, a role this Keystone names, or else staff', () => {
    expect(memberRoleOf('owner', roles)).toBe('owner');
    expect(memberRoleOf('hr-intern', roles)).toBe('hr-intern');
    expect(memberRoleOf('staff', roles)).toBe('staff');
    // Typed by hand, named by a newer Keystone, or not text at all: what staff open, as it always was.
    expect(memberRoleOf('sales-intern', roles)).toBe('staff');
    expect(memberRoleOf('hr-intern', [])).toBe('staff');
    expect(memberRoleOf('Owner', roles)).toBe('staff');
    expect(memberRoleOf(undefined, roles)).toBe('staff');
    expect(memberRoleOf(7, roles)).toBe('staff');
    expect(memberRoleOf(null, roles)).toBe('staff');
  });

  it('is the role that took in the one it holds (docs/adr/0092), unless a role still has that id', () => {
    const now = [{ id: 'intern', label: 'Intern', opens: [], formerly: ['desk-intern', 'hr-intern'] }, ...roles];

    expect(memberRoleOf('desk-intern', now)).toBe('intern');
    expect(memberRoleOf('hr-intern', now)).toBe('hr-intern');
  });
});

describe('the lists a role leaves in the cloud (docs/adr/0092)', () => {
  it('are those it names, but for one that something the member was given needs', () => {
    const desk = [{ id: 'desk-intern', label: 'Desk Intern', opens: [], withholds: [{ list: 'cv' }, { list: 'dtr', unless: 'payroll' }] }];

    expect(withheldFrom(desk, 'desk-intern', [])).toEqual(['cv', 'dtr']);
    expect(withheldFrom(desk, 'desk-intern', ['payroll'])).toEqual(['cv']);
    expect(withheldFrom(desk, 'staff', [])).toEqual([]);
  });
});

describe('an employee or an intern (docs/adr/0103)', () => {
  const named: MemberRole[] = [{ id: 'hr', label: 'HR', works: 'employee', opens: [] }, { id: 'intern', label: 'Intern', works: 'intern', opens: [] }, { id: 'desk', label: 'Desk', opens: [] }];

  it('is what the CEO or IT said, then the ID card, then the role', () => {
    expect(worksAsOf('intern', { role: 'hr' }, named)).toBe('intern');
    expect(worksAsOf('employee', { role: 'intern', internId: 'APG-2026-102' }, named)).toBe('employee');
    expect(worksAsOf(undefined, { role: 'hr', internId: 'APG-2026-102' }, named)).toBe('intern');
    expect(worksAsOf('boss', { role: 'hr' }, named)).toBe('employee');
    expect(worksAsOf(undefined, { role: 'desk' }, named)).toBeUndefined();
    expect(worksAsOf(undefined, { role: 'staff' }, named)).toBeUndefined();
    // A CEO is always an employee.
    expect(worksAsOf('intern', { role: 'owner' }, named)).toBe('employee');
  });

  it('stays with a role once it is ticked, and with one made from it', () => {
    const tick = { opens: ['home'], gives: [], lists: [] };
    const roles = rolesInForce(named, [{ id: 'hr', name: 'HR', kind: 'hr', ...tick }, { id: 'hr-officer', name: 'HR Officer', kind: 'hr', ...tick }]);

    expect(worksAsOf(undefined, { role: 'hr' }, roles)).toBe('employee');
    expect(worksAsOf(undefined, { role: 'hr-officer' }, roles)).toBe('employee');
  });
});
