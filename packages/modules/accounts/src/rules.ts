import {
  ceoHasNoDepartment, ceoIsEmployee, ceoRoleStays, count, editsRoles, givenRole, isOwner, KeystoneError, logged, MIN_PASSWORD, NO_SUCH_ROLE, NOT_YOUR_OWN_ACCOUNT, NOT_YOUR_OWN_ROLE, ONLY_ADMINS_SET_DEPARTMENTS, ONLY_ADMINS_SET_WORKS, ONLY_OWNER_CHANGES_ROLES, ONLY_OWNER_LINKS_CARDS, ONLY_OWNER_MAKES, ONLY_OWNER_REMOVES,
  onlyOwnerGrants, roleGives, roleLabel, shortDate, STAFF, today,
  type Change, type Ctx, type InternsKnown, type Member, type MemberAccount, type MemberGrant, type MemberRole, type NewAccount, type TerminalState, type WorksAs,
} from '@keystone/core';

// Who may open APG's records in the cloud, the CEO making an account for each staff member (docs/adr/0014), giving
// it a role (docs/adr/0072) and removing it (docs/adr/0015). The accounts themselves live with the sign-in, behind
// core's `accounts` service; these rules check what is asked for, word what the screen says, and log each account made
// or removed. The refusals the platform repeats
// when asked anyway are core's, so the two never drift.

/** This module's id, written once: its route, its ModuleDef.id. */
export const ID = 'accounts';
export const TAG = 'ACCT';

export const NO_SIGN_IN = 'This Keystone keeps its records on this computer, where nobody signs in, so there are no accounts to make.';
export const CLOUD_ONLY = 'Accounts come with APG\'s records in the cloud: there, the CEO makes one here for each staff member, and they sign in with it on any computer or phone.';

/** Whether this person makes accounts: the CEO, signed in to the cloud. */
export const makesAccounts = (ctx: Ctx) => isOwner(ctx.who);

/** The CEO first, then everyone by name. */
export const membersInOrder = (members: MemberAccount[]) =>
  [...members].sort((a, b) => Number(isOwner(b)) - Number(isOwner(a)) || a.name.localeCompare(b.name));

/** Every member, for the filter over the register. */
export const EVERYONE = 'all';

/**
 * The filter over the register: everyone, then each role someone has but the CEO's, by its name and how many have it, staff
 * first and the rest in the order this Keystone names them. With one kind of member there is nothing to choose.
 */
export function roleFilters(members: MemberAccount[], roles: readonly MemberRole[] = []): { value: string; label: string; count: number }[] {
  const named = [STAFF, ...roles.map((r) => r.id)].flatMap((id) => {
    const of = members.filter((m) => filterOf(m, roles) === id);

    return of.length ? [{ value: id, label: roleLabel(of[0], roles), count: of.length }] : [];
  });

  return named.length > 1 ? [{ value: EVERYONE, label: 'Everyone', count: members.length }, ...named] : [];
}

/** The filter a member is under: their role, staff for one this Keystone does not name, and none but everyone's for a CEO. */
export const filterOf = (m: MemberAccount, roles: readonly MemberRole[] = []): string => (isOwner(m) ? EVERYONE : roles.find((r) => r.id === m.role)?.id ?? STAFF);

/** The line under the screen's title. `members` is null until they have been read. */
export function accountsLine(members: MemberAccount[] | null, ctx: Ctx, roles: readonly MemberRole[] = []): string {
  if (!ctx.who) return NO_SIGN_IN;
  const who = members ? `${count(members.length, 'person', 'people')} can open APG's records.` : 'Who can open APG\'s records.';

  if (makesAccounts(ctx)) return `${who} Make an account for each new staff member.`;

  return `${who} ${ONLY_OWNER_MAKES}${editsRoles(ctx.who, roles) ? ' You may say who is an employee and who is an intern, and which departments they are in.' : ''}`;
}

// ---------- making an account ----------

export interface AccountDraft {
  name: string;
  email: string;
  password: string;
  /** Staff, or a role this Keystone names (docs/adr/0072). */
  role: string;
  /** The ID number of the intern it is for (docs/adr/0083), or '' for anyone else. */
  internId?: string;
}

/** A blank form. Where this Keystone names roles, none is picked: the CEO chooses one (docs/adr/0092). */
export const newAccountDraft = (roles: readonly MemberRole[] = []): AccountDraft => ({ name: '', email: '', password: '', role: roles.length ? '' : STAFF, internId: '' });

/** One line with single spaces. */
const clean = (x: string) => x.trim().replace(/\s+/g, ' ');

