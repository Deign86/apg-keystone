import { describe, expect, it } from 'vitest';
import type { PlatformName, SystemBridge } from '@keystone/core';
import { dailyProgressAppConnector } from '../src';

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

describe('the APG Daily Progress Report shortcut', () => {
  it('opens the address this build was given, on a computer and in the web app alike', async () => {
    for (const platform of ['windows', 'macos', 'web'] as const) {
      const { system, opened } = computer(platform);

      expect(await dailyProgressAppConnector('https://dpr.alphapremiergroup.test').open({ system })).toBeUndefined();
      expect(opened).toEqual([new URL('https://dpr.alphapremiergroup.test').href]);
    }
  });

  it('without an address, opens nothing and says so', async () => {
    const { system, opened } = computer('windows');

    expect(await dailyProgressAppConnector(undefined).open({ system })).toBe('APG Daily Progress Report has no address in this version of Keystone yet, so it cannot be opened from here. Ask IT for its address.');
    expect(opened).toEqual([]);
  });

  it('offers no update: the app is served, so it is always its latest', () => {
    expect(dailyProgressAppConnector('https://dpr.alphapremiergroup.test').update).toBeUndefined();
  });

  it('shows the app’s own logo', () => {
    expect(dailyProgressAppConnector(undefined).logo).toMatch(/logo\.png$/);
  });
});
