import type { JsonValue } from './schema';
import { isJsonObject, jsonText, type Member, type MemberRole, type PayoutAccount } from './state';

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

/** Why a role cannot be offered, or null when it can. */
export function roleProblem(r: MemberRole): string | null {
  if (!/^[a-z][a-z-]{1,40}$/.test(r.id)) return `the id "${r.id}" must be lowercase letters and dashes`;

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
 */
export function memberRoleOf(v: JsonValue | undefined, roles: readonly MemberRole[]): string {
  const role = jsonText(v);

  if (role === 'owner') return role;

  return (roles.find((r) => r.id === role) ?? roles.find((r) => r.formerly?.includes(role)))?.id ?? STAFF;
}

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

/** What a member document already holds; a grant is never kept under one of these. */
export const MEMBER_FIELDS = ['role', 'name', 'email', 'bank', 'signatory', 'internId'] as const;

/** The same names to write by, so the platform spells none of them: `MEMBER_FIELD.role`. */
export const MEMBER_FIELD = { role: MEMBER_FIELDS[0], name: MEMBER_FIELDS[1], email: MEMBER_FIELDS[2], bank: MEMBER_FIELDS[3], signatory: MEMBER_FIELDS[4], internId: MEMBER_FIELDS[5] } as const;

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
export const NO_SUCH_ROLE = 'This Keystone has no such role.';

/** "Mark Reyes is the CEO. A CEO's role is changed in the Firebase console (docs/FIREBASE.md)." */
export const ceoRoleStays = (name: string) => `${name} is the CEO. A CEO's role is changed in the Firebase console (docs/FIREBASE.md).`;

/** "Only the CEO decides who opens the attendance tracker's admin screens." */
export const onlyOwnerGrants = (g: Pick<MemberGrant, 'opens'>) => `Only the CEO decides who opens ${g.opens}.`;
