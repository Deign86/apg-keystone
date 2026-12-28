import type { ComponentType } from 'react';
import type { RailIcon, RailSection } from './rail-layout';
import type { SettingsGroupId } from './settings-layout';
import {
  CLOUD_LAYOUT, COLLECTIONS, DRAFT_DOCUMENTS, editsRoles, grantProblem, isOwner, roleProblem, validateConnector, type Connector, type Ctx, type DocumentLayout, type Figure, type Finding, type Member, type MemberGrant, type MemberRole, type RecordDocuments, type Reference,
  type RecordType, type ServiceContracts, type ServiceName, type ServiceProviders, type TerminalState, type WaitingItem,
} from '@keystone/core';

/**
 * What a module may ask of the app. Modules never import each other; when one needs
 * another (Overview opening a voucher), it goes through this, and `has` tells it
 * whether that module is installed at all.
 */
export interface ModuleApp {
  go(moduleId: string): void;
  has(moduleId: string): boolean;
  /** Puts a draft where a module's form will pick it up next time it opens. */
  setDraft<T>(key: string, draft: T): void;
  /** A service another module or the platform provides (see SERVICES in @keystone/core), or undefined if nobody does. */
  service<N extends ServiceName>(name: N): ServiceContracts[N] | undefined;
  state: TerminalState;
  ctx: Ctx;
}

/**
 * A screen in Keystone, and everything it contributes to the rest of the app.
 * Overview, Home and Activity are built from these contributions, so taking a
 * module out removes its contributions with it and nothing else changes.
 */
export interface ModuleDef {
  /** Stable id: the route (#vouchers). Lowercase letters, digits, dashes. */
  id: string;
  title: string;
  /** The line on its home-screen tile. */
  blurb: string;
  /** Its place within its section of the rail (`section`); the rail numbers screens 0–9 for ⌘/Ctrl+number in rail order. */
  order: number;
  Screen: ComponentType;
  /** Not open to everyone yet: marked "Soon" in the rail, its screen says so (`comingSoon`, docs/adr/0017). */
  soon?: boolean;
  /**
   * Installed, but opened by nobody (docs/adr/0082): its work is done in another APG system now. No rail entry, tile,
   * figure, finding, waiting item, "New …" button, log filter or address, whoever is signed in. What it keeps is still
   * read, saved and backed up, and its services still answer. The composition root says which (`HIDDEN`).
   */
  hidden?: true;
  /**
   * The rail's section it sits under (docs/adr/0075): `finance`, `people` or `interns`, each under its heading, in that order; with
   * none, at the top, without a heading. `foot` pins it under the list. `account` puts it in the menu under the name of
   * whoever uses Keystone, beside Sign out, instead of the rail's list.
   */
  section?: RailSection;
  /**
   * It is a page of Settings (docs/adr/0081), in this group: `you`, `company` or `admin`, by its `order` there. It keeps
   * its own address and its place in Go to a screen, and is not in the rail's list.
   */
  settings?: SettingsGroupId;
  /**
   * It is the screen that shows the pages of Settings (`settingsOf` in kit): the shell draws it whenever one of them is
   * open, and it draws that page (`ModuleScreen`). One module only; the registry refuses a second.
   */
  collectsSettings?: true;
  /** Its picture in the rail, a Lucide icon: the rail draws it 16px, in the rail's colour. A plain square without one. */
  icon?: RailIcon;
  /** A shorter title for the rail where `title` does not fit its width ("Receipts"). Read aloud, the rail says `title`. */
  short?: string;

  /**
   * It opens another app's page in Keystone's place (docs/adr/0088): the rail marks it so, and Keystone never starts on
   * it, or coming back would leave again.
   */
  away?: true;
  /** That app's own icon, on its Home tile in place of `icon`. */
  logo?: string;
  /** What Go to a screen finds in it beside the screen itself (an intern's record), each by an id of the module's own. */
  finds?: (state: TerminalState, ctx: Ctx) => { id: string; label: string; also?: string }[];
  /** Opens one of what `finds` lists. */
  openFound?: (id: string, app: ModuleApp) => void;

