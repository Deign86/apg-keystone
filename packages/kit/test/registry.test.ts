import { describe, expect, it } from 'vitest';
import { DRAFT_DOCUMENTS } from '@keystone/core';
import { buildRegistry, closedTags, documentLayout, findService, opensFor, providersFor, registryFor, type ModuleDef } from '../src/registry';
import { okConnector } from './fakes';

// Made-up services for these tests, published the way a real one is.
declare module '@keystone/core' {
  interface ServiceContracts {
    'ledger.totals': { total(): number };
    'bank.balance': { balance(): number };
    'payroll.runs': { runs(): number };
  }
}

const Screen = () => null;
const mod = (id: string, extra: Partial<ModuleDef> = {}): ModuleDef => ({ id, title: id[0].toUpperCase() + id.slice(1), blurb: '', order: 0, Screen, ...extra });

describe('registry', () => {
  it('orders modules and keeps the connectors as listed', () => {
    const r = buildRegistry([mod('billing', { order: 3 }), mod('home', { order: 0 }), mod('payroll', { order: 1 })], [okConnector('payroll'), okConnector('lease')]);

    expect(r.modules.map((m) => m.id)).toEqual(['home', 'payroll', 'billing']);
    expect(r.connectors.map((c) => c.id)).toEqual(['payroll', 'lease']);
    expect(r.refused).toEqual([]);
  });

  it('refuses a broken connector or a second module of one id, and keeps the rest', () => {
    const r = buildRegistry([mod('home'), mod('home', { title: 'Duplicate', order: 9 })], [
      okConnector('payroll'),
      okConnector('payroll'),
      okConnector('Bad Id'),
      okConnector('ghost', { logo: '' }),
      okConnector('lease'),
    ]);

    expect(r.connectors.map((c) => c.id)).toEqual(['payroll', 'lease']);
    expect(r.modules.map((m) => m.title)).toEqual(['Home']);
    expect(r.refused.map((x) => x.id)).toEqual(['payroll', 'Bad Id', 'ghost', 'home']);
  });

  it('refuses a second screen for the pages of Settings, whichever loads after the first (docs/adr/0081)', () => {
    const r = buildRegistry([mod('settings', { title: 'Settings', collectsSettings: true }), mod('copy', { title: 'Copy', order: 2, collectsSettings: true }), mod('home')], []);

    expect(r.modules.map((m) => m.id)).toEqual(expect.arrayContaining(['settings', 'home']));
    expect(r.modules).toHaveLength(2);
    expect(r.refused).toEqual([{ id: 'copy', reason: 'Copy shows the pages of Settings, which Settings already does.' }]);
  });

  it('refuses a second connector that keeps the same field on a member, and one whose field cannot be kept', () => {
    const grant = (field: string) => ({ memberGrant: { field, label: 'Site admin', as: 'a site admin', opens: 'the site\'s admin screens', asks: { give: () => 'Give?', take: () => 'Take?' } } });
    const r = buildRegistry([], [okConnector('site', grant('siteAdmin')), okConnector('copy', grant('siteAdmin')), okConnector('rogue', grant('role')), okConnector('odd', grant('site admin'))]);

    expect(r.connectors.map((c) => c.id)).toEqual(['site']);
    expect(r.refused).toEqual([
      { id: 'copy', reason: 'copy keeps "siteAdmin" on a member, which site already does.' },
      { id: 'rogue', reason: 'Connector "rogue" offers something for members that cannot be kept: the field "role" is the member\'s own.' },
      { id: 'odd', reason: 'Connector "odd" offers something for members that cannot be kept: the field "site admin" must be letters, starting lowercase.' },
    ]);
    // What the accounts screen offers and the cloud platform may write: the installed connectors' grants, and no other.
    expect(r.grants.map((g) => g.field)).toEqual(['siteAdmin']);
    expect(buildRegistry([], [okConnector('plain')]).grants).toEqual([]);
  });

  // A screen of a member's own (docs/adr/0059).
  const given = (field: string) => ({ field, label: 'Plans', as: 'a planner', opens: 'Plans', asks: { give: () => 'Give?', take: () => 'Take?' }, personal: true });

  it('offers a module’s grant beside the connectors’, and refuses one whose field is taken or cannot be kept', () => {
    const site = { memberGrant: { ...given('siteAdmin'), personal: undefined } };
    const r = buildRegistry([mod('plans', { grant: given('plans') }), mod('copy', { grant: given('siteAdmin') }), mod('rogue', { grant: given('name') }), mod('home')], [okConnector('site', site)]);

    expect(r.modules.map((m) => m.id)).toEqual(['plans', 'home']);
    expect(r.grants.map((g) => g.field)).toEqual(['siteAdmin', 'plans']);
    expect(r.refused).toEqual([
      { id: 'copy', reason: 'Copy keeps "siteAdmin" on a member, which something else already does.' },
      { id: 'rogue', reason: 'Rogue cannot be given to a member: the field "name" is the member\'s own.' },
    ]);
  });

  // More to do on a screen everyone opens (docs/adr/0084).
  it('offers what a module gives on its screen, which still opens for everyone, and refuses one whose field is taken', () => {
    const r = buildRegistry([
      mod('letters', { memberGrant: given('approver') }), mod('copy', { memberGrant: given('approver') }), mod('twice', { grant: given('one'), memberGrant: given('one') }),
      mod('odd', { memberGrant: given('email') }),
    ], []);

    expect(r.grants.map((g) => g.field)).toEqual(['approver']);
    expect(r.refused).toEqual([
      { id: 'copy', reason: 'Copy keeps "approver" on a member, which something else already does.' },
      { id: 'twice', reason: 'Twice keeps "one" on a member, which something else already does.' },
      { id: 'odd', reason: 'Odd cannot be given to a member: the field "email" is the member\'s own.' },
    ]);
    expect(registryFor(r, { uid: 'u1', name: 'Jean', role: 'staff' }).modules.map((m) => m.id)).toEqual(['letters']);
  });

  it('opens a given screen only for a member holding it, and every screen where nobody signs in', () => {
    const r = buildRegistry([mod('home'), mod('plans', { grant: given('plans') })], []);
    const jean = { uid: 'u1', name: 'Jean', role: 'staff' as const, grants: ['plans'] };
    const ana = { uid: 'u2', name: 'Ana', role: 'staff' as const };
    const ceo = { uid: 'u3', name: 'Mark', role: 'owner' as const };

    expect(registryFor(r, jean).modules.map((m) => m.id)).toEqual(['home', 'plans']);
    expect(registryFor(r, ana).modules.map((m) => m.id)).toEqual(['home']);
    // The CEO is never given a screen of someone's own, so does not open it either.
    expect(registryFor(r, ceo).modules.map((m) => m.id)).toEqual(['home']);
    expect(registryFor(r, undefined)).toBe(r);
    // What the CEO may give stays, whatever the member signed in opens: User Accounts offers it from the CEO's rail.
    expect(registryFor(r, ceo).grants.map((g) => g.field)).toEqual(['plans']);
    expect(opensFor(mod('home'), ana)).toBe(true);
  });

  // A screen nobody opens, whose work another APG system does (docs/adr/0082).
  it('opens a hidden screen for nobody, and keeps its records, its service and its log tags known', () => {
    const plans = { collection: 'plans', list: 'plans', key: 'no', fields: [] };
    const provides = { 'ledger.totals': { total: () => 42 } };
    const r = buildRegistry([mod('home'), mod('plans', { hidden: true, logTags: { PLN: 'Plans' }, documents: plans, provides })], []);

    for (const who of [undefined, { uid: 'u1', name: 'Mark', role: 'owner' }, { uid: 'u2', name: 'Ana', role: 'staff' }]) {
      expect(registryFor(r, who).modules.map((m) => m.id)).toEqual(['home']);
      expect(providersFor(r, who).map((m) => m.id)).toEqual(['home', 'plans']);
      // What someone saves there from a Keystone that still opens it is not told to anyone.
      expect([...closedTags(r, who)]).toEqual(['PLN']);
    }

    expect(documentLayout(r.modules).plans).toEqual(plans);
  });

  // A role besides staff, which opens only its screens (docs/adr/0072).
  const desk = { id: 'desk-intern', label: 'Desk Intern', opens: ['home', 'ledger', 'archive'] };
  const helper = { id: 'it-intern', label: 'IT Intern', opens: 'all' as const };

  it('keeps the roles a Keystone names, and refuses one that cannot be kept or a second of one id', () => {
    const r = buildRegistry([mod('home')], [], [
      desk, helper, { ...desk, label: 'Second Desk' }, { id: 'owner', label: 'Second CEO', opens: 'all' }, { id: 'Front Desk', label: '', opens: [] },
    ]);

    expect(r.roles).toEqual([desk, helper]);
    expect(r.refused).toEqual([
      { id: 'desk-intern', reason: 'The role "Second Desk" cannot be given: two roles use this id.' },
      { id: 'owner', reason: 'The role "Second CEO" cannot be given: "owner" is Keystone\'s own.' },
      { id: 'Front Desk', reason: 'The role "Front Desk" cannot be given: the id "Front Desk" must be lowercase letters, digits and dashes.' },
    ]);
    expect(buildRegistry([mod('home')], []).roles).toEqual([]);
  });

  it('opens for a member with a role only the screens it opens, and every screen for the CEO, staff and nobody', () => {
    const ledger = { 'ledger.totals': { total: () => 42 } };
    const r = buildRegistry([mod('home'), mod('ledger', { order: 1, provides: ledger }), mod('payroll', { order: 2, provides: { 'payroll.runs': { runs: () => 3 } } })], [], [desk, helper]);
    const bea = { uid: 'u1', name: 'Bea', role: 'desk-intern' };
    const paolo = { uid: 'u2', name: 'Paolo', role: 'it-intern' };
    const ana = { uid: 'u3', name: 'Ana', role: 'staff' };
    const ceo = { uid: 'u4', name: 'Mark', role: 'owner' };

    // "archive" is not installed: the role names it, and nothing comes of it.
    expect(registryFor(r, bea).modules.map((m) => m.id)).toEqual(['home', 'ledger']);
    expect(registryFor(r, paolo)).toBe(r);
    expect(registryFor(r, ana)).toBe(r);
    expect(registryFor(r, ceo)).toBe(r);
    expect(registryFor(r, undefined)).toBe(r);
    // A role read on a Keystone that does not name it opens what staff open.
    expect(registryFor(r, { ...bea, role: 'sales-intern' })).toBe(r);
    expect(registryFor(buildRegistry([mod('home'), mod('ledger')], []), bea).modules.map((m) => m.id)).toEqual(['home', 'ledger']);

    // A role hides screens, not what the screens it opens can do: a screen it does not open still provides its services.
    expect(providersFor(r, bea).map((m) => m.id)).toEqual(['home', 'ledger', 'payroll']);
    expect(findService(providersFor(r, bea), 'payroll.runs')?.runs()).toBe(3);
    expect(findService(providersFor(r, bea), 'ledger.totals')?.total()).toBe(42);
    // The roles stay, whatever the member opens: the rail names theirs.
    expect(registryFor(r, bea).roles).toEqual([desk, helper]);
    expect(opensFor(mod('payroll'), bea, r.roles)).toBe(false);
    expect(opensFor(mod('payroll'), bea)).toBe(true);
  });

  it('opens a given screen by the grant alone, whatever the member\'s role', () => {
    const r = buildRegistry([mod('home'), mod('plans', { grant: given('plans') })], [], [desk, helper]);

    // The role does not name Plans; the CEO gave it. And a role that opens every screen is still not given it.
    expect(registryFor(r, { uid: 'u1', name: 'Bea', role: 'desk-intern', grants: ['plans'] }).modules.map((m) => m.id)).toEqual(['home', 'plans']);
    expect(registryFor(r, { uid: 'u2', name: 'Paolo', role: 'it-intern' }).modules.map((m) => m.id)).toEqual(['home']);
    // A given screen provides only to those given it, as before roles (docs/adr/0059).
    expect(providersFor(r, { uid: 'u1', name: 'Bea', role: 'desk-intern', grants: ['plans'] }).map((m) => m.id)).toEqual(['home', 'plans']);
    expect(providersFor(r, { uid: 'u2', name: 'Paolo', role: 'it-intern' }).map((m) => m.id)).toEqual(['home']);
    expect(providersFor(r, undefined).map((m) => m.id)).toEqual(['home', 'plans']);
  });

  it('names the log tags of the screens a member\'s role does not open, and none for anyone else', () => {
    const r = buildRegistry([
      mod('home'), mod('ledger', { order: 1, logTags: { LG: 'Ledger' } }), mod('payroll', { order: 2, logTags: { PAY: 'Payroll', RUN: 'Runs' } }),
      mod('plans', { order: 3, logTags: { PL: 'Plans' }, grant: given('plans') }),
    ], [], [desk, helper]);

    // Plans is given one by one: what is told of it is as it was (docs/adr/0059).
    expect([...closedTags(r, { uid: 'u1', name: 'Bea', role: 'desk-intern' })]).toEqual(['PAY', 'RUN']);
    expect([...closedTags(r, { uid: 'u2', name: 'Paolo', role: 'it-intern' })]).toEqual([]);
    expect([...closedTags(r, { uid: 'u3', name: 'Ana', role: 'staff' })]).toEqual([]);
    expect([...closedTags(r, { uid: 'u4', name: 'Mark', role: 'owner' })]).toEqual([]);
    expect([...closedTags(r, undefined)]).toEqual([]);
  });

  it('refuses a module id that cannot be a route', () => {
    const r = buildRegistry([mod('Check Vouchers')], []);
    expect(r.modules).toEqual([]);
    expect(r.refused[0].reason).toMatch(/lowercase letters, digits and dashes/);
  });

  it('keeps each module\'s own records in a collection nobody else uses, and lays them out for the cloud', () => {
    const own = (collection: string) => ({ collection, list: 'requests', key: 'no', fields: ['status'] });

    const r = buildRegistry([
      mod('funds', { order: 1, documents: own('rf') }),
      mod('copycat', { order: 2, documents: own('rf') }),
      mod('vouchers', { order: 3, documents: own('cv') }),
      mod('shouty', { order: 4, documents: own('Big-List') }),
      mod('roster', { order: 5, documents: own('members') }),
      mod('scribble', { order: 6, documents: own('mydrafts') }),
    ], []);

    expect(r.modules.map((m) => m.id)).toEqual(['funds']);
    expect(r.refused).toEqual([
      { id: 'copycat', reason: 'Copycat keeps its records in "rf", which Funds already uses.' },
      { id: 'vouchers', reason: 'Vouchers keeps its records in "cv", which Keystone already uses.' },
      { id: 'shouty', reason: 'Shouty keeps its records in "Big-List", which must be lowercase letters.' },
      { id: 'roster', reason: 'Roster keeps its records in "members", which Keystone already uses.' },
      { id: 'scribble', reason: 'Scribble keeps its records in "mydrafts", which Keystone already uses.' },
    ]);
    // The kernel's saved drafts are always laid out (docs/adr/0041), with or without a module that keeps records.
    expect(documentLayout(r.modules)).toEqual({ ...DRAFT_DOCUMENTS, funds: own('rf') });
    expect(documentLayout([mod('home')])).toEqual(DRAFT_DOCUMENTS);
  });
});

