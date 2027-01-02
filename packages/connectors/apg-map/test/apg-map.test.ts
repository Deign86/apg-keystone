import { describe, expect, it } from 'vitest';
import type { SystemBridge } from '@keystone/core';
import { apgMapConnector } from '../src';

describe('the APG map shortcut', () => {
  it('opens List-It’s map in the browser, on the desktop and on the web alike', async () => {
    for (const platform of ['macos', 'windows', 'web'] as const) {
      const opened: string[] = [];

      const system: SystemBridge = {
        platform,
        locateApp: async () => null,
        launchApp: async () => {},
        openUrl: async (u) => { opened.push(u); },
      };

      await apgMapConnector.open({ system });

      expect(opened).toEqual(['https://listit.alphapremiergroup.com/#/map']);
    }
  });

  it('offers no update: the map is served, so whoever opens it has the latest (docs/adr/0035)', () => {
    expect(apgMapConnector.update).toBeUndefined();
  });
});
