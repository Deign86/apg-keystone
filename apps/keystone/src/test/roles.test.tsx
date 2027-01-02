import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { canTick, memberRoleOf, NO_SUCH_ROLE, NOT_YOUR_OWN_ROLE, ONLY_ADMINS_EDIT_ROLES, ONLY_OWNER_CHANGES_ROLES, ROLE_LISTS, SERVICES, withheldFrom, type Member, type SavedRole } from '@keystone/core';
import { App, buildRegistry, findService, KeystoneStore, providersFor, railOf, registryFor, settingsOf, type ModuleDef, type Platform } from '@keystone/kit';
import { connectors } from '../connectors';
import { builtInModules } from '../modules';
import { browserPlatform } from '../platform/browser';
import { roleToSave, roleToStart, roleToWrite } from '../platform/grants';
import { roles } from '../roles';

// The roles as shipped (docs/adr/0072): the CEO gives an intern the role of their department, and they see only its
// screens. Each role's screens are written out here a second time, on purpose: a slip in roles.ts shows as a difference.

const platform: Platform = { ...browserPlatform, loadState: async () => null, saveState: async () => {} };
const registry = buildRegistry(builtInModules, connectors, roles);

/** What every role opens. */
const everyone = ['home', 'excuses', 'tarps', 'progress', 'settings', 'profile', 'device', 'appearance', 'preferences'];

/** What every employee opens besides. */
const employees = [...everyone, 'directory', 'funds', 'accounts'];

const opens = {
  'it-intern': 'all',
  hr: [...employees, 'timekeeping', 'payroll', 'interns', 'daily-progress', 'onboard', 'certify'],
  marketing: employees,
  intern: everyone,
  'hr-intern': [...everyone, 'interns', 'daily-progress', 'onboard', 'certify'],
} satisfies Record<string, readonly string[] | 'all'>;

/** The connected systems on each role's Home (docs/adr/0092). One not installed yet is skipped. */
const internSystems = ['list-it', 'apg-map', 'post-it', 'branding-studio', 'attendance', 'id-maker-app', 'intern-systems'];

const reaches = {
  'it-intern': 'all', hr: 'all', marketing: 'all', intern: internSystems, 'hr-intern': internSystems,
} satisfies Record<keyof typeof opens, readonly string[] | 'all'>;

const member = (role: string): Member => ({ uid: `${role}-1`, name: 'Bea Lim', role, grants: roles.find((r) => r.id === role)?.gives ?? [] });

/** What the rail names, its menu open: its list, what is pinned under it, and one's own. */
const railTitles = (seen: ModuleDef[]) => {
  const { keyed, account } = railOf(seen);

  return [...keyed, ...account].map((m) => m.title);
};

/** Whether a screen says itself that a member with this role opens it, or does not, whatever the role lists (docs/adr/0095). */
const opensItself = (m: ModuleDef, role: string) => (m.opensTo === 'admins' ? role === 'owner' || role === 'it-intern' : undefined);

/** What a role comes with, given to nobody one by one. */
const givesOf = (role: string) => registry.roles.find((r) => r.id === role)?.gives ?? [];

/** The installed screens staff open: those not given one by one, nor the CEO's and IT's alone, in rail order. */
const open = registry.modules.filter((m) => !m.grant && m.opensTo !== 'admins').map((m) => m.id);

afterEach(() => {
  window.location.hash = '';
});

