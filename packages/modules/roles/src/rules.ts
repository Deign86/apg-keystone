import {
  canTick, editsRoles, KeystoneError, logged, ONLY_ADMINS_EDIT_ROLES, ROLE_LISTS, roleInUse, roleLabel,
  type Change, type Ctx, type Member, type MemberAccount, type MemberGrant, type MemberRole, type SavedRole, type TerminalState,
} from '@keystone/core';

// What each kind of account opens (docs/adr/0095): the roles Keystone came with, and the company's own, each with the screens and
// connected systems ticked for it. The roles themselves live in the cloud, behind core's `roles` service; these rules word
// what the screen offers and says, check what is asked for, and log it. Who has which role is User Accounts' and the CEO's.

/** This module's id, written once: its route, its ModuleDef.id. */
export const ID = 'roles';
export const TAG = 'ROLE';

export const NO_SIGN_IN = 'This Keystone keeps its records on this computer, where nobody signs in, so every screen opens and there are no roles.';
export const CLOUD_ONLY = 'Roles come with APG\'s records in the cloud: there, the CEO and IT tick what each kind of account opens.';
export const LINE = 'What each kind of account opens. The CEO gives a person their role in User Accounts.';

/** What the rules read of an installed screen: what it is called, where it sits, and what it says of roles. */
export interface Screen {
  id: string;
  title: string;
  section?: string;
  settings?: string;
  soon?: boolean;
  reads?: readonly string[];
  opensTo?: 'everyone' | 'full' | 'admins';
  grant?: MemberGrant;
  memberGrant?: MemberGrant;
}

/** One box to tick: a screen by its id, what a role may do by its grant's field, or a connected system by its id. */
export interface Tick {
  of: 'opens' | 'gives' | 'systems';
  id: string;
  label: string;
}

export interface TickGroup {
  title: string;
  ticks: Tick[];
}

/**
 * The boxes for a role, in groups: the screens under the rail's own headings, then the pages of Settings, then the connected
 * systems. A screen every role opens has none, nor one only the CEO and IT open. A screen given to members one by one is
 * ticked as what gives it; one that is a member's own (`MemberGrant.personal`) stays the CEO's to give to a person.
 */
export function tickGroups(
  screens: readonly Screen[], sections: readonly { id: string; title: string }[], systems: readonly { id: string; name: string }[],
): TickGroup[] {
  const offered = screens.filter((m) => !m.opensTo && !m.soon && !m.grant?.personal);

  const ticks = (of: Screen[]) => of.flatMap((m): Tick[] => [
    m.grant ? { of: 'gives', id: m.grant.field, label: m.title } : { of: 'opens', id: m.id, label: m.title },
    ...(m.memberGrant ? [{ of: 'gives' as const, id: m.memberGrant.field, label: `Answer ${m.title}` }] : []),
  ]);

  const known = sections.map((s) => s.id);

  return [
    { title: 'General', ticks: ticks(offered.filter((m) => !m.settings && !known.includes(m.section ?? ''))) },
    ...sections.map((s) => ({ title: s.title, ticks: ticks(offered.filter((m) => !m.settings && m.section === s.id)) })),
    { title: 'Settings', ticks: ticks(offered.filter((m) => m.settings)) },
    { title: 'Connected systems on Home', ticks: systems.map((s): Tick => ({ of: 'systems', id: s.id, label: s.name })) },
  ].filter((g) => g.ticks.length > 0);
}

// ---------- the list ----------

/** A role as the list shows it. `role` is absent for the ones nobody changes: the CEO, IT and staff. */
export interface RoleRow {
  id: string;
  name: string;
  opens: string;
  people: string[];
  role?: MemberRole;
}

const names = (members: readonly MemberAccount[], id: string) => members.flatMap((m) => (m.role === id ? [m.name] : [])).sort((a, b) => a.localeCompare(b));

