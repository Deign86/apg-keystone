import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SERVICES, type Accounts, type Connector, type Member, type MemberAccount, type MemberGrant, type MemberRole, type NewAccount } from '@keystone/core';
import { App, buildRegistry, KeystoneStore, type ModuleDef } from '@keystone/kit';
import { UNDERSTOOD } from '@keystone/ui';
import { memoryPlatform } from '@keystone/kit/testing';
import { accountsModule } from '../src';

// The User Accounts screen against a stand-in for the sign-in (the platform's `accounts` service), as the cloud build provides it:
// the CEO makes and removes staff accounts, staff only see who has one, and a computer with nobody signed in has none of it.

const owner: Member = { uid: 'owner-1', name: 'Mark Reyes', role: 'owner' };
const hr: Member = { uid: 'hr-1', name: 'Ana Cruz', role: 'staff' };

const { platform: base } = memoryPlatform();

/**
 * What a connected system lets the CEO give a staff member, worded as the attendance connector contributes it
 * (packages/connectors/attendance, which a module cannot import): the sentences below are the ones the screen has
 * always shown.
 */
const admin: MemberGrant = {
  field: 'attendanceAdmin',
  label: 'Attendance admin',
  as: 'an attendance admin',
  opens: 'the attendance tracker\'s admin screens',
  asks: {
    give: (who) => `${who} will open the attendance tracker's admin screens with their own email and password: interns, attendance, payroll and its settings.`,
    take: (who) => `${who} will no longer open the attendance tracker's admin screens with this account. An admin card they hold still works there.`,
  },
};

/** A connected system that contributes it, as the attendance tracker's connector does. */
const tracker: Connector = { id: 'tracker', name: 'Tracker', logo: 'tracker.png', open: async () => {}, memberGrant: admin };

/** Roles a Keystone names besides staff (docs/adr/0072), made up here: a module cannot import the app's own list. */
const roles: MemberRole[] = [
  { id: 'desk-intern', label: 'Desk Intern', opens: ['accounts', 'ledger'] },
  { id: 'it-intern', label: 'IT Intern', opens: 'all' },
];

/** Another screen, for a role to open or not. */
const ledger: ModuleDef = { id: 'ledger', title: 'Ledger', blurb: '', order: 1, Screen: () => null };
const vault: ModuleDef = { id: 'vault', title: 'Vault', blurb: '', order: 2, Screen: () => null };

/** The sign-in's members, with `create` recording what it was asked and answering as `made` says. */
function signIn(made: (a: NewAccount) => Promise<MemberAccount> = async (a) => ({ uid: 'new-1', name: a.name, email: a.email, role: a.role ?? 'staff' })) {
  const members: MemberAccount[] = [{ ...owner, email: 'mark@alphapremiergroup.com' }, { ...hr, email: 'ana.cruz@alphapremiergroup.com' }];

  const accounts: Accounts = {
    list: vi.fn(async () => members), create: vi.fn(made), remove: vi.fn(async () => {}), changePassword: vi.fn(async () => {}),
    rename: vi.fn(async () => {}), setGrant: vi.fn(async () => {}), setRole: vi.fn(async () => {}),
  };

  return accounts;
}

async function open(who?: Member, accounts?: Accounts, connectors: Connector[] = [tracker], named: MemberRole[] = []) {
  const store = await KeystoneStore.open({ ...base, ...(who && { who }), ...(accounts && { provides: { [SERVICES.accounts]: accounts } }) });

  window.location.hash = '#accounts';
  render(<App store={store} registry={buildRegistry(named.length ? [accountsModule, ledger, vault] : [accountsModule], connectors, named)} />);
  await act(async () => {});

  return store;
}

/** Picks an item of the Role list in a form. A mouse click on an item starts with the pointer going down on it. */
async function pickRole(form: HTMLElement, label: string) {
  fireEvent.click(within(form).getByRole('combobox', { name: 'Role' }));
  await act(async () => {});
  const option = await screen.findByRole('option', { name: label });

  fireEvent.pointerDown(option);
  fireEvent.click(option);
  await act(async () => {});
}

