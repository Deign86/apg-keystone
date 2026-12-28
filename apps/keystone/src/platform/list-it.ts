import type { ListingOwners } from '@keystone/core';
import { FirebaseError, type FirebaseApp } from 'firebase/app';
import { getFunctions, httpsCallable } from 'firebase/functions';

// List-It's server runs in Keystone's Firebase project and shares its sign-in (docs/adr/0073), so Keystone asks its
// findOwner as the member signed in, the function List-It's own search asks (docs/adr/0096). List-It decides who may, and
// answers with folder ids only, never an owner's name or number.

/** Where List-It's functions run. */
const REGION = 'asia-southeast1';

/** A caller waits this long at most (ms). */
const WAIT = 20_000;

/** A failure as the sentence to show. */
export function explainListIt(cause: unknown): string {
  const code = cause instanceof FirebaseError ? cause.code : '';

  if (code === 'functions/permission-denied' || code === 'functions/unauthenticated') {
    return 'List-It does not open for this account yet, so its listings could not be checked. Sign out and in again, or ask the CEO.';
  }

  return 'List-It could not be reached, so its listings were not checked. Check the internet connection, then try again.';
}

export function listingOwners(app: FirebaseApp): ListingOwners {
  const find = httpsCallable<{ words: string }, { folderIds?: string[] }>(getFunctions(app, REGION), 'findOwner', { timeout: WAIT });

  return {
    async find(number) {
      try {
        const { data } = await find({ words: number });

        // An answer without the list is not "no listing has it".
        if (!Array.isArray(data.folderIds)) throw new Error('List-It answered with no list of folders.');

        return data.folderIds;
      } catch (cause) {
        throw new Error(explainListIt(cause), { cause });
      }
    },
  };
}
