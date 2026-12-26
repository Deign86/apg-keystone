// Builds the interns' apps (Deign86/apg-onboarding-system) as pages of Keystone's, into apps/keystone/public/interns,
// where Keystone's own build and dev server serve them at /interns (docs/adr/0088). They are built for the same Firebase
// project as Keystone, from the same VITE_FIREBASE_* variables: the environment's, else apps/keystone/.env.local.
//
//   npm run intern-apps -- --shipped   the version apps/keystone/intern-apps.json names, fetched from GitHub: what the
//                                      installers and the website ship. A build with no Firebase project has no
//                                      sign-in, so it goes without them.
//   npm run intern-apps -- <folder>    a checkout of apg-onboarding-system on this computer, with its packages installed
//   npm run intern-apps -- --remove    Keystone without them, as before

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [from] = process.argv.slice(2);
const to = resolve('apps/keystone/public/interns');

if (!from) {
  console.error('Say which interns\' apps: npm run intern-apps -- --shipped, <folder> or --remove.');
  process.exit(1);
}

rmSync(to, { recursive: true, force: true });

if (from === '--remove') {
  console.log('Keystone is built without the interns\' apps from now on.');
  process.exit(0);
}

const kept = 'apps/keystone/.env.local';

const local = Object.fromEntries((existsSync(kept) ? readFileSync(kept, 'utf8') : '').split(/\r?\n/).flatMap((l) => {
  const [, name, value] = /^\s*(VITE_FIREBASE_\w+)\s*=\s*"?([^"]*)"?\s*$/.exec(l) ?? [];

  return name ? [[name, value]] : [];
}));

const env = { ...local, ...process.env, VITE_INSIDE_KEYSTONE: '1' };

if (!env.VITE_FIREBASE_PROJECT_ID) {
  console.log('No Firebase project is named (VITE_FIREBASE_*), so this Keystone has no sign-in and goes without the interns\' apps.');
  process.exit(from === '--shipped' ? 0 : 1);
}

/**
 * A folder by its one full name. Windows may also call it by a short one (C:\Users\RUNNER~1), and their build, which
 * tells its own files by their paths, would then not know them.
 */
const fullName = (folder) => realpathSync.native(folder);

/** The version Keystone ships, in a folder of its own, with its packages installed as its own lock file names them. */
function fetchShipped(folder) {
  const { repository, commit } = JSON.parse(readFileSync('apps/keystone/intern-apps.json', 'utf8'));

  // A whole commit id names one version for good; a branch or a tag could change under a release.
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error(`apps/keystone/intern-apps.json must name a whole commit id, not "${commit}".`);

  if (!process.env.npm_execpath) throw new Error('Run it with npm: npm run intern-apps -- --shipped.');
  const run = (program, ...args) => execFileSync(program, args, { cwd: folder, stdio: ['ignore', 'ignore', 'inherit'] });

  run('git', 'init', '--quiet');
  run('git', 'fetch', '--quiet', '--depth', '1', repository, commit);
  run('git', '-c', 'advice.detachedHead=false', 'checkout', '--quiet', 'FETCH_HEAD');
  run(process.execPath, process.env.npm_execpath, 'ci', '--include=dev', '--ignore-scripts', '--no-audit', '--no-fund');
}

/** Builds the pages of the checkout in `folder` and puts them beside Keystone's own. */
function build(folder) {
  const client = resolve(folder, 'client');
  const vite = [join(client, 'node_modules/vite/bin/vite.js'), resolve(folder, 'node_modules/vite/bin/vite.js')].find(existsSync);

  if (!existsSync(join(client, 'vite.desktop.config.ts')) || !vite) throw new Error(`${folder} is not a checkout of apg-onboarding-system with its packages installed (npm ci there first).`);
  execFileSync(process.execPath, [vite, 'build', '--config', 'vite.desktop.config.ts'], { cwd: client, env, stdio: ['ignore', 'ignore', 'inherit'] });
  cpSync(join(client, 'dist-keystone'), to, { recursive: true });

  if (!existsSync(join(to, 'index.html'))) throw new Error('The interns\' apps were built without their page.');
}

if (from === '--shipped') {
  // On GitHub, its own temporary folder: on Windows that is a faster disk.
  const folder = fullName(mkdtempSync(join(process.env.RUNNER_TEMP ?? tmpdir(), 'intern-apps-')));

  try {
    fetchShipped(folder);
    build(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
} else build(fullName(from));

console.log(`The interns' apps are in Keystone, for the Firebase project ${env.VITE_FIREBASE_PROJECT_ID}.`);
