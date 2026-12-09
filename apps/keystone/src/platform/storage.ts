import type { StoredFiles } from '@keystone/kit';
import { FirebaseError, type FirebaseApp } from 'firebase/app';
import { connectStorageEmulator, deleteObject, getBytes, getStorage, ref, uploadBytes } from 'firebase/storage';

// Files kept for records in Firebase Storage (docs/adr/0064): an intern's scanned papers, documents and review
// screenshots, under keystone/apg/files/, which only members read and write (storage.rules). Bytes are read through the
// SDK, so the rules decide each read; no download link, which anyone holding it could open, is ever made.

const ROOT = 'keystone/apg/files';

/** A Storage failure as the sentence to show. */
export function explainStorageError(cause: unknown): string {
  const code = cause instanceof FirebaseError ? cause.code : '';

  switch (code) {
    case 'storage/unauthorized':
    case 'storage/unauthenticated':
      return 'The cloud refused that file. Only members open kept files, as a PDF, Word file or picture of at most 15 MB.';
    case 'storage/object-not-found':
      return 'That file is no longer kept in the cloud.';
    case 'storage/bucket-not-found':
    case 'storage/project-not-found':
    case 'storage/no-default-bucket':
      return 'File storage is not set up for APG’s records yet. Ask IT to turn on Firebase Storage (docs/FIREBASE.md).';
    case 'storage/retry-limit-exceeded':
    case 'storage/canceled':
      return 'Keystone could not reach the cloud’s file storage. Check the internet connection, then try again.';
    default:
      return cause instanceof Error && /CORS|Failed to fetch|NetworkError/i.test(cause.message)
        ? 'The cloud’s file storage does not let Keystone read files from this address yet. Ask IT to set its CORS (docs/FIREBASE.md).'
        : 'Keystone could not keep or open that file in the cloud. Try again in a moment.';
  }
}

/** A failure that says what happened, as a sentence the screen shows. */
const said = (cause: unknown) => new Error(explainStorageError(cause), { cause });

/** The project's Storage bucket as StoredFiles, or null when the build names none. `emulator` is `host:port` for a demo project. */
export function cloudFiles(app: FirebaseApp, emulator: string | null): StoredFiles | null {
  if (!app.options.storageBucket) return null;
  const storage = getStorage(app);

  if (emulator) {
    const [host, port] = emulator.split(':');

    connectStorageEmulator(storage, host, Number(port));
  }

  const at = (path: string) => {
    if (!/^[a-z][a-z0-9-]*\/[A-Za-z0-9._/-]+$/.test(path) || path.includes('..')) throw new Error(`Keystone does not keep a file at ${path}.`);

    return ref(storage, `${ROOT}/${path}`);
  };

  return {
    where: 'cloud',
    put: async (path, bytes, type) => {
      try {
        await uploadBytes(at(path), bytes, { contentType: type });
      } catch (cause) {
        throw said(cause);
      }
    },
    read: async (path) => {
      try {
        return new Uint8Array(await getBytes(at(path)));
      } catch (cause) {
        throw said(cause);
      }
    },
    remove: async (path) => {
      try {
        await deleteObject(at(path));
      } catch (cause) {
        if (cause instanceof FirebaseError && cause.code === 'storage/object-not-found') return;
        throw said(cause);
      }
    },
  };
}
