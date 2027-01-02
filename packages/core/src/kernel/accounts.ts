import { CLOUD_LAYOUT } from './cloud-layout';
import type { JsonValue } from './schema';
import { isJsonObject, jsonText, type Member, type MemberRole, type PayoutAccount, type WorksAs } from './state';

// Who may open the company's records in the cloud, as every part sees them (docs/adr/0014, 0033): a member with their
// email, what the CEO asks for a new one, what a connected system lets the CEO give a member, the one test of "is this
// the CEO", and the sentences that refuse. The accounts themselves live with the sign-in, behind the `accounts`
// service (services.ts), which the platform provides.

/**
 * Whether this member is an owner, shown as the CEO. The one place the app asks; firestore.rules asks the same of the
 * member document (`owner(company)`), and is the judge.
 */
export const isOwner = (who: Pick<Member, 'role'> | null | undefined): boolean => who?.role === 'owner';

/** A member of the records in the cloud, with the email they sign in with ('' for one added by hand without it). */
export interface MemberAccount extends Member {
  email: string;
}

/** What the CEO gives for a new account: the person's name, their email, and the password they first sign in with. */
export interface NewAccount {
  name: string;
  email: string;
  password: string;
  /** The role they start with, one this Keystone names (`MemberRole.id`, docs/adr/0072). Staff when not given. */
  role?: string;
  /** The ID number of the intern it is for (docs/adr/0083). Not given for anyone else. */
  internId?: string;
}

/** An intern's issued ID card, as the ID Maker keeps it (docs/adr/0025). */
export interface InternCard {
  /** "APG-2026-102" */
  id: string;
  name: string;
}

/** An intern HR gave a last day in APG Onboard (docs/adr/0083). It may still be ahead. */
export interface InternEnded {
  id: string;
  /** Their last day: "2026-12-22". */
  endedOn: string;
}

/** What the CEO needs to know about interns to keep their accounts in step: their cards, newest first, and who has finished. */
export interface InternsKnown {
  cards: InternCard[];
  ended: InternEnded[];
}

/** The role every member has unless the CEO gives another: it opens every screen. */
export const STAFF = 'staff';

const ROLE_ID = /^[a-z][a-z0-9-]{1,40}$/;

/** Why a role cannot be offered, or null when it can. */
export function roleProblem(r: MemberRole): string | null {
  if (!ROLE_ID.test(r.id)) return `the id "${r.id}" must be lowercase letters, digits and dashes`;

  if (r.id === 'owner' || r.id === STAFF) return `"${r.id}" is Keystone's own`;

  if (!r.label.trim()) return 'it has no name';

  return null;
}

/** Whether the CEO may give this role: staff, or one this Keystone names. Never `owner`, which is made in the console. */
export const givenRole = (roles: readonly MemberRole[], role: string): boolean => role === STAFF || roles.some((r) => r.id === role);

/** Whether a role comes with what this grant gives, so nobody with the role is given it one by one. */
export const roleGives = (roles: readonly MemberRole[], role: string, field: string): boolean => roles.find((r) => r.id === role)?.gives?.includes(field) ?? false;

/** The cloud's lists a member's role leaves on the server (`MemberRole.withholds`), given what the CEO gave them. */
export const withheldFrom = (roles: readonly MemberRole[], role: string, grants: readonly string[]): string[] =>
  (roles.find((r) => r.id === role)?.withholds ?? []).flatMap((w) => (w.unless && grants.includes(w.unless) ? [] : [w.list]));

/**
 * A member's role as their member document holds it, read leniently: `owner`, a role this Keystone names, now or
 * formerly (`MemberRole.formerly`), or else staff. So a role typed by hand, or one a newer Keystone names, opens what staff open here, as it always has.
 * `made` is the role made on the Roles screen they were given, if any (docs/adr/0095): it goes before `v`, which holds the
 * role it was made from, and which they are again once that role is deleted. firestore.rules read both the same way.
 */
export function memberRoleOf(v: JsonValue | undefined, roles: readonly MemberRole[], made?: JsonValue): string {
  const role = jsonText(v);

  if (role === 'owner') return role;
  const own = roles.find((r) => r.kind && r.id === jsonText(made));

  return (own ?? roles.find((r) => r.id === role) ?? roles.find((r) => r.formerly?.includes(role)))?.id ?? STAFF;
}

/**
 * Whether a member is an employee or an intern (docs/adr/0103): what the CEO or IT said of them, or else an intern when the
 * account is for an intern's ID card, or else what their role says; undefined when nothing does. A CEO is an employee.
 */
export function worksAsOf(said: JsonValue | undefined, m: Pick<Member, 'role' | 'internId'>, roles: readonly MemberRole[]): WorksAs | undefined {
  if (isOwner(m)) return 'employee';

  if (said === 'employee' || said === 'intern') return said;

  return m.internId ? 'intern' : roles.find((r) => r.id === m.role)?.works;
}