  /** Show as a tile on Home. */
  onHome?: boolean;
  /**
   * The live figure on its Home tile: [label, value]. It is given the installed modules too, so a module that collects
   * their contributions (Overview counts what waits on you) can count them; it reads only what they contribute.
   */
  stat?: (state: TerminalState, ctx: Ctx, installed: readonly ModuleDef[]) => [string, string];
  /** Its cell in the Overview figure strip. */
  figure?: (state: TerminalState, ctx: Ctx) => Figure;
  /** Its candidate for the one sentence under Home and Overview. */
  finding?: (state: TerminalState, ctx: Ctx) => Finding | null;
  /** Records waiting on someone, listed on Overview. */
  waiting?: (state: TerminalState, ctx: Ctx) => WaitingItem[];
  /** Opens one of its waiting items (load it into the form, then go there). */
  openWaiting?: (no: string, app: ModuleApp) => void;
  /** A "New …" action shown on Overview. */
  create?: { label: string; run: (app: ModuleApp) => void };
  /**
   * The directory records a person picks from on this screen, by type, as a sentence names the screen:
   * { Vendor: 'Requests for Funds' }. The Directory says so when a record of that type is added.
   */
  selects?: Partial<Record<RecordType, string>>;
  /**
   * Whether its saved records name a directory record, by code. A record it names cannot be removed from the
   * directory, and the Directory marks it with this tag.
   */
  refersTo?: Reference;
  /**
   * The cloud's lists this screen works from, among those a role may be refused (`ROLE_LISTS` in core, docs/adr/0095): its own
   * records and the ones it picks from. Ticking the screen for a role opens them to it; a list no screen of a role reads
   * is refused to it.
   */
  reads?: readonly string[];
  /**
   * Who it opens for, where a role does not decide (docs/adr/0095), so the Roles screen offers no tick for it: `everyone`,
   * whatever their role; `full`, only whoever opens every screen, since it works on every record; `admins`, only the CEO
   * and a role that opens every screen, not staff.
   */
  opensTo?: 'everyone' | 'full' | 'admins';
  /** The activity-log tags this module writes, with their filter label: { CV: 'Vouchers' }. */
  logTags?: Record<string, string>;
  /** Housekeeping when Keystone opens (statements past due become Overdue). */
  onOpen?: (state: TerminalState, ctx: Ctx) => TerminalState;
  /** Services this module offers other parts, by published name: { [SERVICES.statementPayments]: impl }. */
  provides?: ServiceProviders;
  /**
   * One list in its data kept in the cloud as a document per record, in a collection of its own that firestore.rules
   * names (docs/adr/0011). Locally nothing changes: the list stays in `state.ext[id]`.
   */
  documents?: RecordDocuments;
  /**
   * A screen of their own for the members the CEO gives this to, in User Accounts (docs/adr/0059). Signed in, anyone
   * else never sees it: not its rail entry, tile, figure, finding, waiting items, "New …" button or services. With
   * nobody signed in, it opens like any other screen. Its records' privacy is firestore.rules' to keep, not this.
   */
  grant?: MemberGrant;
  /**
   * What the CEO gives a member in User Accounts so they may do more on this screen, which still opens for everyone it
   * opened for (docs/adr/0084): answering everyone's excuse letters. Its rules ask for it by its field
   * (`ctx.who.grants`), and firestore.rules hold it.
   */
  memberGrant?: MemberGrant;
}

export interface Registry {
  modules: ModuleDef[];
  connectors: Connector[];
  /**
   * What the CEO may give a member: the installed connectors' (`Connector.memberGrant`, docs/adr/0033) and the
   * installed modules' (`ModuleDef.grant` and `memberGrant`), each field once. Kept whatever screens the member signed in opens.
   */
  grants: MemberGrant[];
  /**
   * The roles the CEO may give a member besides staff, each with the screens it opens (docs/adr/0072), as the
   * composition root listed them. Kept whatever screens the member signed in opens, as `grants` is.
   */
  roles: MemberRole[];
  /** Definitions that were left out, with the reason, shown on Backup and Data. */
  refused: { id: string; reason: string }[];
}

const ID = /^[a-z][a-z0-9-]*$/;

/**
 * Builds the registry once at start. A broken part (a duplicate id, a connector with no
 * logo, a second provider of a service) is left out with its reason instead of taking
 * the app down. `named` are the roles the CEO may give a member besides staff (docs/adr/0072); one that cannot be
 * kept, or a second of one id, is left out the same way.
 */