describe('the roles as shipped', () => {
  it('are IT, HR, Marketing, Intern and an intern in HR, and the registry keeps every one', () => {
    expect(registry.refused).toEqual([]);
    expect(registry.roles.map((r) => [r.id, r.label])).toEqual([
      ['it-intern', 'IT'], ['hr', 'HR'], ['marketing', 'Marketing'], ['intern', 'Intern'], ['hr-intern', 'HR Intern'],
    ]);
    expect(Object.keys(opens)).toEqual(registry.roles.map((r) => r.id));
  });

  it.each(Object.entries(opens))('%s opens its own screens and no other', (role, expected) => {
    // Whatever is installed of what the role names, in rail order: taking a part out takes it from the role too.
    // A screen given one by one opens where the role comes with it: Payroll for IT.
    const wanted = registry.modules.filter((m) => opensItself(m, role) ?? (m.grant ? givesOf(role).includes(m.grant.field) : expected === 'all' || expected.includes(m.id))).map((m) => m.id);

    expect(registryFor(registry, member(role)).modules.map((m) => m.id)).toEqual(wanted);
  });

  it.each(Object.entries(reaches))('%s has its own connected systems on Home and no other', (role, expected) => {
    const wanted = connectors.map((c) => c.id).filter((id) => expected === 'all' || expected.includes(id));

    expect(registryFor(registry, member(role)).connectors.map((c) => c.id)).toEqual(wanted);
  });

  it('leave staff, the CEO and nobody signed in every connected system', () => {
    for (const who of [member('staff'), member('owner'), undefined]) expect(registryFor(registry, who).connectors).toEqual(connectors);
  });

  it('are sent no list of a screen they do not open, and every list of those they do (docs/adr/0092)', () => {
    const sent = (role: string, grants: string[] = []) => withheldFrom(roles, role, [...givesOf(role), ...grants]);

    expect(sent('hr')).toEqual(['cv', 'bs', 'drafts']);
    expect(sent('marketing')).toEqual(['cv', 'bs', 'drafts', 'dtr']);

    for (const role of ['intern', 'hr-intern']) expect(sent(role)).toEqual(['cv', 'bs', 'drafts', 'dtr', 'rf', 'dir']);

    for (const role of ['it-intern', 'staff', 'owner', 'sales-intern']) expect(sent(role)).toEqual([]);
    // Payroll works from employees' days, so whoever is given it is sent them.
    expect(sent('marketing', ['payroll'])).toEqual(['cv', 'bs', 'drafts']);
  });

  it('are sent exactly the lists the screens they open say they work from (ModuleDef.reads, docs/adr/0095)', () => {
    for (const r of registry.roles.filter(canTick)) {
      const reads = registryFor(registry, member(r.id)).modules.flatMap((m) => m.reads ?? []);

      expect([r.id, ROLE_LISTS.filter((l) => !reads.includes(l))]).toEqual([r.id, ROLE_LISTS.filter((l) => withheldFrom(roles, r.id, givesOf(r.id)).includes(l))]);
    }

    for (const m of registry.modules) expect((m.reads ?? []).filter((l) => !ROLE_LISTS.includes(l)), m.id).toEqual([]);
  });

  it('read accounting\'s and marketing\'s interns, made before, as interns, and every other role as itself', () => {
    for (const was of ['accounting-intern', 'marketing-intern']) expect(memberRoleOf(was, roles)).toBe('intern');

    for (const is of ['owner', 'staff', ...roles.map((r) => r.id)]) expect(memberRoleOf(is, roles)).toBe(is);
  });

  it('leave staff every screen but those given one by one, and the CEO those too, but for one of a member\'s own', () => {
    expect(registryFor(registry, member('staff')).modules.map((m) => m.id)).toEqual(open);
    expect(registryFor(registry, member('owner')).modules.map((m) => m.id)).toEqual(registry.modules.filter((m) => !m.grant?.personal).map((m) => m.id));
    expect(registryFor(registry, undefined)).toBe(registry);
  });

  it('never open a screen the CEO gives one by one, and open it once it is given', () => {
    const given = registry.modules.filter((m) => m.grant);

    // Budget Proposals (docs/adr/0059) and Payroll (docs/adr/0090) ship as two.
    expect(given.length).toBeGreaterThan(0);

    for (const r of registry.roles) {
      const seen = registryFor(registry, member(r.id)).modules;

      expect(seen.filter((m) => m.grant && !givesOf(r.id).includes(m.grant.field))).toEqual([]);
      const withAll = registryFor(registry, { ...member(r.id), grants: given.flatMap((m) => (m.grant ? [m.grant.field] : [])) }).modules;

      expect(withAll.filter((m) => m.grant).map((m) => m.id)).toEqual(given.map((m) => m.id));
    }
  });

  it('let every role change its own password: Settings, My Profile, This Device, Appearance and Preferences open for each', () => {
    for (const r of registry.roles) {
      const ids = registryFor(registry, member(r.id)).modules.map((m) => m.id);

      expect(ids).toEqual(expect.arrayContaining(everyone.filter((id) => open.includes(id))));
    }
  });

  it('come with only what an installed part offers, to the roles firestore.rules name for it (docs/adr/0084)', () => {
    const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
    const first = /function atFirst\(role\) \{([\s\S]*?)\n {4}\}/.exec(rules)?.[1] ?? '';

    // What the rules open to each until it is ticked (docs/adr/0095): the lists its screens work from, and what it comes with.
    const texts = (found: string | undefined) => (found ? found.split(', ').map((x) => x.replace(/'/g, '')) : []);
    const named = (role: string, what: string) => texts(new RegExp(`'${role}'\\]? \\? \\{[^}]*'${what}': \\[([^\\]]*)\\]`).exec(first)?.[1]);

    for (const r of registry.roles) {
      expect([r.id, named(r.id, 'gives').sort()]).toEqual([r.id, [...(r.gives ?? [])].sort()]);
      expect([r.id, named(r.id, 'lists').sort()]).toEqual([r.id, ROLE_LISTS.filter((l) => !withheldFrom(roles, r.id, []).includes(l)).sort()]);
    }

    for (const r of registry.roles) expect((r.gives ?? []).filter((f) => !registry.grants.some((g) => g.field === f))).toEqual([]);
  });

  it('hide screens, not what the screens a role opens can do: a hidden screen still provides its services', () => {
    const marketing = member('marketing');

    // Marketing does not open Timekeeping, and Payroll, once given to them, still reads the days Timekeeping keeps.
    expect(registryFor(registry, marketing).modules.map((m) => m.id)).not.toContain('timekeeping');
    expect(findService(providersFor(registry, marketing), SERVICES.employeeAttendance)).toBeDefined();
    // And a voucher still prints its signatures at the size Company Details keeps.
    expect(findService(providersFor(registry, marketing), SERVICES.signatureSizes)).toBeDefined();

    for (const r of registry.roles) expect(providersFor(registry, member(r.id)).map((m) => m.id)).toEqual(expect.arrayContaining(open));
  });
});

describe.each(roles.map((r) => r.id))('signed in as %s', (role) => {
  it('renders every screen the role opens without errors, and lists no other', async () => {
    const who = member(role);
    const store = await KeystoneStore.open({ ...platform, who }, registry.modules.flatMap((m) => (m.onOpen ? [m.onOpen] : [])));
    const seen = registryFor(registry, who).modules;
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      for (const m of seen) {
        window.location.hash = `#${m.id}`;
        const view = render(<App store={store} registry={registry} />);
        await act(async () => {});

        expect(screen.queryByText('This screen hit a problem')).toBeNull();
        const rail = within(screen.getByRole('navigation', { name: 'Keystone' }));

        // A page of Settings is listed there, and Settings is the rail's entry for it (docs/adr/0081).
        expect(rail.getByRole('button', { current: 'page' })).toHaveTextContent(m.settings ? 'Settings' : m.title);

        if (m.settings || m.collectsSettings) {
          const list = within(screen.getByRole('navigation', { name: 'Settings' }));

          expect(list.getAllByRole('button').map((b) => b.textContent)).toEqual(settingsOf(seen).flatMap((g) => g.pages.map((p) => p.title)));

          if (m.settings) expect(list.getByRole('button', { current: 'page' })).toHaveTextContent(m.title);
        }

        // The menu under their name holds the screens of their own (My Profile): open, the rail shows every screen but the
        // pages only Settings lists.
        const account = rail.getByRole('button', { name: 'Bea Lim', description: (d) => d.startsWith(`${roles.find((r) => r.id === role)?.label} · `) });

        if (account.getAttribute('aria-expanded') === 'false') fireEvent.click(account);
        expect(rail.getAllByRole('listitem').map((li) => within(li).getByRole('button').querySelector(':scope > span:not([aria-hidden])')?.textContent)).toEqual(railTitles(seen));
        view.unmount();
      }

      // A screen the role does not open is not a route for them: its address opens their first screen.
      const closed = registry.modules.find((m) => !seen.includes(m));

      if (closed) {
        window.location.hash = `#${closed.id}`;
        const view = render(<App store={store} registry={registry} />);
        await act(async () => {});

        expect(within(screen.getByRole('navigation', { name: 'Keystone' })).getByRole('button', { current: 'page' })).toHaveTextContent(seen[0].title);
        expect(screen.queryByRole('heading', { level: 1, name: closed.title })).toBeNull();
        view.unmount();
      }

      expect(errors).not.toHaveBeenCalled();
    } finally {
      errors.mockRestore();
    }
  }, 60000);
});

describe('the cloud platform keeping a role', () => {
  const ceo: Member = { uid: 'owner-1', name: 'Mark Reyes', role: 'owner' };
  const ana: Member = { uid: 'hr-1', name: 'Ana Cruz', role: 'staff' };

  it('starts a new account as staff, or with a role this Keystone names, never as a CEO', () => {
    expect(roleToStart(roles, undefined)).toBe('staff');
    expect(roleToStart(roles, 'staff')).toBe('staff');
    expect(roleToStart(roles, 'hr-intern')).toBe('hr-intern');
    expect(() => roleToStart(roles, 'owner')).toThrow(NO_SUCH_ROLE);
    expect(() => roleToStart(roles, 'sales-intern')).toThrow(NO_SUCH_ROLE);
    expect(() => roleToStart([], 'hr-intern')).toThrow(NO_SUCH_ROLE);
  });

  it('writes another member\'s role only for the CEO, never their own, and never makes a CEO', () => {
    expect(roleToWrite(roles, 'hr-intern', ana.uid, ceo)).toBe('hr-intern');
    expect(roleToWrite(roles, 'staff', ana.uid, ceo)).toBe('staff');
    expect(() => roleToWrite(roles, 'hr-intern', ceo.uid, ana)).toThrow(ONLY_OWNER_CHANGES_ROLES);
    expect(() => roleToWrite(roles, 'it-intern', ana.uid, ana)).toThrow(ONLY_OWNER_CHANGES_ROLES);
    expect(() => roleToWrite(roles, 'staff', ana.uid, { ...ana, role: 'it-intern' })).toThrow(ONLY_OWNER_CHANGES_ROLES);
    expect(() => roleToWrite(roles, 'staff', ceo.uid, ceo)).toThrow(NOT_YOUR_OWN_ROLE);
    expect(() => roleToWrite(roles, 'owner', ana.uid, ceo)).toThrow(NO_SUCH_ROLE);
    expect(() => roleToWrite(roles, 'sales-intern', ana.uid, ceo)).toThrow(NO_SUCH_ROLE);
  });
  it('keeps a ticked role only for the CEO and IT, never one that opens everything, and made from one that does not', () => {
    const it_: Member = { ...ana, role: 'it-intern' };
    const desk: SavedRole = { id: 'executive-assistant', name: 'Executive Assistant', kind: 'marketing', opens: ['directory'], gives: [], lists: ['dir'] };

    for (const who of [ceo, it_]) expect(roleToSave(roles, desk, who)).toBe(desk);
    expect(roleToSave(roles, { ...desk, id: 'hr', kind: 'hr' }, it_).id).toBe('hr');

    for (const role of ['staff', 'hr', 'marketing', 'intern', 'executive-assistant']) expect(() => roleToSave(roles, desk, { ...ana, role })).toThrow(ONLY_ADMINS_EDIT_ROLES);

    for (const wrong of [
      { id: 'it-intern', kind: 'it-intern' }, { kind: 'it-intern' }, { kind: 'owner' }, { kind: 'sales' }, { id: 'owner' }, { id: 'staff' }, { id: 'hr', kind: 'marketing' }, { id: 'marketing-intern' },
    ]) expect(() => roleToSave(roles, { ...desk, ...wrong }, ceo), JSON.stringify(wrong)).toThrow(NO_SUCH_ROLE);
  });
});