async function fill(dialog: HTMLElement, name: string, email: string, password: string) {
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'Name' }), { target: { value: name } });
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'Email' }), { target: { value: email } });
  fireEvent.change(within(dialog).getByLabelText('Password'), { target: { value: password } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Make account' }));
  await act(async () => {});
}

/** Opens a row's ⋯ menu and picks Remove…, then answers the question with Remove account. */
async function removeFromRow(name: string) {
  fireEvent.click(screen.getByRole('button', { name: `Actions for ${name}` }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove…' }));
  const dialog = within(await screen.findByRole('alertdialog', { name: `Remove ${name}?` }));

  // A destructive confirmation works only once it is ticked as understood.
  expect(dialog.getByRole('button', { name: 'Remove account' })).toBeDisabled();
  fireEvent.click(dialog.getByRole('checkbox', { name: UNDERSTOOD }));
  fireEvent.click(dialog.getByRole('button', { name: 'Remove account' }));
  await act(async () => {});
}

afterEach(() => {
  window.location.hash = '';
});

describe('an intern\'s account (docs/adr/0083)', () => {
  const cards = [{ id: 'APG-2026-132', name: 'Hana Go' }, { id: 'APG-2026-131', name: 'Gio Sy' }, { id: 'APG-2026-100', name: 'Lea Tan' }];
  const hana: MemberAccount = { uid: 'hana-1', name: 'Hana Go', role: 'staff', email: 'hana@keystone.test', internId: 'APG-2026-132' };

  function withInterns(members: MemberAccount[], ended: { id: string; endedOn: string }[]): Accounts {
    return { ...signIn(), list: vi.fn(async () => members), interns: vi.fn(async () => ({ cards, ended })), linkIntern: vi.fn(async () => {}) };
  }

  const all = (...more: MemberAccount[]): MemberAccount[] => [{ ...owner, email: 'mark@alphapremiergroup.com' }, { ...hr, email: 'ana.cruz@alphapremiergroup.com' }, ...more];

  it('reminds the CEO, and only the CEO, of an account a finished intern still has', async () => {
    await open(owner, withInterns(all(hana), [{ id: 'APG-2026-132', endedOn: '2026-12-22' }]));

    expect(screen.getByText('1 finished intern still has an account')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: '' })).toHaveTextContent('Hana Go finished on Dec 22, 2026.');
    expect(screen.getByText('Internship finished Dec 22, 2026')).toBeInTheDocument();
  });

  it('says nothing of it to staff, and asks for nothing', async () => {
    const accounts = withInterns(all(hana), [{ id: 'APG-2026-132', endedOn: '2026-12-22' }]);

    await open(hr, accounts);
    expect(screen.queryByText(/finished/)).toBeNull();
    expect(accounts.interns).not.toHaveBeenCalled();
  });

  it('makes an intern\'s account from their ID card, offering only interns still here with no account', async () => {
    const accounts = withInterns(all(hana), [{ id: 'APG-2026-100', endedOn: '2026-10-01' }]);

    await open(owner, accounts);
    fireEvent.click(screen.getByRole('button', { name: 'Make account' }));
    const dialog = await screen.findByRole('dialog', { name: 'Make account' });

    fireEvent.click(within(dialog).getByRole('combobox', { name: 'ID card' }));
    await act(async () => {});
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual(['Not an intern', 'Gio Sy · APG-2026-131']);
    const gio = screen.getByRole('option', { name: 'Gio Sy · APG-2026-131' });

    fireEvent.pointerDown(gio);
    fireEvent.click(gio);
    await act(async () => {});
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue('Gio Sy');
    await fill(dialog, 'Gio Sy', 'gio@keystone.test', 'starting-password-1');
    expect(accounts.create).toHaveBeenCalledWith({ name: 'Gio Sy', email: 'gio@keystone.test', password: 'starting-password-1', internId: 'APG-2026-131' });
  });

  it('links an account already made, a finished intern\'s too, and logs it', async () => {
    const accounts = withInterns(all(), [{ id: 'APG-2026-100', endedOn: '2026-10-01' }]);
    const store = await open(owner, accounts);

    fireEvent.click(screen.getByRole('button', { name: 'Actions for Ana Cruz' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'ID card…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ana Cruz\'s ID card' });

    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.click(within(dialog).getByRole('combobox', { name: 'ID card' }));
    await act(async () => {});
    const lea = await screen.findByRole('option', { name: 'Lea Tan · APG-2026-100 · finished' });

    fireEvent.pointerDown(lea);
    fireEvent.click(lea);
    await act(async () => {});
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await act(async () => {});
    expect(accounts.linkIntern).toHaveBeenCalledWith('hr-1', 'APG-2026-100');
    expect(store.state.log[0]).toMatchObject({ mod: 'ACCT', text: 'Ana Cruz (ana.cruz@alphapremiergroup.com) linked to ID card APG-2026-100.' });
    expect(screen.getByText('1 finished intern still has an account')).toBeInTheDocument();
  });

  it('keeps the accounts as they were when the cards cannot be read', async () => {
    await open(owner, { ...signIn(), interns: async () => { throw new Error('No connection.'); }, linkIntern: vi.fn(async () => {}) });

    fireEvent.click(screen.getByRole('button', { name: 'Actions for Ana Cruz' }));
    expect(await screen.findByRole('menuitem', { name: 'Remove…' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'ID card…' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('User Accounts', () => {
  it('has no accounts to make where the records are on this computer', async () => {
    await open();

    expect(screen.getByRole('heading', { level: 1, name: 'User Accounts' })).toBeInTheDocument();
    expect(screen.getByText(/^This Keystone keeps its records on this computer, where nobody signs in/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Make account' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Change password' })).toBeNull();
  });

  it('shows staff who can open the records, and never offers to make an account', async () => {
    const accounts = signIn();

    await open(hr, accounts);
    const table = screen.getByRole('table', { name: 'User accounts' });

    expect(within(table).getAllByRole('row').map((r) => r.textContent)).toEqual([
      'PersonRole', 'MRMark Reyes mark@alphapremiergroup.comCEO', 'ACAna Cruz (you) ana.cruz@alphapremiergroup.comStaff',
    ]);
    expect(screen.getByText('2 people can open APG\'s records. Only the CEO makes accounts.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Make account' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Actions for / })).toBeNull();
  });

  it('lets IT say who is an employee, their own account too, and nothing else (docs/adr/0103)', async () => {
    const accounts = signIn();
    const inIt: Member = { ...hr, role: 'it-intern' };

    accounts.list = vi.fn(async () => [{ ...owner, email: '' }, { ...inIt, email: '' }]);
    accounts.setWorksAs = vi.fn(async () => {});
    await open(inIt, accounts, [tracker], roles);
    expect(screen.getByText('2 people can open APG\'s records. Only the CEO makes accounts. You may say who is an employee and who is an intern, and which departments they are in.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Ana Cruz' }));
    expect((await screen.findAllByRole('menuitem')).map((m) => m.textContent)).toEqual(['Set as employee…', 'Set as intern…']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Set as employee…' }));
    const asked = within(await screen.findByRole('alertdialog', { name: 'Set Ana Cruz as an employee?' }));

    await act(async () => { fireEvent.click(asked.getByRole('button', { name: 'Set as employee' })); });
    expect(accounts.setWorksAs).toHaveBeenCalledWith('hr-1', 'employee');
    expect(screen.getByRole('row', { name: /^Ana Cruz .* IT Intern Employee/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actions for Mark Reyes' })).toBeNull();
  });

  it('lets the CEO make a staff account, lists it and logs it', async () => {
    const accounts = signIn();
    const store = await open(owner, accounts);

    fireEvent.click(screen.getByRole('button', { name: 'Make account' }));
    const dialog = await screen.findByRole('dialog', { name: 'Make account' });

    // A slip is caught before the sign-in is asked.
    await fill(dialog, 'Liza Bautista', 'liza.bautista@alphapremiergroup.com', 'short');
    expect(within(dialog).getByRole('alert')).toHaveTextContent('The password needs at least 8 characters.');
    expect(accounts.create).not.toHaveBeenCalled();
    // The field it is about is marked and has the focus; the others are not.
    expect(within(dialog).getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByLabelText('Password')).toHaveFocus();
    expect(within(dialog).getByRole('textbox', { name: 'Email' })).not.toHaveAttribute('aria-invalid', 'true');

    await fill(dialog, ' Liza  Bautista ', 'Liza.Bautista@alphapremiergroup.com', 'correct horse');
    expect(accounts.create).toHaveBeenCalledWith({ name: 'Liza Bautista', email: 'liza.bautista@alphapremiergroup.com', password: 'correct horse' });
    expect(screen.queryByRole('dialog', { name: 'Make account' })).toBeNull();
    expect(within(screen.getByRole('table', { name: 'User accounts' })).getByRole('row', { name: /^Liza Bautista liza.bautista@alphapremiergroup.com Staff$/ })).toBeInTheDocument();
    expect(screen.getByText('3 people can open APG\'s records. Make an account for each new staff member.')).toBeInTheDocument();
    expect(store.state.log[0]).toMatchObject({ mod: 'ACCT', text: 'Account made for Liza Bautista (liza.bautista@alphapremiergroup.com), staff.' });
  });

  it('keeps the form open with the sign-in\'s reason when it refuses', async () => {
    const accounts = signIn(async () => { throw new Error('That email already has a sign-in.'); });
    const store = await open(owner, accounts);
    const log = store.state.log.length;

    fireEvent.click(screen.getByRole('button', { name: 'Make account' }));
    const dialog = await screen.findByRole('dialog', { name: 'Make account' });

    await fill(dialog, 'Liza Bautista', 'liza.bautista@alphapremiergroup.com', 'correct horse');
    expect(within(dialog).getByRole('alert')).toHaveTextContent('That email already has a sign-in.');
    expect(within(dialog).getByRole('button', { name: 'Make account' })).toBeEnabled();
    // The sign-in's reason names no field, so none is marked.
    expect(within(dialog).getByRole('textbox', { name: 'Email' })).not.toHaveAttribute('aria-invalid', 'true');
    expect(store.state.log).toHaveLength(log);
  });

  it('says why the accounts could not be read, and reads them again', async () => {
    const accounts = signIn();
    const members = await accounts.list();

    vi.mocked(accounts.list).mockRejectedValue(new Error('Keystone could not reach the cloud.'));
    await open(owner, accounts);
    expect(screen.getByRole('alert')).toHaveTextContent('Keystone could not reach the cloud.');
    expect(screen.getByRole('button', { name: 'Make account' })).toBeDisabled();

    vi.mocked(accounts.list).mockResolvedValue(members);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await act(async () => {});
    expect(screen.queryByRole('alert')).toBeNull();
    expect(within(screen.getByRole('table', { name: 'User accounts' })).getAllByRole('row')).toHaveLength(3);
  });

  it('lets the CEO remove a staff account after asking, and logs it', async () => {
    const accounts = signIn();
    const store = await open(owner, accounts);

    // Only staff rows have a menu: never the CEO's own.
    expect(screen.queryByRole('button', { name: 'Actions for Mark Reyes' })).toBeNull();
    await removeFromRow('Ana Cruz');

    expect(accounts.remove).toHaveBeenCalledWith('hr-1');
    expect(within(screen.getByRole('table', { name: 'User accounts' })).queryByText('Ana Cruz')).toBeNull();
    expect(screen.getByText('1 person can open APG\'s records. Make an account for each new staff member.')).toBeInTheDocument();
    expect(store.state.log[0]).toMatchObject({
      mod: 'ACCT', text: 'Account removed for Ana Cruz (ana.cruz@alphapremiergroup.com); they can no longer open APG\'s records.',
    });
  });

  it('keeps the account listed, and says why, when the sign-in refuses to remove it', async () => {
    const accounts = signIn();

    vi.mocked(accounts.remove).mockRejectedValue(new Error('Only the CEO removes accounts.'));
    const store = await open(owner, accounts);
    const log = store.state.log.length;

    await removeFromRow('Ana Cruz');

    expect(await screen.findByText('Only the CEO removes accounts.')).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'User accounts' })).getByText('Ana Cruz')).toBeInTheDocument();
    expect(store.state.log).toHaveLength(log);
  });

  it('the CEO makes a staff member an attendance admin, and takes it back', async () => {
    const accounts = signIn();
    const store = await open(owner, accounts);
    const table = screen.getByRole('table', { name: 'User accounts' });

    // The CEO's own row offers nothing: a CEO opens the attendance tracker's admin screens already.
    expect(screen.queryByRole('button', { name: 'Actions for Mark Reyes' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Actions for Ana Cruz' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Make attendance admin…' }));
    const question = await screen.findByRole('alertdialog', { name: 'Make Ana Cruz an attendance admin?' });

    expect(question).toHaveTextContent('will open the attendance tracker\'s admin screens with their own email and password');
    expect(accounts.setGrant).not.toHaveBeenCalled();
    fireEvent.click(within(question).getByRole('button', { name: 'Make attendance admin' }));
    await act(async () => {});

    expect(accounts.setGrant).toHaveBeenCalledWith('hr-1', 'attendanceAdmin', true);
    expect(within(table).getByRole('row', { name: /^Ana Cruz ana\.cruz@alphapremiergroup\.com Staff$/ })).toBeInTheDocument();
    expect(store.state.log[0].text).toBe('Ana Cruz (ana.cruz@alphapremiergroup.com) made an attendance admin.');

    fireEvent.click(screen.getByRole('button', { name: 'Actions for Ana Cruz' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove as attendance admin…' }));
    fireEvent.click(within(await screen.findByRole('alertdialog', { name: 'Remove Ana Cruz as attendance admin?' })).getByRole('button', { name: 'Remove as attendance admin' }));
    await act(async () => {});

    expect(accounts.setGrant).toHaveBeenLastCalledWith('hr-1', 'attendanceAdmin', false);
    expect(within(table).getByRole('row', { name: /^Ana Cruz ana\.cruz@alphapremiergroup\.com Staff$/ })).toBeInTheDocument();
  });

  it('a refusal from the cloud changes nothing on screen', async () => {
    const accounts = signIn();

    accounts.setGrant = vi.fn(async () => { throw new Error('Only the CEO decides who opens the attendance tracker\'s admin screens.'); });
    const store = await open(owner, accounts);
    const logged = store.state.log.length;

    fireEvent.click(screen.getByRole('button', { name: 'Actions for Ana Cruz' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Make attendance admin…' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Make attendance admin' }));
    await act(async () => {});

    expect(await screen.findByText('Only the CEO decides who opens the attendance tracker\'s admin screens.')).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'User accounts' })).queryByText(/Attendance admin/)).toBeNull();
    expect(store.state.log).toHaveLength(logged);
  });

  it('offers nothing of a connected system that is not installed, and still removes accounts', async () => {
    const accounts = signIn();

    vi.mocked(accounts.list).mockResolvedValue([{ ...owner, email: 'mark@alphapremiergroup.com' }, { ...hr, email: 'ana.cruz@alphapremiergroup.com', grants: ['attendanceAdmin'] }]);
    await open(owner, accounts, []);

    expect(within(screen.getByRole('table', { name: 'User accounts' })).getByRole('row', { name: /^Ana Cruz ana\.cruz@alphapremiergroup\.com Staff$/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Ana Cruz' }));
    expect((await screen.findAllByRole('menuitem')).map((i) => i.textContent)).toEqual(['Remove…']);
  });

  it('staff are offered none of it', async () => {
    await open(hr, signIn());
    expect(screen.queryByRole('button', { name: /^Actions for/ })).toBeNull();
  });

  // A role besides staff (docs/adr/0072).

  it('offers no role to pick where this Keystone names none', async () => {
    await open(owner, signIn());

    fireEvent.click(screen.getByRole('button', { name: 'Make account' }));
    const dialog = await screen.findByRole('dialog', { name: 'Make account' });

    expect(within(dialog).queryByRole('combobox', { name: 'Role' })).toBeNull();
    expect(within(dialog).getByText('A staff account.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Ana Cruz' }));
    expect((await screen.findAllByRole('menuitem')).map((i) => i.textContent)).toEqual(['Make attendance admin…', 'Remove…']);
  });

  it('lets the CEO make an account with a role, saying what the role opens, and lists and logs it by its name', async () => {
    const accounts = signIn();
    const store = await open(owner, accounts, [tracker], roles);

    fireEvent.click(screen.getByRole('button', { name: 'Make account' }));
    const dialog = await screen.findByRole('dialog', { name: 'Make account' });

    // Nobody is given a role without the CEO choosing it (docs/adr/0092).
    expect(within(dialog).getByRole('combobox', { name: 'Role' })).toHaveTextContent('—');
    expect(within(dialog).getByText('Decides which screens and systems they open.')).toBeInTheDocument();
    await pickRole(dialog, 'Desk Intern');
    expect(within(dialog).getByRole('combobox', { name: 'Role' })).toHaveTextContent('Desk Intern');
    expect(within(dialog).getByText('Opens only Ledger and User Accounts.')).toBeInTheDocument();

    await fill(dialog, 'Liza Bautista', 'liza.bautista@alphapremiergroup.com', 'correct horse');
    expect(accounts.create).toHaveBeenCalledWith({ name: 'Liza Bautista', email: 'liza.bautista@alphapremiergroup.com', password: 'correct horse', role: 'desk-intern' });
    expect(within(screen.getByRole('table', { name: 'User accounts' })).getByRole('row', { name: /^Liza Bautista liza.bautista@alphapremiergroup.com Desk Intern$/ })).toBeInTheDocument();
    expect(store.state.log[0]).toMatchObject({ mod: 'ACCT', text: 'Account made for Liza Bautista (liza.bautista@alphapremiergroup.com), Desk Intern.' });
  });

  it('lets the CEO change a member\'s role, and logs it', async () => {
    const accounts = signIn();
    const store = await open(owner, accounts, [tracker], roles);
    const table = screen.getByRole('table', { name: 'User accounts' });

    // Never the CEO's own.
    expect(screen.queryByRole('button', { name: 'Actions for Mark Reyes' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Ana Cruz' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Change role…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change Ana Cruz\'s role' });

    expect(within(dialog).getByRole('combobox', { name: 'Role' })).toHaveTextContent('Staff');
    expect(within(dialog).getByText('Now: Staff.')).toBeInTheDocument();

    // The role they have is no change: the list is marked, and nothing is asked of the sign-in.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change role' }));
    await act(async () => {});
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Ana Cruz is staff already. Choose another role.');
    expect(accounts.setRole).not.toHaveBeenCalled();

    await pickRole(dialog, 'Desk Intern');
    expect(within(dialog).getByText('Opens only Ledger and User Accounts.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change role' }));
    await act(async () => {});

    expect(accounts.setRole).toHaveBeenCalledWith('hr-1', 'desk-intern');
    expect(screen.queryByRole('dialog', { name: 'Change Ana Cruz\'s role' })).toBeNull();
    expect(within(table).getByRole('row', { name: /^Ana Cruz ana\.cruz@alphapremiergroup\.com Desk Intern$/ })).toBeInTheDocument();
    expect(store.state.log[0]).toMatchObject({ mod: 'ACCT', text: 'Role of Ana Cruz (ana.cruz@alphapremiergroup.com) changed from Staff to Desk Intern.' });
  });

  it('keeps the role form open with the sign-in\'s reason when it refuses, and changes nothing', async () => {
    const accounts = signIn();

    accounts.setRole = vi.fn(async () => { throw new Error('Only the CEO changes roles.'); });
    const store = await open(owner, accounts, [tracker], roles);
    const logged = store.state.log.length;

    fireEvent.click(screen.getByRole('button', { name: 'Actions for Ana Cruz' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Change role…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change Ana Cruz\'s role' });

    await pickRole(dialog, 'IT Intern');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change role' }));
    await act(async () => {});

    expect(within(dialog).getByRole('alert')).toHaveTextContent('Only the CEO changes roles.');
    expect(within(dialog).getByRole('button', { name: 'Change role' })).toBeEnabled();
    expect(store.state.log).toHaveLength(logged);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(within(await screen.findByRole('table', { name: 'User accounts' })).getByRole('row', { name: /^Ana Cruz ana\.cruz@alphapremiergroup\.com Staff$/ })).toBeInTheDocument();
  });

  it('shows a member with a role only the screens it opens, under the role\'s name', async () => {
    const desk: Member = { uid: 'desk-1', name: 'Bea Lim', role: 'desk-intern' };
    const accounts = signIn();

    vi.mocked(accounts.list).mockResolvedValue([{ ...owner, email: 'mark@alphapremiergroup.com' }, { ...desk, email: 'bea.lim@alphapremiergroup.com' }]);
    await open(desk, accounts, [tracker], roles);
    const rail = screen.getByRole('navigation', { name: 'Keystone' });

    // In the rail's order, with the keys that open them.
    expect(within(rail).getAllByRole('listitem').map((li) => within(li).getByRole('button').textContent)).toEqual(['Ledger', 'User Accounts']);
    expect(within(rail).getByRole('button', { name: 'Bea Lim', description: /^Desk Intern · / })).toBeInTheDocument();
    expect(within(screen.getByRole('table', { name: 'User accounts' })).getByRole('row', { name: /^Bea Lim \(you\) bea\.lim@alphapremiergroup\.com Desk Intern$/ })).toBeInTheDocument();
    // They make no account and change no role.
    expect(screen.queryByRole('button', { name: 'Make account' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Actions for/ })).toBeNull();
  });
});
