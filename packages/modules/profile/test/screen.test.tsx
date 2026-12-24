import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { companyOf, SERVICES, signerOf, type Accounts, type Member } from '@keystone/core';
import { sampleState } from '@keystone/core/sample';
import { App, buildRegistry, KeystoneStore } from '@keystone/kit';
import { memoryPlatform } from '@keystone/kit/testing';
import { profileModule } from '../src';

// My Profile against a stand-in for the sign-in (the platform's `accounts` service), as the cloud build provides it: whoever is
// signed in changes their name, the rail shows it at once, and a computer with nobody signed in has no profile.

const owner: Member = { uid: 'owner-1', name: 'Deign Lazaro', role: 'owner' };

const hr: Member = { uid: 'hr-1', name: 'Ana Cruz', role: 'staff' };

const { platform: base } = memoryPlatform();

const signIn = (): Accounts => ({
  list: vi.fn(async () => []), create: vi.fn(), remove: vi.fn(async () => {}), changePassword: vi.fn(async () => {}), rename: vi.fn(async () => {}),
  setBank: vi.fn(async () => {}), setSignatory: vi.fn(async () => {}),
});

async function open(who?: Member, accounts?: Accounts) {
  const store = await KeystoneStore.open({ ...base, ...(who && { who }), ...(accounts && { provides: { [SERVICES.accounts]: accounts } }) });

  window.location.hash = '#profile';
  render(<App store={store} registry={buildRegistry([profileModule], [])} />);
  await act(async () => {});

  return store;
}

async function rename(name: string) {
  const form = screen.getByRole('form', { name: 'Your profile' });

  fireEvent.change(within(form).getByRole('textbox', { name: 'Your name' }), { target: { value: name } });
  fireEvent.click(within(form).getByRole('button', { name: 'Save name' }));
  await act(async () => {});
}

afterEach(() => {
  window.location.hash = '';
});

