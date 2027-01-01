import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall } from 'firebase-functions/https';
import { explainClaude, tryKey, write } from './claude.js';
import { forgetKey, keepKey, keyKept, keyToUse, memberOf, onlyAdmins, Pasted, wholeKey } from './key.js';
import { Ask, asked, forSms, SYSTEM } from './owner-text.js';
import { refusal } from './refusal.js';
import { HOW, Photos, readFrom, READING, shown } from './tarp-photo.js';

// Keystone's functions (docs/adr/0101), each called by a member signed in. List-It's are in the same project under
// names of its own: a new one here must not take one of theirs.

initializeApp();

/** Beside the records. Few at once: nobody needs more, and a runaway page cannot spend much. */
const options = { region: 'asia-southeast1', maxInstances: 3, timeoutSeconds: 60 };

const asClaude = async <T>(asking: Promise<T>): Promise<T> => {
  try {
    return await asking;
  } catch (cause) {
    throw explainClaude(cause instanceof Error ? cause : new Error(String(cause)));
  }
};

/** Writes the text to a lead's owner, for any member: every one of them reads the leads. */
export const draftOwnerText = onCall(options, async ({ auth, data }) => {
  const db = getFirestore();

  await memberOf(db, auth?.uid);
  const ask = Ask.safeParse(data);

  if (!ask.success) throw refusal('invalid-argument', 'This lead has more written on it than Claude can be given. Shorten its notes, then try again.');
  const message = await asClaude(write(await keyToUse(db), SYSTEM, asked(ask.data)));

  if (!message) throw refusal('aborted', 'Claude did not finish a text for this lead. Try again.');

  return { text: forSms(message) };
});

/** Reads the sign in a lead's photos, for any member: every one of them adds leads (docs/adr/0102). */
export const readTarpPhoto = onCall(options, async ({ auth, data }) => {
  const db = getFirestore();

  await memberOf(db, auth?.uid);
  const sent = Photos.safeParse(data);

  if (!sent.success) throw refusal('invalid-argument', 'Claude cannot be given these photos. It reads up to four at a time.');
  const read = readFrom(await asClaude(write(await keyToUse(db), READING, shown(sent.data), HOW)));

  if (!read) throw refusal('aborted', 'Claude did not finish reading.');

  return { read };
});

/** Whether there is a key, for the CEO and IT. */
export const claudeKeyStatus = onCall(options, async ({ auth }) => {
  const db = getFirestore();

  onlyAdmins(await memberOf(db, auth?.uid));

  return { kept: await keyKept(db) };
});

/** Keeps a key that works, in place of the one before. */
export const saveClaudeKey = onCall(options, async ({ auth, data }) => {
  const db = getFirestore();
  const who = await memberOf(db, auth?.uid);

  onlyAdmins(who);
  const key = wholeKey(Pasted.safeParse(data).data?.key ?? '');

  await asClaude(tryKey(key));
  await keepKey(db, key, who);

  return { kept: await keyKept(db) };
});

/** Forgets the key: nothing is drafted until there is another. */
export const removeClaudeKey = onCall(options, async ({ auth }) => {
  const db = getFirestore();

  onlyAdmins(await memberOf(db, auth?.uid));
  await forgetKey(db);

  return { kept: null };
});
