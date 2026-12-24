import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App, buildRegistry, KeystoneStore, type AppInstaller, type InstallWay, type Platform } from '@keystone/kit';
import { memoryPlatform } from '@keystone/kit/testing';
import { deviceModule } from '../src';

// This Device against a stand-in for the platform: installing the web app here (docs/adr/0047), the version running and
// a newer one (docs/adr/0006).

afterEach(() => {
  vi.useRealTimers();
  window.location.hash = '';
});

/** An installer whose way the test changes, as the browser does when it offers its dialog or Keystone is installed. */
function installerAt(start: InstallWay | null, accepted = true) {
  let way = start;
  const watchers = new Set<() => void>();

  const set = (next: InstallWay | null) => {
    way = next;

    for (const f of watchers) f();
  };

  const installer: AppInstaller = {
    way: () => way,
    watch: (f) => {
      watchers.add(f);

      return () => { watchers.delete(f); };
    },
    prompt: vi.fn(async () => {
      // Dismissed, the browser takes its offer back as well.
      set(null);

      return accepted;
    }),
  };

  return { installer, set };
}

async function open(platform: Partial<Platform> = {}) {
  const store = await KeystoneStore.open({ ...memoryPlatform().platform, ...platform });

  window.location.hash = '#device';
  render(<App store={store} registry={buildRegistry([deviceModule], [])} />);
  await act(async () => {});

  return { rail: within(screen.getByRole('navigation', { name: 'Keystone' })), main: within(screen.getByRole('main')) };
}

describe('installing Keystone', () => {
  it('offers the browser\'s dialog here and not in the rail, opens it on a press, and stops once it is installed', async () => {
    const { installer } = installerAt('prompt');
    const { rail, main } = await open({ installer });

    expect(rail.queryByText(/like an app/)).toBeNull();
    await act(async () => { fireEvent.click(main.getByRole('button', { name: 'Install Keystone' })); });

    expect(installer.prompt).toHaveBeenCalledOnce();
    expect(main.queryByRole('button', { name: 'Install Keystone' })).toBeNull();
    expect(main.getByText('Nothing to do: Keystone is installed already, or this browser does not offer to install it now.')).toBeInTheDocument();
  });

  it('says nothing untrue once the browser\'s dialog is dismissed', async () => {
    const { main } = await open({ installer: installerAt('prompt', false).installer });

    await act(async () => { fireEvent.click(main.getByRole('button', { name: 'Install Keystone' })); });
    expect(main.getByText(/^Nothing to do: .* does not offer to install it now\.$/)).toBeInTheDocument();
  });

  it('says where an iPhone or iPad keeps it, and follows the browser when it offers its own dialog later', async () => {
    const { installer, set } = installerAt(null);
    const { main } = await open({ installer });

    act(() => set('share-menu'));
    expect(main.getByText('To open Keystone like an app, tap Share, then Add to Home Screen.')).toBeInTheDocument();

    act(() => set('prompt'));
    expect(main.getByRole('button', { name: 'Install Keystone' })).toBeInTheDocument();
  });

  it('says the desktop app is installed', async () => {
    const { main } = await open({ kind: 'desktop' });

    expect(main.getByText('Keystone is installed on this computer.')).toBeInTheDocument();
  });
});

describe('the version and its updates', () => {
  it('shows the version running, and offers a newer one when it is out', async () => {
    vi.useFakeTimers();
    const install = vi.fn(async () => {});
    const { main } = await open({ updater: { currentVersion: async () => '0.1.2', check: async () => ({ version: '0.2.0', install }) } });

    expect(main.getByText('Keystone 0.1.2')).toBeInTheDocument();
    expect(main.getByText(/^Keystone looks for a newer version while it is open/)).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(main.getByText('Keystone 0.2.0 is ready.')).toBeInTheDocument();
    await act(async () => { fireEvent.click(main.getByRole('button', { name: 'Update and restart' })); });
    expect(install).toHaveBeenCalledOnce();
  });

  it('says so where Keystone has no version and does not update itself (the browser preview)', async () => {
    const { main } = await open();

    expect(main.getByText('Not known here.')).toBeInTheDocument();
    expect(main.getByText('This Keystone does not update itself.')).toBeInTheDocument();
  });
});