/** Something, an @, something with a dot: enough to catch a slip. The sign-in service checks the rest. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The account to make from the CEO's form, or the sentence saying what to fix. The password is kept as typed. `roles`
 * are the ones this Keystone names besides staff; a staff account names no role, as it never did.
 */
export function checkAccount(d: AccountDraft, members: MemberAccount[], ctx: Ctx, roles: readonly MemberRole[] = []): NewAccount {
  if (!makesAccounts(ctx)) throw new KeystoneError(ONLY_OWNER_MAKES);
  const name = clean(d.name);
  const email = d.email.trim().toLowerCase();

  if (!name) throw new KeystoneError('Enter the person\'s name, as Keystone should show it.', 'name');

  if (!EMAIL.test(email)) throw new KeystoneError('Enter the email they will sign in with, like ana.cruz@alphapremiergroup.com.', 'email');
  const taken = members.find((m) => m.email.toLowerCase() === email);

  if (taken) throw new KeystoneError(`${email} already has an account: ${taken.name}.`, 'email');

  if (d.password.length < MIN_PASSWORD) throw new KeystoneError(`The password needs at least ${MIN_PASSWORD} characters.`, 'password');

  if (!givenRole(roles, d.role)) throw new KeystoneError('Choose a role from the list.', 'role');

  checkCard(d.internId ?? '', members);

  return { name, email, password: d.password, ...(d.role !== STAFF && { role: d.role }), ...(d.internId && { internId: d.internId }) };
}

/** Refuses an ID card another account is already for: one person, one account. */
function checkCard(internId: string, members: readonly MemberAccount[], but?: MemberAccount): void {
  const taken = internId && members.find((m) => m.internId === internId && m.uid !== but?.uid);

  if (taken) throw new KeystoneError(`${internId} is already ${taken.name}'s account.`, 'internId');
}

/** A role in the middle of a sentence: "staff", or a named role as it is written, "HR Intern". */
const roleInSentence = (m: Pick<Member, 'role'>, roles: readonly MemberRole[]) =>
  (roles.some((r) => r.id === m.role) ? roleLabel(m, roles) : roleLabel(m).toLowerCase());

/** Logs the account the CEO made. The log, which every member reads, names the person and their email, never the password. */
export function accountMade(s: TerminalState, account: MemberAccount, ctx: Ctx, roles: readonly MemberRole[] = []): Change<MemberAccount> {
  return {
    state: logged(s, TAG, `Account made for ${account.name} (${account.email}), ${roleInSentence(account, roles)}.`, ctx),
    record: account,
    message: `${account.name} can now sign in as ${account.email}.`,
  };
}

// ---------- removing an account ----------

/** The person and, when known, their email: "Ana Cruz (ana.cruz@alphapremiergroup.com)". */
const named = (m: MemberAccount) => (m.email ? `${m.name} (${m.email})` : m.name);

/** Why the CEO may not remove this account here, or null when they may: staff only, and never their own. */
export function removeRefusal(m: MemberAccount, ctx: Ctx): string | null {
  if (!makesAccounts(ctx)) return ONLY_OWNER_REMOVES;

  if (m.uid === ctx.who?.uid) return NOT_YOUR_OWN_ACCOUNT;

  if (isOwner(m)) return `${m.name} is the CEO. A CEO's account is removed in the Firebase console (docs/FIREBASE.md).`;

  return null;
}

/** Refuses, with the sentence to show, unless the CEO may remove this account. */
export function checkRemoval(m: MemberAccount, ctx: Ctx): void {
  const refusal = removeRefusal(m, ctx);

  if (refusal) throw new KeystoneError(refusal);
}

/** What the CEO is asked before removing an account. */
export const removalQuestion = (m: MemberAccount) =>
  `${named(m)} can no longer open APG's records, on any computer or phone. What they filed keeps their name. `
  + 'Their sign-in stays but opens nothing; to let them back in, add them again in the Firebase console (docs/FIREBASE.md).';

/** Logs the account the CEO removed. */
export function accountRemoved(s: TerminalState, m: MemberAccount, ctx: Ctx): Change<MemberAccount> {
  return {
    state: logged(s, TAG, `Account removed for ${named(m)}; they can no longer open APG's records.`, ctx),
    record: m,
    message: `${m.name} can no longer open APG's records.`,
  };
}

// ---------- what a connected system lets the CEO give a member ----------

/** Whether the member has what this grant gives. */
export const hasGrant = (m: MemberAccount, g: MemberGrant) => m.grants?.includes(g.field) ?? false;

/**
 * Why the CEO may not change this here, or null when they may. A CEO opens everything a grant opens already, so there
 * is nothing to give or take, and so does a member whose role comes with it (docs/adr/0084); a screen of a member's own (`MemberGrant.personal`, docs/adr/0059) is a staff member's.
 */