export function buildRegistry(builtIn: ModuleDef[], installed: Connector[], named: MemberRole[] = []): Registry {
  const refused: Registry['refused'] = [];
  const connectors: Connector[] = [];
  const roles: MemberRole[] = [];

  for (const r of named) {
    const problem = roleProblem(r) ?? (roles.some((x) => x.id === r.id) ? 'two roles use this id' : null);

    if (problem) refused.push({ id: r.id, reason: `The role "${r.label || r.id}" cannot be given: ${problem}.` });
    else roles.push(r);
  }

  for (const c of installed) {
    const problem = validateConnector(c, connectors.map((x) => x.id));

    if (problem) {
      refused.push({ id: c.id, reason: problem });
      continue;
    }

    // One field on a member, one connector: a second would read and write the first one's.
    const taken = connectors.find((x) => c.memberGrant && x.memberGrant?.field === c.memberGrant.field);

    if (taken) {
      refused.push({ id: c.id, reason: `${c.name} keeps "${taken.memberGrant?.field}" on a member, which ${taken.name} already does.` });
      continue;
    }

    connectors.push(c);
  }

  const grants: MemberGrant[] = connectors.flatMap((c) => c.memberGrant ?? []);

  const seen = new Set<string>();

  let modules = [...builtIn].sort((a, b) => a.order - b.order).filter((m) => {
    if (!ID.test(m.id)) {
      refused.push({ id: m.id, reason: `Module id "${m.id}" must be lowercase letters, digits and dashes.` });

      return false;
    }

    if (seen.has(m.id)) {
      refused.push({ id: m.id, reason: `Two modules use the id "${m.id}".` });

      return false;
    }

    seen.add(m.id);

    return true;
  });

  // One screen for the pages of Settings: a second would show whichever happened to load first.
  modules = modules.filter((m) => {
    const first = modules.find((x) => x.collectsSettings);

    if (!m.collectsSettings || m === first) return true;
    refused.push({ id: m.id, reason: `${m.title} shows the pages of Settings, which ${first?.title} already does.` });

    return false;
  });

  // One provider per service: a second module offering the same one is left out, so a
  // consumer never gets whichever happened to load first.
  const offered = new Map<string, string>();
  modules = modules.filter((m) => {
    const taken = Object.keys(m.provides ?? {}).filter((s) => offered.has(s));

    if (taken.length) {
      refused.push({ id: m.id, reason: `${m.title} offers ${taken.join(', ')}, which ${offered.get(taken[0])} already provides.` });

      return false;
    }

    for (const s of Object.keys(m.provides ?? {})) offered.set(s, m.title);

    return true;
  });

  // A collection of its own must be one firestore.rules can name, and nobody else's: not one of Keystone's lists, not
  // one the rules keep for members, devices or the ID register, and not the saved drafts'.
  const drafts = Object.values(DRAFT_DOCUMENTS).map((d) => d.collection);
  const collections = new Map<string, string>([...COLLECTIONS, ...CLOUD_LAYOUT.reserved, ...drafts].map((c) => [c, 'Keystone']));
  modules = modules.filter((m) => {
    const c = m.documents?.collection;

    if (c === undefined) return true;

    if (!COLLECTION.test(c)) {
      refused.push({ id: m.id, reason: `${m.title} keeps its records in "${c}", which must be lowercase letters.` });

      return false;
    }

    if (collections.has(c)) {
      refused.push({ id: m.id, reason: `${m.title} keeps its records in "${c}", which ${collections.get(c)} already uses.` });

      return false;
    }

    collections.set(c, m.title);

    return true;
  });

  // What a module gives members, the screen itself or more to do on it, keeps its own field on them, which nobody else
  // keeps, and is worded.
  modules = modules.filter((m) => {
    const own = [m.grant, m.memberGrant].filter((g) => g !== undefined);

    for (const [i, g] of own.entries()) {
      const problem = grantProblem(g);
      const taken = [...grants, ...own.slice(0, i)].some((x) => x.field === g.field);

      if (problem || taken) {
        refused.push({ id: m.id, reason: problem ? `${m.title} cannot be given to a member: ${problem}.` : `${m.title} keeps "${g.field}" on a member, which something else already does.` });

        return false;
      }
    }

    grants.push(...own);

    return true;
  });

  return { modules, connectors, grants, roles, refused };
}

