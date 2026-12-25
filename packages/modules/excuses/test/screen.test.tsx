import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyState, SERVICES, type Accounts, type Ctx, type Member, type MemberAccount } from '@keystone/core';
import { App, buildRegistry, KeystoneStore } from '@keystone/kit';
import { memoryPlatform } from '@keystone/kit/testing';
import { excusesModule } from '../src';
import { ACCOUNTS_UNREAD, answerLetter, APPROVER, letterOf, newLetter, saveOffice, sendLetter } from '../src/rules';

// Sending a group's letter while the accounts are still being read, as on a slow connection. Everyone here is made up.

const bianca: Member = { uid: 'u-bianca', name: 'Bianca Torres', role: 'marketing-intern' };
const carlo: Member = { uid: 'u-carlo', name: 'Carlo Mendoza', role: 'it-intern' };
const hr: Member = { uid: 'u-hr', name: 'Carmela Reyes', role: 'staff', grants: [APPROVER.field] };
const everyone: MemberAccount[] = [bianca, carlo, hr].map(({ uid, name, role }) => ({ uid, name, role, email: '' }));

/** Bianca's letter for Carlo and herself, returned by HR for a change. */
function returned() {
  const as = (who: Member): Ctx => ({ now: () => new Date(), who });
  const person = { name: 'Carmela Reyes', title: 'HR Officer' };
  const s = saveOffice(emptyState(), { to: person, greeting: 'Dear Ma’am Carmela:', noted: { intern: [person], employee: [person] } }, as(hr)).state;

  const sent = sendLetter(s, {
    ...newLetter(s, as(bianca)), department: 'Marketing', reason: 'as we are required to attend our thesis defense at the university', signing: 'hand', group: true,
    others: [{ name: 'Carlo Mendoza', position: '', signature: '' }],
  }, as(bianca), everyone);

  expect(sent.record.uids).toEqual(['u-bianca', 'u-carlo']);

  return { no: sent.record.no, state: answerLetter(sent.state, sent.record.no, 'Returned', 'Add the time.', as(hr)).state };
}

/** Bianca has her returned letter open, and the accounts answer as `list` does. */
async function open(list: Accounts['list']) {
  const { no, state } = returned();
  const accounts: Accounts = { list, create: async () => { throw new Error('Not in these tests.'); }, remove: async () => {}, changePassword: async () => {}, rename: async () => {} };
  const store = await KeystoneStore.open({ ...memoryPlatform(JSON.stringify(state)).platform, who: bianca, provides: { [SERVICES.accounts]: accounts } });

  window.location.hash = '#excuses';
  render(<App store={store} registry={buildRegistry([excusesModule], [])} />);
  await act(async () => {});
  fireEvent.click(screen.getByRole('row', { name: new RegExp(`^${no}`) }));
  const form = within(await screen.findByRole('form', { name: `Editing ${no}` }));

  return { letter: () => letterOf(store.getState(), no), sendAgain: () => act(async () => { fireEvent.click(form.getByRole('button', { name: 'Send again' })); }) };
}

afterEach(() => { cleanup(); window.location.hash = ''; });

describe('sending a group’s letter', () => {
  it('waits for the accounts, so everyone on it still sees it', async () => {
    let answer = (_: MemberAccount[]) => {};
    const { letter, sendAgain } = await open(() => new Promise((done) => { answer = done; }));

    await sendAgain();
    expect(letter()?.status).toBe('Returned');
    expect(screen.getByRole('button', { name: 'Sending…' })).toBeInTheDocument();

    await act(async () => answer(everyone));
    expect(letter()).toMatchObject({ status: 'For Review', uids: ['u-bianca', 'u-carlo'] });
  });

  it('is not sent while the accounts cannot be read, says so, and asks for them again', async () => {
    let online = false;

    const { letter, sendAgain } = await open(async () => {
      if (!online) throw new Error('offline');

      return everyone;
    });

    await sendAgain();
    expect(letter()?.status).toBe('Returned');
    expect(screen.getByText(ACCOUNTS_UNREAD)).toBeInTheDocument();

    online = true;
    await sendAgain();
    expect(letter()).toMatchObject({ status: 'For Review', uids: ['u-bianca', 'u-carlo'] });
  });
});