export function grantRefusal(m: MemberAccount, g: MemberGrant, ctx: Ctx, roles: readonly MemberRole[] = []): string | null {
  if (!makesAccounts(ctx)) return onlyOwnerGrants(g);

  if (isOwner(m)) return g.personal ? `${m.name} is the CEO; ${g.opens} is given to staff.` : `${m.name} is the CEO, who opens ${g.opens} already.`;

  if (roleGives(roles, m.role, g.field)) return `${m.name} opens ${g.opens} already, as ${roleLabel(m, roles)}.`;

  return null;
}

/**
 * The row menu's item and the question's button, giving it or taking it back: "Make <label>", "Remove as <label>"; for
 * a screen of their own, "Give <label>", "Take back <label>".
 */
export function grantAction(m: MemberAccount, g: MemberGrant): string {
  if (g.personal) return hasGrant(m, g) ? `Take back ${g.label}` : `Give ${g.label}`;

  return hasGrant(m, g) ? `Remove as ${g.label.toLowerCase()}` : `Make ${g.label.toLowerCase()}`;
}

/**
 * The question's title, with the person's name: "Make <name> <as>?", "Remove <name> as <label>?"; for a screen of their
 * own, "Give <name> <label>?", "Take <label> back from <name>?".
 */
export function grantTitle(m: MemberAccount, g: MemberGrant): string {
  if (g.personal) return hasGrant(m, g) ? `Take ${g.label} back from ${m.name}?` : `Give ${m.name} ${g.label}?`;

  return hasGrant(m, g) ? `Remove ${m.name} as ${g.label.toLowerCase()}?` : `Make ${m.name} ${g.as}?`;
}

/** What the CEO is asked before giving it, or taking it back, in the connected system's own words. */
export const grantQuestion = (m: MemberAccount, g: MemberGrant) => (hasGrant(m, g) ? g.asks.take(named(m)) : g.asks.give(named(m)));

/** Logs what the CEO gave a member, or took back. */
export function grantSet(s: TerminalState, m: MemberAccount, g: MemberGrant, on: boolean, ctx: Ctx): Change<MemberAccount> {
  const refusal = grantRefusal(m, g, ctx);

  if (refusal) throw new KeystoneError(refusal);
  const others = (m.grants ?? []).filter((f) => f !== g.field);
  const record: MemberAccount = { ...m, grants: on ? [...others, g.field] : others };

  return {
    state: logged(s, TAG, on ? `${named(m)} made ${g.as}.` : `${named(m)} is no longer ${g.as}.`, ctx),
    record,
    message: on ? `${m.name} can now open ${g.opens}.` : `${m.name} no longer opens ${g.opens}.`,
  };
}

// ---------- a member's role (docs/adr/0072) ----------

/** The roles the CEO picks from: the ones this Keystone names, then staff, which opens the most (docs/adr/0092). */
export const roleOptions = (roles: readonly MemberRole[]) => [...roles.map((r) => ({ value: r.id, label: r.label })), { value: STAFF, label: roleLabel({ role: STAFF }) }];

