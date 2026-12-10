import { describe, expect, it } from 'vitest';
import type { SystemBridge } from '@keystone/core';
import { dailyProgressConnector } from '../src';

describe('the Daily Progress Report shortcut', () => {
  it('opens the web app in the browser, on the desktop and in the preview alike', async () => {
    for (const platform of ['macos', 'windows', 'web'] as const) {
      const opened: string[] = [];
      const started: string[] = [];

      const system: SystemBridge = {
        platform,
        locateApp: async () => null,
        launchApp: async (app) => { started.push(app.path); },
        openUrl: async (u) => { opened.push(u); },
      };

      await dailyProgressConnector.open({ system });

      expect(opened).toEqual(['https://apg-daily-progress-report.vercel.app']);
      expect(started).toEqual([]);
    }
  });

  it('offers no update: the app is served, so whoever opens it has the latest (docs/adr/0035)', () => {
    expect(dailyProgressConnector.update).toBeUndefined();
  });

  it('shows the Daily Progress Report’s own logo', () => {
    expect(dailyProgressConnector.logo).toMatch(/logo\.png$/);
  });
});
