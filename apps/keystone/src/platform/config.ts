import type { FirebaseOptions } from 'firebase/app';

/**
 * The Firebase project this build keeps its records in, from the VITE_FIREBASE_* variables set when it was built
 * (`.env.local`, or the repository's Actions variables for release builds). Null without one: the build then keeps
 * its records on this computer only, as before (docs/adr/0009). These values name the project; they are not secrets.
 * Who may read the records is decided by signing in and by firestore.rules.
 */
export function firebaseConfig(env: Record<string, string | boolean | undefined>): FirebaseOptions | null {
  const text = (key: string) => String(env[key] ?? '').trim() || null;
  const apiKey = text('VITE_FIREBASE_API_KEY');
  const projectId = text('VITE_FIREBASE_PROJECT_ID');
  const appId = text('VITE_FIREBASE_APP_ID');

  if (!apiKey || !projectId || !appId) return null;

  // The Storage bucket kept files go to (docs/adr/0064): the project's default unless the build names another.
  const storageBucket = text('VITE_FIREBASE_STORAGE_BUCKET') ?? `${projectId}.firebasestorage.app`;

  return { apiKey, projectId, appId, authDomain: text('VITE_FIREBASE_AUTH_DOMAIN') ?? `${projectId}.firebaseapp.com`, storageBucket };
}

/**
 * Whether this is a beta build, which opens every screen; any other opens only the released ones (docs/adr/0017,
 * modules.ts › RELEASED). VITE_KEYSTONE_CHANNEL decides, `beta` or `stable`, as CI sets it for each build. Without it
 * the dev server is a beta and a built app is not, so no build opens an unreleased screen by accident.
 */
export function isBeta(env: Record<string, string | boolean | undefined>): boolean {
  const channel = String(env.VITE_KEYSTONE_CHANNEL ?? '').trim();

  return channel ? channel === 'beta' : env.DEV === true;
}

/** Whether the interns' apps are built in beside Keystone's own page, at /interns (docs/adr/0088): vite.config.ts says so. */
export const hasInternApps = (env: Record<string, string | boolean | undefined>): boolean => env.VITE_INTERN_APPS === '1';

export interface FirebaseEmulators {
  /** `host:port` of the Auth emulator. */
  auth: string;
  /** `host:port` of the Firestore emulator. */
  firestore: string;
  /** `host:port` of the Storage emulator, when the tests start one. */
  storage?: string;
  /** `host:port` of the Functions emulator, when the tests start one. */
  functions?: string;
}

/**
 * The Firebase emulators a build talks to instead of Google's servers, from VITE_FIREBASE_AUTH_EMULATOR and
 * VITE_FIREBASE_FIRESTORE_EMULATOR (`host:port` each): the end-to-end tests' cloud (e2e.cloud.config.ts). Only a
 * `demo-` project, which Firebase never serves, uses them, so a build for a real project never talks to an emulator
 * and a demo build never reaches a real one.
 */
export function firebaseEmulators(env: Record<string, string | boolean | undefined>): FirebaseEmulators | null {
  const text = (key: string) => String(env[key] ?? '').trim() || null;
  const auth = text('VITE_FIREBASE_AUTH_EMULATOR');
  const firestore = text('VITE_FIREBASE_FIRESTORE_EMULATOR');

  if (!text('VITE_FIREBASE_PROJECT_ID')?.startsWith('demo-') || !auth || !firestore) return null;
  const storage = text('VITE_FIREBASE_STORAGE_EMULATOR');

  const functions = text('VITE_FIREBASE_FUNCTIONS_EMULATOR');

  return { auth, firestore, ...(storage && { storage }), ...(functions && { functions }) };
}