/** "Home", "Home and Directory", "Home, Directory and My Profile". */
export const listed = (xs: readonly string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** The titles of the screens ticked for a role, in the order of the boxes. */
const titlesOf = (d: Pick<RoleDraft, 'opens' | 'gives'>, groups: readonly TickGroup[]) =>
  groups.flatMap((g) => g.ticks.flatMap((t) => (t.of !== 'systems' && d[t.of].includes(t.id) ? [t.label] : [])));

/** What a role opens beside what everyone does, in the list. */
export const opensLine = (r: MemberRole, groups: readonly TickGroup[]): string => listed(titlesOf(draftOf(r, groups), groups)) || 'Only what everyone opens';

/** Every role: the CEO first, then those that open everything, those to tick, and staff, for whoever has none yet. */
export function roleRows(roles: readonly MemberRole[], members: readonly MemberAccount[], groups: readonly TickGroup[]): RoleRow[] {
  return [
    { id: 'owner', name: roleLabel({ role: 'owner' }), opens: 'Everything, always', people: names(members, 'owner') },
    ...roles.flatMap((r) => (canTick(r) ? [] : [{ id: r.id, name: r.label, opens: 'Everything, always', people: names(members, r.id) }])),
    ...roles.flatMap((r) => (canTick(r) ? [{ id: r.id, name: r.label, opens: opensLine(r, groups), people: names(members, r.id), role: r }] : [])),
    { id: 'staff', name: roleLabel({ role: 'staff' }), opens: 'Every screen but the ones the CEO gives a person. For an account with no role yet', people: names(members, 'staff') },
  ];
}

// ---------- the form ----------

export interface RoleDraft {
  /** The role being changed; absent for a new one. */
  editing?: string;
  name: string;
  /** The role a new one starts as a copy of, by id; '' until one is picked. */
  from: string;
  opens: string[];
  gives: string[];
  systems: string[];
}

/** What is ticked for a role now. A role with every connected system has a tick on each. */
export function draftOf(r: MemberRole, groups: readonly TickGroup[]): RoleDraft {
  const all = groups.flatMap((g) => g.ticks.flatMap((t) => (t.of === 'systems' ? [t.id] : [])));
  const systems = r.systems ?? 'all';

  return { editing: r.id, name: r.label, from: r.id, opens: r.opens === 'all' ? [] : [...r.opens], gives: [...(r.gives ?? [])], systems: systems === 'all' ? all : [...systems] };
}

/** A blank new role: nothing is ticked until the role it starts from is picked, so none is given more by a slip. */
export const NEW_ROLE: RoleDraft = { name: '', from: '', opens: [], gives: [], systems: [] };

/** A new role, starting as a copy of this one, with the name typed so far. */
export const newRoleFrom = (r: MemberRole, groups: readonly TickGroup[], name = ''): RoleDraft => ({ ...draftOf(r, groups), editing: undefined, name });

/** The draft with one box ticked or not. */
export const withTick = (d: RoleDraft, t: Tick, on: boolean): RoleDraft => ({ ...d, [t.of]: on ? [...d[t.of], t.id] : d[t.of].filter((x) => x !== t.id) });

/** One line with single spaces. */
const clean = (x: string) => x.trim().replace(/\s+/g, ' ');

/** The longest name of a role: what a line of the rail's foot holds. */
export const MAX_NAME = 40;

/** A role's id from its name, "Executive Assistant" as executive-assistant, that no other role has or had. */
export function roleId(name: string, roles: readonly MemberRole[]): string {
  const letters = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 32).replace(/-+$/, '');
  const base = letters.length > 1 ? letters : 'role';
  const taken = new Set(['owner', 'staff', ...roles.flatMap((r) => [r.id, ...(r.formerly ?? [])])]);

  for (let n = 1; ; n += 1) {
    const id = n === 1 ? base : `${base}-${n}`;

    if (!taken.has(id)) return id;
  }
}

/**
 * The role to keep from the form, or the sentence saying what to fix. `screens` are the installed ones: the lists the ticked
 * ones work from (`ModuleDef.reads`) go with the role, and are what firestore.rules open to it. A tick for a part this build
 * does not have is kept as it was. With every connected system ticked none is named, so one added later shows too.
 */
export function checkRole(d: RoleDraft, roles: readonly MemberRole[], screens: readonly Screen[], groups: readonly TickGroup[], who: Member | undefined): SavedRole {
  if (!editsRoles(who, roles)) throw new KeystoneError(ONLY_ADMINS_EDIT_ROLES);
  const from = roles.find((r) => r.id === (d.editing ?? d.from));

  if (!from || !canTick(from)) throw new KeystoneError('Choose a role to start from.', 'from');
  const name = clean(d.name);

  if (!name) throw new KeystoneError('Enter the role\'s name, like Executive Assistant.', 'name');

  if (name.length > MAX_NAME) throw new KeystoneError(`Keep the name to ${MAX_NAME} characters.`, 'name');
  const same = (label: string) => label.toLowerCase() === name.toLowerCase();
  const taken = [roleLabel({ role: 'owner' }), roleLabel({ role: 'staff' }), ...roles.flatMap((r) => (r.id === d.editing ? [] : [r.label]))].find(same);

  if (taken) throw new KeystoneError(`There is a role named ${taken} already.`, 'name');
  const opened = screens.filter((m) => (m.grant ? d.gives.includes(m.grant.field) : m.opensTo === 'everyone' || (!m.opensTo && d.opens.includes(m.id))));
  const every = groups.flatMap((g) => g.ticks).every((t) => t.of !== 'systems' || d.systems.includes(t.id));

  return {
    id: d.editing ?? roleId(name, roles), name, kind: from.kind ?? from.id, opens: [...new Set(d.opens)], gives: [...new Set(d.gives)],
    ...(!every && { systems: [...new Set(d.systems)] }), lists: ROLE_LISTS.filter((l) => opened.some((m) => m.reads?.includes(l))),
  };
}

/** Logs a role made or changed, with what it opens now. */
export function roleSaved(s: TerminalState, role: SavedRole, made: boolean, groups: readonly TickGroup[], ctx: Ctx): Change<SavedRole> {
  const opens = listed(titlesOf({ opens: [...role.opens], gives: [...role.gives] }, groups)) || 'only what everyone opens';

  return {
    state: logged(s, TAG, `Role ${role.name} ${made ? 'made' : 'changed'}. It opens ${opens}.`, ctx),
    record: role,
    message: made ? `${role.name} is ready. The CEO gives it to a person in User Accounts.` : `${role.name} is changed. It takes effect the next time each person opens Keystone.`,
  };
}

/** Why this role cannot be deleted, or null when it can: not while someone has it. */
export const deleteRefusal = (row: RoleRow): string | null => (row.people.length ? roleInUse(row.name, row.people) : null);

/** Logs a role of the company's own deleted, or one Keystone came with put back as it came. */
export function roleTakenBack(s: TerminalState, r: MemberRole, ctx: Ctx): Change<MemberRole> {
  const said = r.kind ? `Role ${r.label} deleted.` : `Role ${r.label} put back as Keystone came with it.`;

  return { state: logged(s, TAG, said, ctx), record: r, message: r.kind ? `${r.label} is deleted.` : `${r.label} opens what it first did.` };
}