describe('services', () => {
  const ledger = { total: () => 42 };

  it('finds the installed provider of a service by name', () => {
    const r = buildRegistry([mod('ledger', { provides: { 'ledger.totals': ledger } }), mod('reports')], []);
    expect(findService(r.modules, 'ledger.totals')?.total()).toBe(42);
  });

  it('tells services apart by name when several are installed', () => {
    const bank = { balance: () => 7 };
    const r = buildRegistry([mod('ledger', { order: 1, provides: { 'ledger.totals': ledger } }), mod('bank', { order: 2, provides: { 'bank.balance': bank } })], []);
    expect(findService(r.modules, 'bank.balance')).toBe(bank);
    expect(findService(r.modules, 'ledger.totals')).toBe(ledger);
    expect(findService(r.modules, 'payroll.runs')).toBeUndefined();
  });

  it('gives nothing when the provider is not installed', () => {
    const r = buildRegistry([mod('reports')], []);
    expect(findService(r.modules, 'ledger.totals')).toBeUndefined();
  });

  it('does not offer the services of a module that was left out', () => {
    const r = buildRegistry([mod('Ledger Book', { provides: { 'ledger.totals': ledger } })], []);
    expect(r.modules).toEqual([]);
    expect(findService(r.modules, 'ledger.totals')).toBeUndefined();
  });

  it('keeps one provider per service', () => {
    const r = buildRegistry([
      mod('ledger', { order: 1, provides: { 'ledger.totals': ledger } }),
      mod('shadow', { order: 2, provides: { 'ledger.totals': { total: () => 0 } } }),
    ], []);

    expect(r.modules.map((m) => m.id)).toEqual(['ledger']);
    expect(r.refused).toEqual([{ id: 'shadow', reason: 'Shadow offers ledger.totals, which Ledger already provides.' }]);
    expect(findService(r.modules, 'ledger.totals')?.total()).toBe(42);
  });
});
