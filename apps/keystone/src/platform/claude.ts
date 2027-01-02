import type { ClaudeKey, ClaudeKeyKept, LetterReasonAsk, LetterReasons, OwnerTextAsk, OwnerTexts, SignRead, SignReader } from '@keystone/core';
import { FirebaseError, type FirebaseApp } from 'firebase/app';
import { getFunctions, httpsCallable } from 'firebase/functions';

// Claude, through Keystone's own functions (apps/server, docs/adr/0101), as the member signed in. They hold the key:
// the app sends one in and is never given one back.

/** Where they run, as List-It's do. */
export const REGION = 'asia-southeast1';

/** Longer than the functions themselves may take (ms), so their own answer comes first. */
const WAIT = 65_000;

/** Nothing of ours answered. A browser does not say why: no internet, or the functions are not deployed. */
const UNREACHED = 'Keystone\'s server did not answer, so nothing was done. Try again in a few minutes. If it keeps happening, tell IT.';

/** What a refusal of the functions' own holds: the sentence to show (apps/server/src/refusal.ts). */
interface Refused { sentence?: string }

/** A failure as the sentence to show: the functions' own, else that they could not be reached. */
export function explainClaude(cause: unknown): string {
  if (!(cause instanceof FirebaseError)) return UNREACHED;
  // SAFETY: Firebase hands on what the function put in `details`; ours put a `sentence` there, and any other has none.
  const { details } = cause as FirebaseError & { details?: Refused | null };

  return details?.sentence || UNREACHED;
}

/** One of Keystone's functions, whose every failure is a sentence. */
function functionOf<Asked, Answer>(app: FirebaseApp, name: string) {
  const call = httpsCallable<Asked, Answer>(getFunctions(app, REGION), name, { timeout: WAIT });

  return async (asked: Asked): Promise<Answer> => {
    try {
      return (await call(asked)).data;
    } catch (cause) {
      throw new Error(explainClaude(cause), { cause });
    }
  };
}

export function ownerTexts(app: FirebaseApp): OwnerTexts {
  const write = functionOf<OwnerTextAsk, { text?: string }>(app, 'draftOwnerText');

  return {
    async draft(ask) {
      const { text } = await write(ask);

      if (!text) throw new Error(UNREACHED);

      return text;
    },
  };
}

export function letterReasons(app: FirebaseApp): LetterReasons {
  const write = functionOf<LetterReasonAsk, { reason?: string }>(app, 'draftLetterReason');

  return {
    async word(ask) {
      const { reason } = await write(ask);

      if (!reason) throw new Error(UNREACHED);

      return reason;
    },
  };
}

/** Bytes as base64, which is how a function is sent them. A piece at a time: a photo is more than one call takes. */
function base64(bytes: Uint8Array): string {
  let text = '';

  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));

  return btoa(text);
}

export function signReader(app: FirebaseApp): SignReader {
  const ask = functionOf<{ photos: string[] }, { read?: SignRead }>(app, 'readTarpPhoto');

  return {
    async read(photos) {
      const { read } = await ask({ photos: photos.map(base64) });

      if (!read) throw new Error(UNREACHED);

      return read;
    },
  };
}

export function claudeKey(app: FirebaseApp): ClaudeKey {
  const status = functionOf<null, { kept: ClaudeKeyKept | null }>(app, 'claudeKeyStatus');
  const save = functionOf<{ key: string }, { kept: ClaudeKeyKept }>(app, 'saveClaudeKey');
  const remove = functionOf<null, { kept: null }>(app, 'removeClaudeKey');

  return {
    kept: async () => (await status(null)).kept,
    save: async (key) => (await save({ key })).kept,
    remove: async () => { await remove(null); },
  };
}
