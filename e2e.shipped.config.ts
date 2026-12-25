import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { builtSite } from './e2e/support/dev-server';

// The website as it ships: built, not the dev server, with the interns' apps in it at the version
// apps/keystone/intern-apps.json names (docs/adr/0088), signed in against the Firebase emulators. It is where the two
// repositories meet, so a version of theirs that does not open in Keystone fails here and never ships. Run it with
// `npm run test:e2e:shipped`, which starts the emulators and makes the build (e2e/support/shipped-build.mjs).
const site = resolve('.e2e/shipped-site');

if (!(process.env.GCLOUD_PROJECT ?? '').startsWith('demo-') || !existsSync(site)) throw new Error('Run it with npm run test:e2e:shipped, which starts the emulators and builds the site.');

const cdpEndpoint = process.env.E2E_CDP_ENDPOINT;
const connect = cdpEndpoint ? { cdpEndpoint: () => cdpEndpoint } : undefined;

export default {
  tests: 'e2e/shipped/**/*.e2e.ts',
  output: '.e2e/shipped',
  workers: 1,
  targets: [
    {
      name: 'shipped',
      engine: web({ timezoneId: 'Asia/Manila', initScripts: [{ path: 'e2e/support/fixed-clock.js' }], connect }),
      app: { url: 'http://127.0.0.1:0', identity: 'keystone-shipped', command: builtSite(site, '.e2e/logs/shipped.log') },
    },
  ],
} satisfies E2EConfig;
