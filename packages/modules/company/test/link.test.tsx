import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { companyOf, SERVICES, signerOf, type Accounts, type Member, type MemberAccount } from '@keystone/core';
import { sampleState } from '@keystone/core/sample';
import { App, buildRegistry, KeystoneStore } from '@keystone/kit';
import { memoryPlatform } from '@keystone/kit/testing';
import { companyModule } from '../src';

// The CEO linking Keystone accounts to the signatures Company Details keeps (docs/adr/0058), against a stand-in for
// the sign-in (the platform's `accounts` service), as the cloud build provides it.

const owner: Member = { uid: 'ceo-1', name: 'Mark Reyes', role: 'owner' };
const staff: Member = { uid: 'hr-1', name: 'Deign Lazaro', role: 'staff' };
const IMAGE = 'data:image/png;base64,iVBORw0KGgo=';

const signIn = (people: MemberAccount[]): Accounts => ({
  list: vi.fn(async () => people), create: vi.fn(), remove: vi.fn(async () => {}), changePassword: vi.fn(async () => {}), rename: vi.fn(async () => {}),
  linkSignatory: vi.fn(async () => {}),
});

async function open(who: Member, accounts: Accounts) {
  const signed = { ...sampleState(), company: { ...companyOf(sampleState()), signatures: { 'DEIGN B. LAZARO': IMAGE, 'MARK A. REYES': IMAGE } } };
  const store = await KeystoneStore.open({ ...memoryPlatform(JSON.stringify(signed)).platform, who, provides: { [SERVICES.accounts]: accounts } });

  window.location.hash = '#company';
  render(<App store={store} registry={buildRegistry([companyModule], [])} />);
  await act(async () => {});

  return { store, list: screen.getByRole('list', { name: 'Signatures kept' }) };
}

afterEach(() => {
  window.location.hash = '';
});

describe('the Keystone account each signature is linked to', () => {
  it('is picked by the CEO from every account, one account to a signature', async () => {
    const people: MemberAccount[] = [{ ...owner, email: 'mark@apg.ph', signatory: 'DEIGN B. LAZARO' }, { ...staff, email: 'deign@apg.ph' }];
    const accounts = signIn(people);
    const { store, list } = await open(owner, accounts);
    const picker = within(list).getByRole('combobox', { name: 'Keystone account for DEIGN B. LAZARO' });

    expect(picker).toHaveTextContent('Mark Reyes (mark@apg.ph)');
    fireEvent.click(picker);
    await act(async () => {});
    const option = await screen.findByRole('option', { name: 'Deign Lazaro (deign@apg.ph)' });
    fireEvent.pointerDown(option);
    fireEvent.click(option);
    await act(async () => {});

    // Whoever signed with it before no longer does.
    expect(accounts.linkSignatory).toHaveBeenNthCalledWith(1, 'ceo-1', null);
    expect(accounts.linkSignatory).toHaveBeenNthCalledWith(2, 'hr-1', 'DEIGN B. LAZARO');
    expect(within(list).getByRole('combobox', { name: 'Keystone account for DEIGN B. LAZARO' })).toHaveTextContent('Deign Lazaro (deign@apg.ph)');
    expect(store.state.log[0].text).toBe('Signature for DEIGN B. LAZARO linked to Deign Lazaro\'s account.');
    // The CEO's own sign-in follows: no longer linked.
    expect(signerOf(store.ctx)).toBe('Mark Reyes');
  });

  it('is shown to staff, who cannot change it', async () => {
    const accounts = signIn([{ ...staff, email: 'deign@apg.ph', signatory: 'DEIGN B. LAZARO' }]);
    const { list } = await open(staff, accounts);

    expect(within(list).queryByRole('combobox')).toBeNull();
    expect(within(list).getByText('Linked to Deign Lazaro\'s account.')).toBeInTheDocument();
    expect(within(list).getAllByText('No account linked.')).toHaveLength(1);
  });
});
