// Builds the web app as Vercel does (vercel.json › build:shipped), the interns' apps in it at the version Keystone ships,
// for the Firebase emulators `firebase emulators:exec` started, into .e2e/shipped-site. Then Keystone's own folder is as
// it was. Run by `npm run test:e2e:shipped`.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

const project = process.env.GCLOUD_PROJECT ?? '';

if (!project.startsWith('demo-')) throw new Error('This builds for the emulators of a demo project only: run it with npm run test:e2e:shipped.');

const env = {
  ...process.env,
  VITE_KEYSTONE_CHANNEL: 'stable',
  VITE_FIREBASE_API_KEY: 'demo',
  VITE_FIREBASE_PROJECT_ID: project,
  VITE_FIREBASE_APP_ID: 'demo',
  VITE_FIREBASE_AUTH_DOMAIN: '',
  VITE_FIREBASE_AUTH_EMULATOR: process.env.FIREBASE_AUTH_EMULATOR_HOST,
  VITE_FIREBASE_FIRESTORE_EMULATOR: process.env.FIRESTORE_EMULATOR_HOST,
  VITE_FIREBASE_STORAGE_EMULATOR: process.env.FIREBASE_STORAGE_EMULATOR_HOST,
};

const node = (cwd, ...args) => execFileSync(process.execPath, args, { cwd, env, stdio: 'inherit' });
const app = resolve('apps/keystone');
const vite = join(dirname(createRequire(join(app, 'package.json')).resolve('vite/package.json')), 'bin/vite.js');

// A folder given in INTERN_APPS is tried in place of the version Keystone ships, before that version is changed.
node('.', 'scripts/intern-apps.mjs', process.env.INTERN_APPS || '--shipped');

try {
  node(app, vite, 'build', '--outDir', resolve('.e2e/shipped-site'), '--emptyOutDir', '--logLevel', 'warn');
} finally {
  node('.', 'scripts/intern-apps.mjs', '--remove');
}