describe('My Profile', () => {
  it('changes the name of whoever is signed in, and the rail shows it at once', async () => {
    const accounts = signIn();
    const store = await open(owner, accounts);
    const rail = within(screen.getByRole('navigation', { name: 'Keystone' }));

    expect(rail.getByRole('button', { name: 'Deign Lazaro', description: /^CEO · / })).toBeInTheDocument();
    await rename('  Mark Anthony   Santos ');

    expect(accounts.rename).toHaveBeenCalledWith('Mark Anthony Santos');
    expect(rail.getByRole('button', { name: 'Mark Anthony Santos', description: /^CEO · / })).toBeInTheDocument();
    expect(store.ctx.who).toEqual({ uid: 'owner-1', name: 'Mark Anthony Santos', role: 'owner' });
    expect(store.state.log[0].text).toBe('Deign Lazaro changed their name to Mark Anthony Santos.');
  });

  it('keeps the name when the sign-in refuses, and says why on the form', async () => {
    const accounts = signIn();
    vi.mocked(accounts.rename).mockRejectedValue(new Error('Keystone could not reach APG\'s records. Check the connection and try again.'));
    const store = await open(owner, accounts);

    await rename('Mark Anthony Santos');

    expect(screen.getByRole('alert')).toHaveTextContent('Keystone could not reach APG\'s records.');
    // Not about the name, so the name is not marked.
    expect(screen.getByRole('textbox', { name: 'Your name' })).not.toHaveAttribute('aria-invalid', 'true');
    expect(store.ctx.who?.name).toBe('Deign Lazaro');
    expect(store.state.log).toHaveLength(0);
  });

  it('refuses a blank name before asking the sign-in', async () => {
    const accounts = signIn();
    await open(owner, accounts);

    await rename('  ');

    expect(screen.getByRole('alert')).toHaveTextContent('Enter your name, as Keystone should show it.');
    expect(accounts.rename).not.toHaveBeenCalled();
    // The name field is marked and has the focus; typing in it clears the mark.
    const name = screen.getByRole('textbox', { name: 'Your name' });

    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveFocus();
    fireEvent.change(name, { target: { value: 'Mark' } });
    expect(name).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('saves the bank account of whoever is signed in, which their next request for funds starts with', async () => {
    const accounts = signIn();
    const store = await open(owner, accounts);
    const form = screen.getByRole('form', { name: 'Your bank account' });
    const type = (label: string, value: string) => fireEvent.change(within(form).getByRole('textbox', { name: label }), { target: { value } });

    // Refused before asking the sign-in, with the field marked.
    type('Bank', 'BDO');
    fireEvent.click(within(form).getByRole('button', { name: 'Save bank account' }));
    await act(async () => {});
    expect(within(form).getByRole('alert')).toHaveTextContent('Enter the account name, as the bank holds it.');
    expect(within(form).getByRole('textbox', { name: 'Account name' })).toHaveAttribute('aria-invalid', 'true');
    expect(accounts.setBank).not.toHaveBeenCalled();

    type('Account name', 'Deign Lazaro');
    type('Account number', '0012 3456 7890');
    fireEvent.click(within(form).getByRole('button', { name: 'Save bank account' }));
    await act(async () => {});
    const bank = { bank: 'BDO', branch: '', name: 'Deign Lazaro', number: '0012 3456 7890' };

    expect(accounts.setBank).toHaveBeenCalledWith(bank);
    expect(store.ctx.who?.bank).toEqual(bank);
    expect(store.state.log[0].text).toBe('Deign Lazaro saved their bank account.');
    expect(within(form).getByText('Saved with your sign-in.')).toBeInTheDocument();
  });

  it('links whoever is signed in to their signature on Company Details, which they then sign with (docs/adr/0058)', async () => {
    const accounts = signIn();
    const signed = { ...sampleState(), company: { ...companyOf(sampleState()), signatures: { 'DEIGN B. LAZARO': 'data:image/png;base64,iVBORw0KGgo=' } } };
    const store = await KeystoneStore.open({ ...memoryPlatform(JSON.stringify(signed)).platform, who: owner, provides: { [SERVICES.accounts]: accounts } });

    window.location.hash = '#profile';
    render(<App store={store} registry={buildRegistry([profileModule], [])} />);
    await act(async () => {});
    const form = screen.getByRole('form', { name: 'Your signature' });

    expect(within(form).getByText('Not linked yet.')).toBeInTheDocument();
    fireEvent.click(within(form).getByRole('combobox', { name: 'Your signature on Company Details' }));
    await act(async () => {});
    const option = await screen.findByRole('option', { name: 'DEIGN B. LAZARO' });
    fireEvent.pointerDown(option);
    fireEvent.click(option);
    await act(async () => {});
    expect(within(form).getByRole('img', { name: 'Signature of DEIGN B. LAZARO' })).toBeInTheDocument();

    fireEvent.click(within(form).getByRole('button', { name: 'Link signature' }));
    await act(async () => {});
    expect(accounts.setSignatory).toHaveBeenCalledWith('DEIGN B. LAZARO');
    expect(store.ctx.who?.signatory).toBe('DEIGN B. LAZARO');
    expect(signerOf(store.ctx)).toBe('DEIGN B. LAZARO');
    expect(store.state.log[0].text).toBe('Deign Lazaro linked their sign-in to the signature of DEIGN B. LAZARO.');
    expect(within(form).getByText('Linked to DEIGN B. LAZARO.')).toBeInTheDocument();
  });

  it('lets staff change their own password after checking what they typed, and logs it', async () => {
    const accounts = signIn();
    const store = await open(hr, accounts);

    fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change password' });

    const type = async (current: string, next: string, again: string) => {
      fireEvent.change(within(dialog).getByLabelText('Current password'), { target: { value: current } });
      fireEvent.change(within(dialog).getByLabelText('New password'), { target: { value: next } });
      fireEvent.change(within(dialog).getByLabelText('New password again'), { target: { value: again } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Change password' }));
      await act(async () => {});
    };

    // A slip is caught before the sign-in is asked.
    await type('old-password', 'new-password-1', 'new-password-2');
    expect(within(dialog).getByRole('alert')).toHaveTextContent('The new password and its repeat do not match.');
    expect(accounts.changePassword).not.toHaveBeenCalled();
    // The repeat is marked and has the focus, and typing in it clears the mark.
    expect(within(dialog).getByLabelText('New password again')).toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).getByLabelText('New password again')).toHaveFocus();
    expect(within(dialog).getByLabelText('New password')).not.toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(within(dialog).getByLabelText('New password again'), { target: { value: 'new-password-1' } });
    expect(within(dialog).getByLabelText('New password again')).not.toHaveAttribute('aria-invalid', 'true');

    await type('old-password', 'new-password-1', 'new-password-1');
    expect(accounts.changePassword).toHaveBeenCalledWith('old-password', 'new-password-1');
    expect(screen.queryByRole('dialog', { name: 'Change password' })).toBeNull();
    expect(store.state.log[0]).toMatchObject({ mod: 'PROF', text: 'Ana Cruz changed their password.' });
    expect(JSON.stringify(store.state)).not.toContain('new-password-1');
  });

  it('keeps the password form open with the sign-in\'s reason when it refuses', async () => {
    const accounts = signIn();

    vi.mocked(accounts.changePassword).mockRejectedValue(new Error('That is not your current password.'));
    const store = await open(owner, accounts);
    const log = store.state.log.length;

    fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change password' });

    fireEvent.change(within(dialog).getByLabelText('Current password'), { target: { value: 'not-it' } });
    fireEvent.change(within(dialog).getByLabelText('New password'), { target: { value: 'new-password-1' } });
    fireEvent.change(within(dialog).getByLabelText('New password again'), { target: { value: 'new-password-1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change password' }));
    await act(async () => {});

    expect(within(dialog).getByRole('alert')).toHaveTextContent('That is not your current password.');
    expect(within(dialog).getByRole('button', { name: 'Change password' })).toBeEnabled();
    expect(store.state.log).toHaveLength(log);
  });

  it('with nobody signed in, says there is no profile', async () => {
    await open();

    expect(screen.getByText(/there is no profile to change/)).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Your profile' })).toBeNull();
  });
});