/** "Home", "Home and Directory", "Home, Directory and My Profile". */
const listed = (names: readonly string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/**
 * What a role opens, said under the list the CEO picks from, with the installed screens' titles in rail order: "Opens
 * every screen." for staff, or "Opens only Home, Directory, My Profile and User Accounts." What the role comes with is said
 * after: "Also an excuse letters approver." Then the connected systems on its Home, where not all are (docs/adr/0092):
 * "On Home: APG List-It and APG Post-It."
 */
export function roleOpens(
  role: string, roles: readonly MemberRole[], screens: readonly { id: string; title: string }[], grants: readonly MemberGrant[] = [],
  connectors: readonly { id: string; name: string }[] = [],
): string {
  if (!role) return 'Decides which screens and systems they open.';
  const named = roles.find((r) => r.id === role);
  const opens = named?.opens ?? 'all';
  const systems = named?.systems ?? 'all';
  const shortcuts = connectors.flatMap((c) => (systems !== 'all' && systems.includes(c.id) ? [c.name] : []));
  const given = grants.flatMap((g) => (roleGives(roles, role, g.field) ? [g.as] : []));
  const also = (given.length ? ` Also ${listed(given)}.` : '') + (shortcuts.length ? ` On Home: ${listed(shortcuts)}.` : '');

  if (opens === 'all') return `Opens every screen.${also}`;
  const titles = screens.flatMap((s) => (opens.includes(s.id) ? [s.title] : []));

  return (titles.length ? `Opens only ${listed(titles)}.` : 'Opens none of the screens installed here.') + also;
}

/** Why the CEO may not change this member's role here, or null when they may: never their own, never a CEO's. */
export function roleRefusal(m: MemberAccount, ctx: Ctx): string | null {
  if (!makesAccounts(ctx)) return ONLY_OWNER_CHANGES_ROLES;

  if (m.uid === ctx.who?.uid) return NOT_YOUR_OWN_ROLE;

  if (isOwner(m)) return ceoRoleStays(m.name);

  return null;
}

/** The role to give, or the sentence saying why not: one the CEO may change, to a role this Keystone names, and not the one they have. */
export function checkRoleChange(m: MemberAccount, role: string, roles: readonly MemberRole[], ctx: Ctx): string {
  const refusal = roleRefusal(m, ctx);

  if (refusal) throw new KeystoneError(refusal);

  if (!givenRole(roles, role)) throw new KeystoneError(NO_SUCH_ROLE, 'role');

  if (role === m.role) throw new KeystoneError(`${m.name} is ${roleInSentence(m, roles)} already. Choose another role.`, 'role');

  return role;
}

/** Logs the role the CEO gave a member. Their screens follow from their next start, when the role is read. */
export function roleChanged(s: TerminalState, m: MemberAccount, role: string, roles: readonly MemberRole[], ctx: Ctx): Change<MemberAccount> {
  const record: MemberAccount = { ...m, role: checkRoleChange(m, role, roles, ctx) };
  const now = roleLabel(record, roles);

  return {
    state: logged(s, TAG, `Role of ${named(m)} changed from ${roleLabel(m, roles)} to ${now}.`, ctx),
    record,
    message: `${m.name}'s role is now ${now}. It takes effect the next time they open Keystone.`,
  };
}

// ---------- an employee or an intern (docs/adr/0103) ----------

export const WORKS_AS: readonly WorksAs[] = ['employee', 'intern'];

/**
 * What a member's row says under their role: "Employee", "Intern", or, to whoever may set it, that nobody has. Nothing for a CEO,
 * nor for the role named Intern, which says it already.
 */
export function worksAsNote(m: MemberAccount, ctx: Ctx, roles: readonly MemberRole[]): string | null {
  if (isOwner(m)) return null;

  if (!m.worksAs) return editsRoles(ctx.who, roles) ? 'Employee or intern not set' : null;
  const says = m.worksAs === 'employee' ? 'Employee' : 'Intern';

  return says === roleLabel(m, roles) ? null : says;
}

const AS: Record<WorksAs, string> = { employee: 'an employee', intern: 'an intern' };

/** Why this person may not say it of this member, or null when they may: the CEO and IT, of anyone but a CEO, themselves too. */
export function worksAsRefusal(m: MemberAccount, ctx: Ctx, roles: readonly MemberRole[]): string | null {
  if (!editsRoles(ctx.who, roles)) return ONLY_ADMINS_SET_WORKS;

  return isOwner(m) ? ceoIsEmployee(m.name) : null;
}

/** The row menu's item and the question's button: "Set as employee". */
export const worksAsAction = (to: WorksAs) => `Set as ${to}`;

export const worksAsTitle = (m: MemberAccount, to: WorksAs) => `Set ${m.name} as ${AS[to]}?`;

export const worksAsQuestion = (m: MemberAccount, to: WorksAs) =>
  `${named(m)} is ${AS[to]} of the company. It decides who their papers, like excuse letters, are addressed to. Their role and what they open stay the same.`;

/** Logs whether the CEO or IT said a member is an employee or an intern. */
export function worksAsSet(s: TerminalState, m: MemberAccount, to: WorksAs, ctx: Ctx, roles: readonly MemberRole[]): Change<MemberAccount> {
  const refusal = worksAsRefusal(m, ctx, roles);

  if (refusal) throw new KeystoneError(refusal);

  return { state: logged(s, TAG, `${named(m)} set as ${AS[to]}.`, ctx), record: { ...m, worksAs: to }, message: `${m.name} is now ${AS[to]}.` };
}

// ---------- the departments someone is in (docs/adr/0108) ----------

/** Why this person may not say it of this member, or null when they may: the CEO and IT, of anyone but a CEO, themselves too. */
export function departmentsRefusal(m: MemberAccount, ctx: Ctx, roles: readonly MemberRole[]): string | null {
  if (!editsRoles(ctx.who, roles)) return ONLY_ADMINS_SET_DEPARTMENTS;

  return isOwner(m) ? ceoHasNoDepartment(m.name) : null;
}

/** The company's departments to tick, and any they are in though it is no longer set. */
export const departmentChoices = (m: MemberAccount, departments: readonly string[]): string[] => [...new Set([...departments, ...(m.departments ?? [])])];

/** "HR and Marketing" */
export const departmentsText = (departments: readonly string[]) =>
  (departments.length > 1 ? `${departments.slice(0, -1).join(', ')} and ${departments[departments.length - 1]}` : departments[0] ?? 'no department');

/** Logs which departments the CEO or IT said a member is in. */
export function departmentsSet(s: TerminalState, m: MemberAccount, departments: readonly string[], ctx: Ctx, roles: readonly MemberRole[]): Change<MemberAccount> {
  const refusal = departmentsRefusal(m, ctx, roles);

  if (refusal) throw new KeystoneError(refusal);
  const { departments: _, ...rest } = m;
  const text = departmentsText(departments);

  return { state: logged(s, TAG, `${named(m)} set in ${text}.`, ctx), record: departments.length ? { ...rest, departments: [...departments] } : rest, message: `${m.name} is now in ${text}.` };
}

// ---------- an intern's account (docs/adr/0083) ----------

export const NO_CARD = 'Not an intern';

/**
 * The ID cards to pick from: "Not an intern", then the interns whose card no other account is for, newest first. A new
 * account is offered only those still here; an account already made (`of`), those who finished too, so the CEO is
 * reminded of one kept from before.
 */
export function cardOptions(known: InternsKnown, members: readonly MemberAccount[], ctx: Ctx, of?: MemberAccount): { value: string; label: string }[] {
  const own = of?.internId ?? '';
  const taken = new Set(members.flatMap((m) => (m.internId === own ? [] : [m.internId])));
  // A last day still ahead is an intern still here.
  const over = new Set(known.ended.flatMap((e) => (e.endedOn <= today(ctx) ? [e.id] : [])));
  const cards = known.cards.filter((c) => !taken.has(c.id) && (of || !over.has(c.id)));
  // A card taken out of the ID Maker since keeps its number here, so opening the form changes nothing.
  const gone = own && !cards.some((c) => c.id === own) ? [{ value: own, label: own }] : [];

  return [{ value: '', label: NO_CARD }, ...gone, ...cards.map((c) => ({ value: c.id, label: `${c.name} · ${c.id}${over.has(c.id) ? ' · finished' : ''}` }))];
}

/**
 * This account's intern's last day, once it has come, or null: not an intern's, or they are still coming in. HR may set
 * a last day ahead, and an intern past their hours still comes in until theirs. Never for the CEO.
 */
export function finishedOn(m: MemberAccount, known: InternsKnown | null, ctx: Ctx): string | null {
  const on = m.internId && !isOwner(m) ? known?.ended.find((e) => e.id === m.internId)?.endedOn : undefined;

  return on && on <= today(ctx) ? on : null;
}

/** "Internship finished Dec 22, 2026" */
export const finishedNote = (endedOn: string) => `Internship finished ${shortDate(endedOn)}`;

/** What reminds the CEO of accounts finished interns still have, or null with none: a title, and who and when. */
export function finishedReminder(members: readonly MemberAccount[], known: InternsKnown | null, ctx: Ctx): { title: string; body: string } | null {
  if (!makesAccounts(ctx)) return null;

  const still = members.flatMap((m) => {
    const on = finishedOn(m, known, ctx);

    return on ? [`${m.name} finished on ${shortDate(on)}.`] : [];
  });

  if (!still.length) return null;

  return {
    title: `${count(still.length, 'finished intern')} still ${still.length === 1 ? 'has' : 'have'} an account`,
    body: `${still.join(' ')} Remove an account from the menu on its row when they no longer need it.`,
  };
}

/** The card to link, or null for none, or the sentence saying why not. */
export function checkCardChange(m: MemberAccount, internId: string, members: readonly MemberAccount[], ctx: Ctx): string | null {
  if (!makesAccounts(ctx)) throw new KeystoneError(ONLY_OWNER_LINKS_CARDS);
  checkCard(internId, members, m);

  return internId || null;
}

/** Logs which intern the CEO said an account is for. */
export function cardChanged(s: TerminalState, m: MemberAccount, internId: string | null, ctx: Ctx): Change<MemberAccount> {
  const { internId: _before, ...rest } = m;

  return {
    state: logged(s, TAG, internId ? `${named(m)} linked to ID card ${internId}.` : `${named(m)} is no longer linked to an ID card.`, ctx),
    record: internId ? { ...rest, internId } : rest,
    message: internId ? `${m.name}'s account is for ${internId}.` : `${m.name}'s account is for no intern.`,
  };
}