/**
 * Whether a screen opens for whoever is signed in. With nobody signed in, every screen opens. One given to members
 * (`ModuleDef.grant`, docs/adr/0059) opens only for a member holding it, whatever their role, and for the CEO unless it
 * is a member's own (`MemberGrant.personal`). Any other opens for the
 * CEO, for staff, and for a member whose role (`roles`, docs/adr/0072) opens it, but for one that says whom it opens for
 * (`ModuleDef.opensTo`, docs/adr/0095).
 */
export function opensFor(m: Pick<ModuleDef, 'id' | 'grant' | 'opensTo'>, who: Member | undefined, roles: readonly MemberRole[] = []): boolean {
  if (!who || m.opensTo === 'everyone') return true;

  if (m.opensTo === 'admins') return editsRoles(who, roles);

  if (m.grant) return (!m.grant.personal && isOwner(who)) || (who.grants?.includes(m.grant.field) ?? false);
  const role = roles.find((r) => r.id === who.role);

  return !role || role.opens === 'all' || (m.opensTo !== 'full' && role.opens.includes(m.id));
}

/** Whether a connected system is on Home for whoever is signed in: as their role says (`MemberRole.systems`, docs/adr/0092), or always. */
function reaches(c: Connector, who: Member | undefined, roles: readonly MemberRole[]): boolean {
  const systems = roles.find((r) => r.id === who?.role)?.systems ?? 'all';

  return systems === 'all' || systems.includes(c.id);
}

/**
 * The registry as the member signed in sees it: without the hidden screens (docs/adr/0082), those not given to them
 * (docs/adr/0059) and those their role does not open (docs/adr/0072). A screen left out takes its rail entry, tile, figure, finding, waiting items and
 * "New …" button with it for that member. Its services are another matter: see `providersFor`. A connected system their
 * role leaves out (docs/adr/0092) has no shortcut; what the CEO may give for it stays in `grants`.
 */
export function registryFor(r: Registry, who: Member | undefined): Registry {
  const modules = r.modules.filter((m) => !m.hidden && opensFor(m, who, r.roles));

  const connectors = r.connectors.filter((c) => reaches(c, who, r.roles));

  return modules.length === r.modules.length && connectors.length === r.connectors.length ? r : { ...r, modules, connectors };
}

/**
 * The modules whose services the member signed in may ask for. A role hides screens, not what the screens it opens can
 * do (docs/adr/0072): Payroll still reads the days Timekeeping keeps for a member whose role opens Payroll alone. So
 * every installed module provides, but one given to members (`ModuleDef.grant`), which provides only to those given
 * it, as before roles (docs/adr/0059).
 */
export function providersFor(r: Registry, who: Member | undefined): ModuleDef[] {
  return r.modules.filter((m) => opensFor(m, who));
}

/**
 * The activity-log tags of the installed screens this member does not open: hidden ones (docs/adr/0082), and those their
 * role leaves out (docs/adr/0072). What others save there is not told to them as it arrives. With no screen hidden,
 * empty for the CEO, for staff, and where nobody signs in. A screen given to members (`ModuleDef.grant`) is not counted: what is told of it stays as it was (docs/adr/0059).
 */
export function closedTags(r: Registry, who: Member | undefined): ReadonlySet<string> {
  return new Set(r.modules.filter((m) => m.hidden || (!m.grant && !opensFor(m, who, r.roles))).flatMap((m) => Object.keys(m.logTags ?? {})));
}

const COLLECTION = /^[a-z]+$/;

/**
 * The lists kept as documents of their own, for the cloud platform: the installed modules' (docs/adr/0011), and the
 * kernel's saved drafts (docs/adr/0041).
 */
export function documentLayout(modules: ModuleDef[]): DocumentLayout {
  return { ...DRAFT_DOCUMENTS, ...Object.fromEntries(modules.flatMap((m) => (m.documents ? [[m.id, m.documents]] : []))) };
}

/** The provider of a named service among the installed modules, if any. */
export function findService<N extends ServiceName>(modules: ModuleDef[], name: N): ServiceContracts[N] | undefined {
  for (const m of modules) {
    const provided = m.provides?.[name];

    if (provided) return provided;
  }

  return undefined;
}
