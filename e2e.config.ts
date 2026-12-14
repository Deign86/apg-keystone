import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { devServer } from './e2e/support/dev-server';
import { sampleRecords } from './e2e/support/sample-records';
import { useUtf8Locale } from './e2e/support/locale';
import { DAILY_PROGRESS_APP_URL, ONBOARD_APP_URL } from './e2e/support/served-apps';

// End-to-end tests drive Keystone's screens in Chromium against the browser dev server
// (`npm run dev`, the same UI the Tauri shell shows, on the browser platform). No model is
// configured, so tests use exact locators and assertions only. To add agent.* steps, pick a
// provider as in .agents/skills/e2e/references/setup.md › Subscriptions and API keys.
//
// Every test starts from the tests' sample records, put in its browser before Keystone loads
// (e2e/support/sample-records.ts; Keystone itself starts with none), in a fresh browser context, so
// nothing it saves carries over, at 10:00 on Nov 2, 2026 in Manila (e2e/support/fixed-clock.js), so
// dates, overdue statements and the greeting read the same on every run.
//
// The run starts its own dev server on a free port, never one already running: that one may be a
// cloud build (apps/keystone/.env.local naming a Firebase project), which opens on the sign-in
// screen. The VITE_FIREBASE_* variables are blanked for the same reason, so .env.local is ignored.
// The cloud build has its own suite: e2e.cloud.config.ts. So does a release that is not a beta, where only the
// released screens open: e2e.stable.config.ts. So do phones and tablets: e2e.mobile.config.ts. The dev server here is a
// beta and opens every screen.
//
// E2E_CDP_ENDPOINT (for example http://127.0.0.1:9222) attaches to a Chromium that is
// already running instead of launching one: useful where the browser download is blocked.
const cdpEndpoint = process.env.E2E_CDP_ENDPOINT;
const connect = cdpEndpoint ? { cdpEndpoint: () => cdpEndpoint } : undefined;

// A download keeps its name, en dash and all, on a machine with no UTF-8 locale too (e2e/support/locale.ts).
useUtf8Locale();

export default {
  tests: ['e2e/**/*.e2e.ts', '!e2e/cloud/**', '!e2e/stable/**', '!e2e/mobile/**'],
  targets: [
    {
      engine: web({
        timezoneId: 'Asia/Manila',
        initScripts: [{ path: 'e2e/support/fixed-clock.js' }, sampleRecords],
        connect,
      }),
      app: {
        url: 'http://127.0.0.1:0',
        identity: 'keystone',
        command: devServer(
          {
            VITE_FIREBASE_API_KEY: '', VITE_FIREBASE_PROJECT_ID: '', VITE_FIREBASE_APP_ID: '', VITE_FIREBASE_AUTH_DOMAIN: '',
            // The served apps' addresses (docs/adr/0069): made-up ones, so the shortcuts' tests never depend on .env.local.
            VITE_ONBOARD_APP_URL: ONBOARD_APP_URL, VITE_DAILY_PROGRESS_APP_URL: DAILY_PROGRESS_APP_URL,
          },
          '.e2e/logs/app.log',
        ),
      },
    },
  ],
} satisfies E2EConfig;