/** What a member document keeps for this role: the role other APG systems know it as, and, for a role made on the Roles screen, its own id. */
export function roleKept(roles: readonly MemberRole[], role: string): { role: string; made?: string } {
  const kind = roles.find((r) => r.id === role)?.kind;

  return kind ? { role: kind, made: role } : { role };
}

// ---------- roles ticked on the Roles screen (docs/adr/0095) ----------

/** The lists a role may be refused: firestore.rules open each only to the roles whose screens work from it. */
export const ROLE_LISTS: readonly string[] = CLOUD_LAYOUT.byRole;

/**
 * A role as the Roles screen keeps it in the cloud (`keystone/apg/roles/<id>`): what was ticked. Under the id of a role this
 * Keystone names, it takes the place of what that role came with; under any other, it is a role of the company's own.
 */
export interface SavedRole {
  id: string;
  name: string;
  /** The role this Keystone names that it was made from; its own id when it is one of those. */
  kind: string;
  /** The screens it opens, by module id. */
  opens: readonly string[];
  /** The connected systems on its Home, by connector id; absent, every one, those added later too. */
  systems?: readonly string[];
  /** What its members may do without being given it one by one, by `MemberGrant.field`. */
  gives: readonly string[];
  /** The lists its screens work from, among `ROLE_LISTS`: what firestore.rules open to it. Every other one is refused. */
  lists: readonly string[];
}

const texts = (v: JsonValue | undefined): string[] => (Array.isArray(v) ? v.map(jsonText).filter(Boolean) : []);

/** A role as its document holds it, read leniently, or null for one that cannot be used. */
export function savedRoleOf(id: string, d: Record<string, JsonValue | undefined>): SavedRole | null {
  const name = jsonText(d.name).trim();
  const kind = jsonText(d.kind);

  if (!ROLE_ID.test(id) || !name || !kind) return null;

  return { id, name, kind, opens: texts(d.opens), ...(d.systems !== undefined && { systems: texts(d.systems) }), gives: texts(d.gives), lists: texts(d.lists) };
}

/** Whether a role may be changed on the Roles screen: not one that opens every screen, which nobody may be locked out of. */
export const canTick = (r: MemberRole): boolean => r.opens !== 'all';

/**
 * The roles in force: the ones this Keystone names, as they were last ticked, then the company's own by name. A saved
 * role made from one this Keystone does not name, or from one that opens everything, is left out.
 */
export function rolesInForce(named: readonly MemberRole[], saved: readonly SavedRole[]): MemberRole[] {
  const as = (s: SavedRole, r: Pick<MemberRole, 'id' | 'label' | 'formerly' | 'kind' | 'works'>): MemberRole => ({
    ...r, ticked: true, opens: s.opens, gives: s.gives, ...(s.systems && { systems: s.systems }),
    // Whoever the CEO gave Payroll is sent employees' days whatever their role: pay is worked out from them.
    withholds: ROLE_LISTS.flatMap((list) => (s.lists.includes(list) ? [] : [list === 'dtr' ? { list, unless: 'payroll' } : { list }])),
  });

  const known = named.map((r) => {
    const s = canTick(r) && saved.find((x) => x.id === r.id);

    return s ? as(s, { id: r.id, label: r.label, ...(r.formerly && { formerly: r.formerly }), ...(r.works && { works: r.works }) }) : r;
  });

  const own = saved.filter((s) => s.id !== 'owner' && s.id !== STAFF && !named.some((r) => r.id === s.id || r.formerly?.includes(s.id)) && named.some((r) => r.id === s.kind && canTick(r)));

  return [...known, ...own.map((s) => {
    const works = named.find((r) => r.id === s.kind)?.works;

    return as(s, { id: s.id, label: s.name, kind: s.kind, ...(works && { works }) });
  }).sort((a, b) => a.label.localeCompare(b.label))];
}

/** Whether this member may make and change roles: the CEO, and a role this Keystone names that opens every screen (IT). Giving one to a person is the CEO's alone. */
export const editsRoles = (who: Pick<Member, 'role'> | null | undefined, roles: readonly MemberRole[]): boolean =>
  !!who && (isOwner(who) || roles.some((r) => r.id === who.role && r.opens === 'all'));

/**
 * Something the CEO gives a staff member's account, kept as a yes-or-no field on their member document. A connected
 * system contributes one it reads from the member (`Connector.memberGrant`, docs/adr/0030); a module, a screen that
 * opens only for the members given it (`ModuleDef.grant`, docs/adr/0059), or more to do on one that opens for everyone
 * (`ModuleDef.memberGrant`, docs/adr/0084). The accounts screen and the platform know only this, never the part.
 */
