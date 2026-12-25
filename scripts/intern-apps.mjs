// Builds the interns' apps (Deign86/apg-onboarding-system) as pages of Keystone's, into apps/keystone/public/interns,
// where Keystone's own build and dev server serve them at /interns (docs/adr/0088). They are built for the same Firebase
// project as Keystone, from the same VITE_FIREBASE_* variables: the environment's, else apps/keystone/.env.local.
//
//   node scripts/intern-apps.mjs <folder of a checkout of apg-onboarding-system, with its packages installed>
//   node scripts/intern-apps.mjs --remove     Keystone without them, as before

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [from] = process.argv.slice(2);
const to = resolve('apps/keystone/public/interns');

if (!from) {
  console.error('Say where the interns\' apps are: node scripts/intern-apps.mjs <folder>, or --remove.');
  process.exit(1);
}

rmSync(to, { recursive: true, force: true });

if (from === '--remove') {
  console.log('Keystone is built without the interns\' apps from now on.');
  process.exit(0);
}

const client = resolve(from, 'client');
const vite = [join(client, 'node_modules/vite/bin/vite.js'), resolve(from, 'node_modules/vite/bin/vite.js')].find(existsSync);

if (!existsSync(join(client, 'vite.desktop.config.ts')) || !vite) {
  console.error(`${from} is not a checkout of apg-onboarding-system with its packages installed (npm ci there first).`);
  process.exit(1);
}

const kept = 'apps/keystone/.env.local';

const local = Object.fromEntries((existsSync(kept) ? readFileSync(kept, 'utf8') : '').split(/\r?\n/).flatMap((l) => {
  const [, name, value] = /^\s*(VITE_FIREBASE_\w+)\s*=\s*"?([^"]*)"?\s*$/.exec(l) ?? [];

  return name ? [[name, value]] : [];
}));

const env = { ...local, ...process.env, VITE_INSIDE_KEYSTONE: '1' };

if (!env.VITE_FIREBASE_PROJECT_ID) {
  console.error('No Firebase project is named (VITE_FIREBASE_*), so the interns\' apps would open nothing.');
  process.exit(1);
}

execFileSync(process.execPath, [vite, 'build', '--config', 'vite.desktop.config.ts'], { cwd: client, env, stdio: ['ignore', 'ignore', 'inherit'] });

cpSync(join(client, 'dist-keystone'), to, { recursive: true });

console.log(`The interns' apps are in Keystone, for the Firebase project ${env.VITE_FIREBASE_PROJECT_ID}.`);
