import {
  CANNOT_KEEP_GRANT, canTick, ceoHasNoDepartment, ceoIsEmployee, editsRoles, givenRole, isOwner, NO_SUCH_ROLE, NOT_YOUR_OWN_ROLE, ONLY_ADMINS_EDIT_ROLES, ONLY_ADMINS_SET_DEPARTMENTS, ONLY_ADMINS_SET_WORKS, ONLY_OWNER_CHANGES_ROLES, onlyOwnerGrants, STAFF,
  type Member, type MemberAccount, type MemberGrant, type MemberRole, type SavedRole,
} from '@keystone/core';

// What a connected system lets the CEO give a member (Connector.memberGrant, docs/adr/0030), as the cloud platform
// keeps it: a yes-or-no field on the member document. Apart from firestore.ts so it needs no Firebase to test.

/**
 * The grant to write for this field, or the sentence that refuses. Only a field a connector contributed is ever
 * written to a member document (never `role`, and nothing a part made up), and only by an owner; firestore.rules hold
 * the second line too.
 */
export function grantToWrite(grants: readonly MemberGrant[], field: string, who: Member): MemberGrant {
  const grant = grants.find((g) => g.field === field);

  if (!grant) throw new Error(CANNOT_KEEP_GRANT);

  if (!isOwner(who)) throw new Error(onlyOwnerGrants(grant));

  return grant;
}

/** Which of the grants a member document holds, by field. Anything but `true` is "no". */
export const grantsHeld = (grants: readonly MemberGrant[], holds: (field: string) => boolean): NonNullable<MemberAccount['grants']> =>
  grants.flatMap((g) => (holds(g.field) ? [g.field] : []));

// A member's role besides staff (docs/adr/0072), as the cloud platform keeps it: the `role` on the member document.

/** The role a new account starts with: the one asked for, or staff. Refuses one this Keystone does not name; never an owner. */
export function roleToStart(roles: readonly MemberRole[], role: string | undefined): string {
  if (role !== undefined && !givenRole(roles, role)) throw new Error(NO_SUCH_ROLE);

  return role ?? STAFF;
}

/**
 * The role to write on someone else's member document, or the sentence that refuses: only by an owner, never on their
 * own, and only staff or a role this Keystone names, so nobody is made an owner from here. firestore.rules hold the
 * first line too.
 */
export function roleToWrite(roles: readonly MemberRole[], role: string, uid: string, who: Member): string {
  if (!isOwner(who)) throw new Error(ONLY_OWNER_CHANGES_ROLES);

  if (uid === who.uid) throw new Error(NOT_YOUR_OWN_ROLE);

  if (!givenRole(roles, role)) throw new Error(NO_SUCH_ROLE);

  return role;
}

/**
 * The role to keep as ticked on the Roles screen (docs/adr/0095), or the sentence that refuses: only by an owner or IT, and made
 * from a role this Keystone names that does not open everything, or that role itself. firestore.rules hold the same line.
 */
export function roleToSave(shipped: readonly MemberRole[], role: SavedRole, who: Member): SavedRole {
  if (!editsRoles(who, shipped)) throw new Error(ONLY_ADMINS_EDIT_ROLES);
  const from = shipped.find((r) => r.id === role.kind);
  const own = shipped.find((r) => r.id === role.id || r.formerly?.includes(role.id));

  if (!from || !canTick(from) || role.id === 'owner' || role.id === STAFF || (own && own !== from)) throw new Error(NO_SUCH_ROLE);

  return role;
}

/**
 * Refuses, with the sentence to show, unless this member may say whether `of` is an employee or an intern (docs/adr/0103):
 * the CEO and IT, never of a CEO. firestore.rules hold the same line.
 */
export function checkWorksAs(shipped: readonly MemberRole[], of: { owner: boolean; name: string }, who: Member): void {
  if (!editsRoles(who, shipped)) throw new Error(ONLY_ADMINS_SET_WORKS);

  if (of.owner) throw new Error(ceoIsEmployee(of.name));
}

/** The same of the departments a member is in (docs/adr/0108). */
export function checkDepartments(shipped: readonly MemberRole[], of: { owner: boolean; name: string }, who: Member): void {
  if (!editsRoles(who, shipped)) throw new Error(ONLY_ADMINS_SET_DEPARTMENTS);

  if (of.owner) throw new Error(ceoHasNoDepartment(of.name));
}