export interface MemberGrant {
  /** The yes-or-no field kept on the member, which the connected system reads: letters only, never `role`, `name` or `email`. */
  field: string;
  /** Beside the role of a member who has it: "Attendance admin". */
  label: string;
  /** In a sentence, with its article: "an attendance admin". */
  as: string;
  /** What having it opens, to finish "… opens": "the attendance tracker's admin screens". */
  opens: string;
  /** What the CEO is asked first. `who` names the person, with their email when known. */
  asks: {
    give(who: string): string;
    take(who: string): string;
  };
  /**
   * A screen of the member's own (docs/adr/0059): the CEO does not open it either, so it is never given to an owner.
   * Without it, a CEO opens what the grant opens already.
   */
  personal?: boolean;
}

/** The departments a member document names, each once (docs/adr/0108), or none. */
export const memberDepartmentsOf = (v: JsonValue | undefined): string[] => [...new Set(texts(v))];

/** What a member document already holds; a grant is never kept under one of these. */
export const MEMBER_FIELDS = ['role', 'name', 'email', 'bank', 'signatory', 'internId', 'madeRole', 'worksAs', 'departments'] as const;

/** The same names to write by, so the platform spells none of them: `MEMBER_FIELD.role`. */
export const MEMBER_FIELD = { role: MEMBER_FIELDS[0], name: MEMBER_FIELDS[1], email: MEMBER_FIELDS[2], bank: MEMBER_FIELDS[3], signatory: MEMBER_FIELDS[4], internId: MEMBER_FIELDS[5], madeRole: MEMBER_FIELDS[6], worksAs: MEMBER_FIELDS[7], departments: MEMBER_FIELDS[8] } as const;

/**
 * A member's bank account as their member document holds it (docs/adr/0052), read leniently: absent unless it names at
 * least a bank and an account number.
 */
export function payoutAccountOf(v: JsonValue | undefined): PayoutAccount | undefined {
  if (!isJsonObject(v)) return undefined;
  const a = { bank: jsonText(v.bank), branch: jsonText(v.branch), name: jsonText(v.name), number: jsonText(v.number) };

  return a.bank && a.number ? a : undefined;
}

/** Why a grant cannot be contributed, or null when it can. */
export function grantProblem(g: MemberGrant): string | null {
  if (!/^[a-z][A-Za-z]{1,40}$/.test(g.field)) return `the field "${g.field}" must be letters, starting lowercase`;

  if (MEMBER_FIELDS.some((f) => f === g.field)) return `the field "${g.field}" is the member's own`;

  if (!g.label.trim() || !g.as.trim() || !g.opens.trim()) return 'it has no wording';

  return null;
}

/** The shortest password Keystone takes, for a new account or a changed one. Firebase itself takes 6. */
export const MIN_PASSWORD = 8;

// The sentences that refuse, said by the screen before it asks and by the platform when it is asked anyway.

export const ONLY_OWNER_MAKES = 'Only the CEO makes accounts.';
export const ONLY_OWNER_REMOVES = 'Only the CEO removes accounts.';
export const ONLY_OWNER_LINKS = 'Only the CEO links accounts to signatures.';
export const ONLY_OWNER_LINKS_CARDS = 'Only the CEO links accounts to ID cards.';
export const NOT_YOUR_OWN_ACCOUNT = 'You cannot remove your own account.';
export const CANNOT_KEEP_GRANT = 'This Keystone cannot keep that.';
export const ONLY_OWNER_CHANGES_ROLES = 'Only the CEO changes roles.';
export const NOT_YOUR_OWN_ROLE = 'You cannot change your own role.';
export const ONLY_ADMINS_EDIT_ROLES = 'Only the CEO and IT make and change roles.';
export const ONLY_ADMINS_SET_WORKS = 'Only the CEO and IT say who is an employee and who is an intern.';
export const ONLY_ADMINS_SET_DEPARTMENTS = 'Only the CEO and IT say which departments someone is in.';
export const NO_SUCH_ROLE = 'This Keystone has no such role.';

/** "Mark Reyes is the CEO. A CEO's role is changed in the Firebase console (docs/FIREBASE.md)." */
export const ceoRoleStays = (name: string) => `${name} is the CEO. A CEO's role is changed in the Firebase console (docs/FIREBASE.md).`;

/** "Mark Reyes is the CEO, and so an employee." */
export const ceoIsEmployee = (name: string) => `${name} is the CEO, and so an employee.`;

/** "Mark Reyes is the CEO, and in no one department." */
export const ceoHasNoDepartment = (name: string) => `${name} is the CEO, and in no one department.`;

/** "Jean Cruz and Ana Lim still have the role HR Desk. The CEO gives them another in User Accounts first." */
export const roleInUse = (role: string, names: readonly string[]) =>
  `${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} still have` : `${names[0]} still has`} the role ${role}. The CEO gives them another in User Accounts first.`;

/** "Only the CEO decides who opens the attendance tracker's admin screens." */
export const onlyOwnerGrants = (g: Pick<MemberGrant, 'opens'>) => `Only the CEO decides who opens ${g.opens}.`;
