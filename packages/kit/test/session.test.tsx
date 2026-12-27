import { FeedbackProvider } from '@keystone/ui';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KeystoneProvider } from '../src/context';
import type { AppSession, Platform } from '../src/platform';
import { buildRegistry } from '../src/registry';
import { NOTE_USE_EVERY_MS } from '../src/Session';
import { Shell } from '../src/Shell';
import { KeystoneStore } from '../src/store';
import { memoryPlatform } from './fakes';

const MINUTE = 60_000;

/** What the session was told: each use noted, each sign-out, and what was saved by then. */
interface Told {
  used: number[];
  signOuts: number;
  order: string[];
  /** When another tab on this computer was last used. */
  elsewhere: number;
}

/** The shell of a cloud build that signs out after 10 minutes unused, with what its session was told. */
async function mount(withSession = true) {
  const { platform, files } = memoryPlatform();
  const told: Told = { used: [], signOuts: 0, order: [], elsewhere: 0 };

  const session: AppSession = {
    idleMs: 10 * MINUTE,
    used: (at) => { told.used.push(at); },
    lastUsed: () => Math.max(told.elsewhere, ...told.used),
    signOut: async () => {
      told.signOuts += 1;
      told.order.push(`signed out with ${files.writes} write(s) done`);
    },
  };

  const cloud: Platform = withSession ? { ...platform, session } : platform;
  const store = await KeystoneStore.open(cloud);

  render(
    <FeedbackProvider>
      <KeystoneProvider store={store} registry={buildRegistry([], [])}>
        <Shell />
      </KeystoneProvider>
    </FeedbackProvider>,
  );

  return { store, told };
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const warning = () => screen.queryByRole('alertdialog', { name: 'Still there?' });

describe('signing out', () => {
  afterEach(() => vi.useRealTimers());

  it('offers no sign-out and never times out without a sign-in', async () => {
    vi.useFakeTimers();
    const { told } = await mount(false);

    await wait(60 * MINUTE);
    fireEvent.click(screen.getByRole('button', { name: 'Administrator', expanded: false }));
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
    expect(warning()).toBeNull();
    expect(told.signOuts).toBe(0);
  });

  it('signs out from the menu under the name in the rail, writing the last save first', async () => {
    vi.useFakeTimers();
    const { store, told } = await mount();

    act(() => store.commit({ ...store.state, ext: { ...store.state.ext, pending: { saved: false } } }));
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Administrator', expanded: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await wait(0);

    expect(told.order).toEqual(['signed out with 1 write(s) done']);
  });

  it('asks "Still there?" a minute before, counting down, then signs out after 10 minutes unused', async () => {
    vi.useFakeTimers();
    const { told } = await mount();

    await wait(8 * MINUTE);
    expect(warning()).toBeNull();

    await wait(MINUTE);
    expect(warning()).toHaveTextContent('It signs out in 60 seconds to keep APG\'s records safe.');
    // The safe answer has the focus, so a key pressed by reflex keeps Keystone open.
    await wait(50);
    expect(screen.getByRole('button', { name: 'Stay signed in' })).toHaveFocus();

    await wait(59_000);
    expect(warning()).toHaveTextContent('It signs out in 1 second to keep APG\'s records safe.');
    expect(told.signOuts).toBe(0);

    await wait(1_000);
    expect(told.signOuts).toBe(1);

    await wait(5 * MINUTE);
    expect(told.signOuts).toBe(1);
  });

  it('starts the 10 minutes again with each key press, click or scroll', async () => {
    vi.useFakeTimers();
    const { told } = await mount();

    await wait(8 * MINUTE);
    fireEvent.keyDown(window, { key: 'a' });
    await wait(8 * MINUTE);
    fireEvent.wheel(window);
    await wait(8 * MINUTE);
    fireEvent.pointerDown(window);
    await wait(8 * MINUTE);

    expect(warning()).toBeNull();
    expect(told.signOuts).toBe(0);
  });

  it('once it has asked, only an answer keeps Keystone open: moving the mouse does not', async () => {
    vi.useFakeTimers();
    const { told } = await mount();

    await wait(9 * MINUTE);
    fireEvent.pointerMove(window);
    await wait(1_000);
    expect(warning()).toHaveTextContent('It signs out in 59 seconds');

    fireEvent.click(screen.getByRole('button', { name: 'Stay signed in' }));
    await wait(1_000);
    expect(warning()).toBeNull();

    await wait(8 * MINUTE);
    expect(warning()).toBeNull();
    expect(told.signOuts).toBe(0);
  });

  it('signs out at once when asked to on the warning', async () => {
    vi.useFakeTimers();
    const { told } = await mount();

    await wait(9 * MINUTE);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out now' }));
    await wait(0);

    expect(told.signOuts).toBe(1);
  });

  it('reads the clock, so a computer that slept past the 10 minutes signs out as it wakes', async () => {
    vi.useFakeTimers();
    const { told } = await mount();

    // Asleep: the clock moves on, but no timer runs.
    vi.setSystemTime(Date.now() + 15 * MINUTE);
    await wait(1_000);

    expect(told.signOuts).toBe(1);
  });

  it('stays signed in while another tab is used, and takes the question down when one is', async () => {
    vi.useFakeTimers();
    const { told } = await mount();

    // An interns' app in another tab, noting its use every 30 seconds, for half an hour.
    for (let i = 0; i < 60; i += 1) {
      await wait(30_000);
      told.elsewhere = Date.now();
    }

    expect(warning()).toBeNull();
    expect(told.signOuts).toBe(0);

    await wait(9 * MINUTE + 5_000);
    expect(warning()).toHaveTextContent('Still there?');
    told.elsewhere = Date.now();
    await wait(1_000);
    expect(warning()).toBeNull();

    await wait(10 * MINUTE);
    expect(told.signOuts).toBe(1);
  });

  it('does not take a time still to come for use, as after a clock is put back', async () => {
    vi.useFakeTimers();
    const { told } = await mount();

    told.elsewhere = Date.now() + 60 * MINUTE;
    await wait(10 * MINUTE);
    expect(told.signOuts).toBe(1);
  });

  it('signs out as the computer wakes, though the mouse moves before the clock is looked at', async () => {
    vi.useFakeTimers();
    const { told } = await mount();

    vi.setSystemTime(Date.now() + 8 * 60 * MINUTE);
    fireEvent.pointerMove(window);
    await wait(1_000);
    expect(told.signOuts).toBe(1);
  });

  it('does not take a press on "Sign out now", or the Tab to it, for staying', async () => {
    vi.useFakeTimers();
    await mount();
    await wait(9 * MINUTE + 5_000);
    const leave = screen.getByRole('button', { name: 'Sign out now' });

    fireEvent.pointerDown(leave);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Stay signed in' }), { key: 'Tab' });
    await wait(1_000);
    expect(warning()).toHaveTextContent('Still there?');

    fireEvent.keyDown(screen.getByRole('button', { name: 'Stay signed in' }), { key: 'a' });
    await wait(1_000);
    expect(warning()).toBeNull();
  });

  it('tells the session when it was used, at most every 30 seconds, for the next start', async () => {
    vi.useFakeTimers();
    const { told } = await mount();
    const opened = Date.now();

    for (let i = 0; i < 10; i += 1) {
      await wait(5_000);
      fireEvent.keyDown(window, { key: 'a' });
    }

    expect(told.used).toEqual([opened, opened + NOTE_USE_EVERY_MS]);
  });
});
