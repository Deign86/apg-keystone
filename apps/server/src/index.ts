import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { onCall, onRequest } from 'firebase-functions/https';
import { explainClaude, tryKey, write } from './claude.js';
import { forgetKey, keepKey, keyKept, keyToUse, memberOf, onlyAdmins, Pasted, wholeKey } from './key.js';
import { Letter, LETTER, letterAsked, letterFrom } from './letter.js';
import { Reason, reasonAsked, reasonFrom, WORDING } from './letter-reason.js';
import { Ask, asked, forSms, SYSTEM } from './owner-text.js';
import { refusal } from './refusal.js';
import { addressIn, googleSays, relay } from './relay.js';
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

/** Drafts an excuse letter from its reason, for any member: every one of them writes their own (docs/adr/0109). Nothing of it is logged. */
export const draftLetter = onCall(options, async ({ auth, data }) => {
  const db = getFirestore();

  await memberOf(db, auth?.uid);
  const ask = Letter.safeParse(data);

  if (!ask.success) throw refusal('invalid-argument', 'Say why in a few words first, in at most 1,000 characters.');
  const letter = letterFrom(await asClaude(write(await keyToUse(db), LETTER, letterAsked(ask.data))));

  if (!letter) throw refusal('aborted', 'Claude did not finish the letter. Say a little more, then try again.');

  return { letter };
});

/** Words only the reason (docs/adr/0105): what a desktop Keystone from before 0109 still asks for. */
export const draftLetterReason = onCall(options, async ({ auth, data }) => {
  const db = getFirestore();

  await memberOf(db, auth?.uid);
  const ask = Reason.safeParse(data);

  if (!ask.success) throw refusal('invalid-argument', 'Say why in a few words first, in at most 1,000 characters.');
  const reason = reasonFrom(await asClaude(write(await keyToUse(db), WORDING, reasonAsked(ask.data))));

  if (!reason) throw refusal('aborted', 'Claude did not finish the reason. Say a little more, then try again.');

  return { reason };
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

/** Where each connected system's use of Claude is counted, a document a system a month. Closed to everyone by firestore.rules, as the key is. */
const useOf = (system: string, month: string) => getFirestore().doc(`keystone/apg/claude-use/${system}-${month}`);

/** Claude for the connected systems' own servers (docs/adr/0104). Open to the internet, as every function here is: relay.ts says who is answered. */
export const claudeForSystems = onRequest({ ...options, timeoutSeconds: 120, memory: '512MiB', invoker: 'public' }, async (req, res) => {
  const told = await relay({
    method: req.method, path: req.path, authorization: req.get('authorization') ?? '', version: req.get('anthropic-version') ?? '', beta: req.get('anthropic-beta') ?? '', body: req.rawBody?.toString() ?? '',
  }, {
    address: addressIn(process.env.GCLOUD_PROJECT ?? ''),
    verify: googleSays,
    key: async () => (await keyKept(getFirestore()) ? keyToUse(getFirestore()) : null),
    spent: async (system, month) => Number((await useOf(system, month).get()).get('usd') ?? 0),
    spend: async (system, month, usd) => { await useOf(system, month).set({ usd: FieldValue.increment(usd), calls: FieldValue.increment(1) }, { merge: true }); },
    lost: (system, usd) => logger.error('What an answer cost was not counted', { system, usd }),
    now: () => Date.now(),
  });

  res.status(told.status).type('application/json').send(told.body);
});
