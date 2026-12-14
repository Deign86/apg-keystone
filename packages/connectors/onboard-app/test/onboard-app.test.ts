import { describe, expect, it } from 'vitest';
import type { PlatformName, SystemBridge } from '@keystone/core';
import { onboardAppConnector } from '../src';

/** A fake computer that records what it was asked to open, and never starts an app. */
function computer(platform: PlatformName) {
  const opened: string[] = [];

  const system: SystemBridge = {
    platform,
    locateApp: async () => { throw new Error('a served web app is never looked for'); },
    launchApp: async () => { throw new Error('a served web app is never started'); },
    openUrl: async (u) => { opened.push(u); },
  };

  return { system, opened };
}

describe('the APG Onboard shortcut', () => {
  it('opens the address this build was given, on a computer and in the web app alike', async () => {
    for (const platform of ['windows', 'macos', 'web'] as const) {
      const { system, opened } = computer(platform);

      expect(await onboardAppConnector('http://hr-pc.local:4310').open({ system })).toBeUndefined();
      expect(opened).toEqual([new URL('http://hr-pc.local:4310').href]);
    }
  });

  it('without an address, opens nothing and says so', async () => {
    const { system, opened } = computer('windows');

    expect(await onboardAppConnector(undefined).open({ system })).toBe('APG Onboard has no address in this version of Keystone yet, so it cannot be opened from here. Ask IT for its address.');
    expect(opened).toEqual([]);
  });

  it('offers no update: the app is served, so it is always its latest', () => {
    expect(onboardAppConnector('http://hr-pc.local:4310').update).toBeUndefined();
  });

  it('shows the app’s own logo', () => {
    expect(onboardAppConnector(undefined).logo).toMatch(/logo\.png$/);
  });
});
