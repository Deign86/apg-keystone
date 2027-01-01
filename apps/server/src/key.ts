import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { refusal } from './refusal.js';

// The company's Claude API key. It is kept where firestore.rules open nothing to anyone (their last rule), so only these
// functions read it: Keystone is told that there is one, its last four characters, and who put it in.

const COMPANY = 'keystone/apg';
const KEY = `${COMPANY}/secrets/claude`;

/** Who may put in the key: the CEO and IT, who open every screen (core's `editsRoles`). */
const ADMINS = ['owner', 'it-intern'];

export interface Member {
  uid: string;
  name: string;
  admin: boolean;
}

/** Who is asking, from their member document. Refuses whoever is not signed in, or not a member. */
export async function memberOf(db: Firestore, uid: string | undefined): Promise<Member> {
  const kept = uid ? await db.doc(`${COMPANY}/members/${uid}`).get() : null;

  if (!uid || !kept?.exists) throw refusal('permission-denied', 'This account does not open Keystone. Sign out and in again, or ask the CEO.');

  return { uid, name: String(kept.get('name') ?? ''), admin: ADMINS.includes(String(kept.get('role'))) };
}

export const onlyAdmins = (who: Member) => {
  if (!who.admin) throw refusal('permission-denied', 'Only the CEO and IT can see or change the Claude API key.');
};

export interface KeyKept {
  /** Its last four characters, to tell one key from another. */
  ends: string;
  by: string;
  /** When it was put in (ms). */
  at: number;
}

export async function keyKept(db: Firestore): Promise<KeyKept | null> {
  const kept = await db.doc(KEY).get();

  return kept.exists ? { ends: String(kept.get('key')).slice(-4), by: String(kept.get('by')), at: kept.updateTime?.toMillis() ?? 0 } : null;
}

/** The key itself, for asking Claude: never in an answer, nor in a log. */
export async function keyToUse(db: Firestore): Promise<string> {
  const kept = await db.doc(KEY).get();

  if (!kept.exists) throw refusal('failed-precondition', 'Claude is not set up yet. The CEO or IT puts its key in Settings › Claude API Key.');

  return String(kept.get('key'));
}

/** A key as pasted, with or without spaces around it. */
export const Pasted = z.object({ key: z.string().trim() });

/** Refuses what is not a whole key that can write. */
export function wholeKey(key: string): string {
  if (key.startsWith('sk-ant-admin')) throw refusal('invalid-argument', 'That is an Admin key, which manages the account and cannot write. Make one under API Keys in the Claude Console.');

  if (!/^sk-ant-[\w-]{20,300}$/.test(key)) throw refusal('invalid-argument', 'That is not a whole Claude API key. It starts with sk-ant-, and the Claude Console shows it once, when it is made.');

  return key;
}

export const keepKey = (db: Firestore, key: string, who: Member) => db.doc(KEY).set({ key, by: who.name, uid: who.uid, at: FieldValue.serverTimestamp() });

export const forgetKey = (db: Firestore) => db.doc(KEY).delete();
