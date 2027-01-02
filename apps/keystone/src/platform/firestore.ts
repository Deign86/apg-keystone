import {
  ceoRoleStays, COLLECTIONS, editsRoles, isOwner, jsonText, LIVE_REREAD_MS, memberRoleOf, NOT_YOUR_OWN_ACCOUNT, ONLY_ADMINS_EDIT_ROLES, ONLY_ADMINS_SET_DEPARTMENTS, ONLY_ADMINS_SET_WORKS, ONLY_OWNER_CHANGES_ROLES, ONLY_OWNER_MAKES, MEMBER_FIELD, memberDepartmentsOf, ONLY_OWNER_LINKS, ONLY_OWNER_LINKS_CARDS, ONLY_OWNER_REMOVES, onlyOwnerGrants,
  onboardSharedFrom, payoutAccountOf, progressSharedFrom, roleGives, roleInUse, roleKept, rolesInForce, savedRoleOf, sentenceOf, sharedOf, withheldFrom, worksAsOf,
  type Accounts, type DocumentChanges, type DocumentLayout, type DocumentRef, type InternsShared, type JsonObject, type JsonValue, type Member, type MemberAccount, type MemberGrant,
  type ClaudeKey, type LetterReasons, type ListingOwners, type MemberRole, type OwnerTexts, type Roles, type SignReader, type StateDocument,
} from '@keystone/core';
import { deleteApp, FirebaseError, initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  browserLocalPersistence, connectAuthEmulator, createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, indexedDBLocalPersistence,
  initializeAuth, inMemoryPersistence, reauthenticateWithCredential, sendPasswordResetEmail, signInWithEmailAndPassword, signOut,
  updatePassword, type Auth,
} from 'firebase/auth';
import {
  collection, connectFirestoreEmulator, deleteDoc, deleteField, doc, getDoc, getDocs, initializeFirestore, onSnapshot, persistentLocalCache, persistentMultipleTabManager,
  query, serverTimestamp, setDoc, updateDoc, where, writeBatch, type WriteBatch,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';
import type { StoredFiles } from '@keystone/kit';
import type { RemoteDocs } from './cloud';
import { claudeKey, letterReasons, ownerTexts, signReader, REGION as FUNCTIONS_REGION } from './claude';
import { listingOwners } from './list-it';
import { cloudFiles } from './storage';
import type { FirebaseEmulators } from './config';
import { checkDepartments, checkWorksAs, grantsHeld, grantToWrite, roleToSave, roleToStart, roleToWrite } from './grants';

// The company's records in Firestore, behind the RemoteDocs interface (docs/adr/0009). Loaded only when the build
// has a Firebase project (VITE_FIREBASE_*), so the SDK never reaches a build without one.
//
//   keystone/apg                  { status: 'ready', by, at }: the records have been started, by an owner (docs/adr/0018)
//   keystone/apg/members/{uid}    { role, name, email, bank?, signatory?, internId?, madeRole?, worksAs?, departments?, …a yes-or-no field per grant }: who may open them
//                                 (firestore.rules), as `owner`, `staff` or a role this Keystone names (docs/adr/0072),
//                                 and what the CEO gave them: what a connected system lets them do (docs/adr/0030), and
//                                 a screen of their own (docs/adr/0059)
//   keystone/apg/roles/{id}       { name, kind, opens, systems?, gives, lists, by, at }: what a role opens, as ticked on the
//                                 Roles screen (docs/adr/0095); a member given one of the company's own names it as `madeRole`
//   keystone/apg/{dir|cv|bs|ids|log|ext}/{id}   { pos, body }: one record each (StateDocument)
//   keystone/apg/company/details  { pos, body }: the company's details, which only an owner writes (docs/adr/0018)
//   keystone/apg/idreg/{no}       an issued ID card, which the ID Maker writes; read here for interns' numbers and names (docs/adr/0025)
//   keystone/apg/internended/{no} { id, endedOn }: an intern who finished, which APG Onboard writes (docs/adr/0083)
//   keystone/apg/{a module's own}/{id}          { pos, body, ...its checked fields }: one record each (docs/adr/0011)

const COMPANY = 'apg';

/** What each role opens, as the CEO and IT ticked it (docs/adr/0095). */
const ROLES = 'roles';

/** Firestore takes at most 500 writes in one batch. */
const BATCH = 500;

/** How long a listener that stopped waits before listening again: 5 seconds, then three times longer each time, up to the re-read's 2 minutes. */
const relistenAfter = (tries: number) => Math.min(LIVE_REREAD_MS, 5000 * 3 ** (tries - 1));

const NOT_A_MEMBER = 'This account may not open APG\'s records. Ask the CEO to add it in the Firebase console (keystone/apg/members).';
const WRONG_CURRENT = 'That is not your current password.';
const ENTER_EMAIL = 'Enter the email you sign in with, like ana.cruz@alphapremiergroup.com.';

export interface CloudSession {
  remote: RemoteDocs;
  /** The files kept for records in the project's Storage bucket (docs/adr/0064), or null when the build names none. */
  files: StoredFiles | null;
  /** True when someone is already signed in on this computer. */
  signedIn(): Promise<boolean>;
  /** Signs in, or throws the sentence to show. */
  signIn(email: string, password: string): Promise<void>;
  /**
   * Asks Firebase to email a link for choosing a new password (docs/adr/0016). Answers the same whether or not the email
   * has an account, so nobody can use it to learn who does. Throws the sentence to show for an email it cannot send to.
   */
  sendPasswordReset(email: string): Promise<void>;
  signOut(): Promise<void>;
  /** Who is signed in, from their member document. Throws when the account is not a member. */
  member(): Promise<Member>;
  /**
   * Who may open the records, the CEO making and removing accounts, and changing your password (docs/adr/0014–0016),
   * for the member `member()` answered: what they may do is decided from who they are, not from the order of calls.
   */
  accounts(who: Member): Accounts;
  /** The roles in force, as `member()` or a later read last heard them (docs/adr/0095). */
  roles(): MemberRole[];
  /** What each role opens, and the CEO and IT changing it, for the member `member()` answered (docs/adr/0095). */
  rolesDesk(who: Member): Roles;
  /** Asking List-It, whose server is in the same project, whose listings a number is on (docs/adr/0096). */
  listingOwners: ListingOwners;
  /** Claude writing texts to owners and reading signs, and its key, through Keystone's own functions (docs/adr/0101, 0102). */
  ownerTexts: OwnerTexts;
  letterReasons: LetterReasons;
  signReader: SignReader;
  claudeKey: ClaudeKey;
  /** Hears what the interns' apps share (docs/adr/0088); Onboard's list only for whoever opens Onboard. Returns the way to stop. */
  watchInterns(opensOnboard: boolean, onChange: (shared: InternsShared) => void): () => void;
  /** A cloud failure as a sentence for the person. */
  explain(cause: unknown): string;
}

function explainCloudError(cause: unknown): string {
  const code = cause instanceof FirebaseError ? cause.code : '';

  // Firebase spells this one as a sentence ("auth/api-key-not-valid.-please-pass-a-valid-api-key.").
  if (code.startsWith('auth/api-key') || code === 'auth/invalid-api-key') {
    return 'This build of Keystone names a Firebase project it cannot use (VITE_FIREBASE_API_KEY). Ask IT for a corrected build.';
  }

  switch (code) {
    case 'permission-denied':
      return NOT_A_MEMBER;
    case 'unavailable':
      return 'Keystone could not reach the cloud, and this computer has no copy of the records yet. Check the internet connection, then try again.';
    case 'auth/invalid-credential':
    case 'auth/invalid-email':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'That email and password do not match an account.';
    case 'auth/user-disabled':
      return 'This account has been turned off. Ask the CEO.';
    case 'auth/too-many-requests':
      return 'Too many tries. Wait a few minutes, then try again.';
    case 'auth/network-request-failed':
      return 'Keystone could not reach the sign-in service. Check the internet connection, then try again.';
    case 'auth/email-already-in-use':
      return 'That email already has a sign-in. If it cannot open the records yet, add it under keystone/apg/members in the Firebase console (docs/FIREBASE.md).';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'The sign-in service refused that password as too weak. Choose a longer one.';
    case 'auth/admin-restricted-operation':
      return 'The Firebase project does not let Keystone make accounts. Ask IT to allow email sign-up (docs/FIREBASE.md).';
    default:
      return sentenceOf(cause);
  }
}

/**
 * The emulators, when given (config.ts › firebaseEmulators), stand in for Google's servers: the end-to-end tests'.
 * `layout` names the lists modules keep as documents of their own, so they are read and written too. `grants` are what
 * the CEO may give a member (Registry.grants: Connector.memberGrant, ModuleDef.grant): the only fields beside a member's
 * own that are read from and written to a member document. `roles` are the roles the CEO may give besides staff
 * (Registry.roles, docs/adr/0072), as Keystone came; those ticked on the Roles screen since (docs/adr/0095) are read from the
 * cloud with the member, and go before them. Those in force are the only ones read from a member document as themselves,
 * and written to one.
 */
export function openFirebase(
  options: FirebaseOptions, emulators: FirebaseEmulators | null = null, layout: DocumentLayout = {}, grants: readonly MemberGrant[] = [],
  shippedRoles: readonly MemberRole[] = [],
): CloudSession {
  const app = initializeApp(options);
  // Signed in until signing out, on this computer only. No popup or redirect sign-in, so no Google frames.
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
  // A copy of the records on this computer: Keystone opens and saves offline, and catches up when back online.
  const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });

  if (emulators) {
    const [host, port] = emulators.firestore.split(':');

    connectAuthEmulator(auth, `http://${emulators.auth}`, { disableWarnings: true });
    connectFirestoreEmulator(db, host, Number(port));

    if (emulators.functions) {
      const [at, on] = emulators.functions.split(':');

      connectFunctionsEmulator(getFunctions(app, FUNCTIONS_REGION), at, Number(on));
    }
  }

  const company = doc(db, 'keystone', COMPANY);
  const members = collection(company, 'members');
  const me = () => auth.currentUser?.uid ?? null;
  // Whether the member signed in is an owner, once member() has read it. Until then, reads are a member's.
  let owner = false;
  // What the CEO gave them, read with it: a list may be read whole by whoever holds a grant (RecordDocuments.readAllWith).
  let given: readonly string[] = [];
  // The lists their role leaves on the server (docs/adr/0092): never asked for, so firestore.rules may refuse them.
  let withheld: readonly string[] = [];

  const savedRoles = collection(company, ROLES);
  // The roles in force, once member() or a later read has heard which were ticked (docs/adr/0095). Until then, as shipped.
  let roles: MemberRole[] = [...shippedRoles];

  /** Reads the roles ticked on the Roles screen, so a role changed on another computer is what is shown and given here. */
  async function readRoles(): Promise<MemberRole[]> {
    try {
      const found = await getDocs(savedRoles);

      roles = rolesInForce(shippedRoles, found.docs.flatMap((d) => savedRoleOf(d.id, d.data()) ?? []));
    } catch (e) {
      // Every member reads them, so a refusal means a project whose rules are from before there were any: none is ticked.
      if (!(e instanceof FirebaseError) || e.code !== 'permission-denied') throw e;
      console.warn('The published firestore.rules have no roles yet (docs/adr/0095), so each opens what Keystone came with.');
    }

    return roles;
  }

  /** Every collection the records are read from, for the member signed in. */
  const collections = () => [...COLLECTIONS, ...Object.values(layout).map((l) => l.collection)].filter((c) => !withheld.includes(c));

  /** Hands every write to Firestore now, in batches, and resolves when the cloud has them all. */
  function commit(ops: ((b: WriteBatch) => void)[]): Promise<void> {
    const batches: Promise<void>[] = [];

    for (let i = 0; i < ops.length; i += BATCH) {
      const batch = writeBatch(db);

      for (const op of ops.slice(i, i + BATCH)) op(batch);
      batches.push(batch.commit());
    }

    return Promise.all(batches).then(() => {});
  }

  const put = (d: StateDocument) => (b: WriteBatch) => {
    b.set(doc(company, d.collection, d.id), { ...d.fields, pos: d.pos, body: d.body });
    // What others are told of it goes in the same batch, so neither is ever there without the other (docs/adr/0088).
    const told = sharedOf(d, layout);

    if (told?.tells) b.set(doc(company, told.collection, told.id), told.tells);
    // Only an owner puts back what a record no longer tells: restoring a backup from before it was approved.
    else if (told && owner) b.delete(doc(company, told.collection, told.id));
  };

  const takeOut = (r: DocumentRef) => (b: WriteBatch) => {
    b.delete(doc(company, r.collection, r.id));
    const shares = Object.values(layout).find((l) => l.collection === r.collection)?.shares;

    if (shares && owner) b.delete(doc(company, shares.collection, r.id));
  };

  /**
   * The documents of one collection. A module's own list that only some may read (RecordDocuments.readBy) is asked for
   * as firestore.rules allows: all of it by an owner, or a member given it (`readAllWith`), only their own by anyone
   * else. `readBy` holds one uid, or a list of them (`readByMany`), and Firestore asks for each in its own way.
   */
  function listOf(c: string) {
    const own = Object.values(layout).find((l) => l.collection === c);
    const uid = me();
    const list = collection(company, c);

    if (!own?.readBy || owner || !uid || (own.readAllWith && given.includes(own.readAllWith))) return list;

    return query(list, where(own.readBy, own.readByMany ? 'array-contains' : '==', uid));
  }

  async function read(c: string): Promise<StateDocument[]> {
    return documentsOf(c, (await getDocs(listOf(c))).docs);
  }

  /** The documents Firestore found in one collection, as StateDocuments. */
  function documentsOf(c: string, found: { id: string; get(field: string): JsonValue | undefined }[]): StateDocument[] {
    const own = Object.values(layout).find((l) => l.collection === c);

    return found.map((d): StateDocument => {
      const pos: JsonValue = d.get('pos') ?? null;
      const body: JsonValue = d.get('body') ?? null;
      // A field edited by hand into something else reads as nothing; fromDocuments then leaves that record out.
      const record: StateDocument = { collection: c, id: d.id, pos: Number.isInteger(pos) ? Number(pos) : 0, body: jsonText(body) };

      if (own) {
        const fields: JsonObject = {};

        for (const f of own.fields) {
          const v: JsonValue | undefined = d.get(f);

          if (v !== undefined) fields[f] = v;
        }

        record.fields = fields;
      }

      return record;
    });
  }

  const remote: RemoteDocs = {
    async readAll() {
      const marker = await getDoc(company);

      if (marker.get('status') !== 'ready') return null;

      const lists = await Promise.all(collections().map(read));

      return lists.flat();
    },

    // Started with nothing in it; firestore.rules let only an owner do this (docs/adr/0018).
    async start() {
      await setDoc(company, { status: 'ready', by: me(), at: serverTimestamp() });
    },

    /**
     * Every collection the records are read from, watched on its own (docs/adr/0049), with the same filter its read has,
     * so a member is sent only what firestore.rules let them read. Each change (this computer's saves straight away,
     * from its own copy; others' as the cloud sends them) hands over the collections that changed, a moment after the
     * last of a burst, so one save across several lists arrives as one. A collection whose listener stops (refused,
     * or the client failing) is listened to again after a wait that grows, and at once on `retry`; meanwhile `live` hears
     * false, and the platform reads the records again instead.
     */
    watch({ change, live }) {
      const lists = collections();
      const stops = new Map<string, () => void>();
      const down = new Map<string, { tries: number; timer: ReturnType<typeof setTimeout> }>();
      let arrived = new Map<string, StateDocument[]>();
      let timer: ReturnType<typeof setTimeout> | undefined;

      const listen = (c: string) => {
        stops.get(c)?.();
        // With metadata changes, so the cloud's first answer is heard even when it matches this computer's copy: only it,
        // not the copy, says a listener that stopped is back.
        stops.set(c, onSnapshot(listOf(c), { includeMetadataChanges: true }, (snap) => {
          if (!snap.metadata.fromCache && down.delete(c) && !down.size) live(true);
          arrived.set(c, documentsOf(c, snap.docs));
          clearTimeout(timer);
          timer = setTimeout(() => {
            const batch = arrived;

            arrived = new Map();
            change(batch);
          }, 50);
        }, (cause) => {
          console.warn(`Live updates stopped for ${c}; listening again shortly.`, cause);
          stops.delete(c);
          const tries = (down.get(c)?.tries ?? 0) + 1;
          clearTimeout(down.get(c)?.timer);

          if (!down.size) live(false);
          down.set(c, { tries, timer: setTimeout(() => listen(c), relistenAfter(tries)) });
        }));
      };

      lists.forEach(listen);

      return {
        stop() {
          clearTimeout(timer);
          down.forEach((d) => clearTimeout(d.timer));
          stops.forEach((stop) => stop());
          stops.clear();
        },
        retry() {
          for (const [c, d] of down) {
            clearTimeout(d.timer);
            listen(c);
          }
        },
      };
    },

    write(change: DocumentChanges) {
      return commit([
        ...change.set.map(put),
        ...change.remove.map(takeOut),
      ]);
    },
  };

  /**
   * A sign-in of its own, kept in memory, for making someone else's account: creating one signs it in, and doing that
   * here leaves the CEO signed in on this computer. Each gets its own name, so two at once never share one.
   */
  let helpers = 0;

  async function withHelper<T>(work: (helper: Auth) => Promise<T>): Promise<T> {
    const helperApp = initializeApp(options, `keystone-new-account-${++helpers}`);
    const helper = initializeAuth(helperApp, { persistence: inMemoryPersistence });

    if (emulators) connectAuthEmulator(helper, `http://${emulators.auth}`, { disableWarnings: true });

    try {
      return await work(helper);
    } finally {
      await deleteApp(helperApp);
    }
  }

  const accounts = (who: Member): Accounts => ({
    async list() {
      try {
        const [found] = await Promise.all([getDocs(members), readRoles()]);

        return found.docs.map((d): MemberAccount => {
          const email = jsonText(d.get(MEMBER_FIELD.email));
          const signatory = jsonText(d.get(MEMBER_FIELD.signatory));
          const internId = jsonText(d.get(MEMBER_FIELD.internId));

          const role = memberRoleOf(d.get(MEMBER_FIELD.role), roles, d.get(MEMBER_FIELD.madeRole));
          const worksAs = worksAsOf(d.get(MEMBER_FIELD.worksAs), { role, internId }, roles);
          const departments = memberDepartmentsOf(d.get(MEMBER_FIELD.departments));

          return {
            uid: d.id, name: jsonText(d.get(MEMBER_FIELD.name)) || email || 'A member', role, email, ...(worksAs && { worksAs }), ...(departments.length && { departments }),
            grants: grantsHeld(grants, (field) => d.get(field) === true), ...(signatory && { signatory }), ...(internId && { internId }),
          };
        });
      } catch (e) {
        throw new Error(explainCloudError(e));
      }
    },

    async create({ name, email, password, role: asked, internId }) {
      // firestore.rules hold the same line: only an owner writes a member.
      if (!isOwner(who)) throw new Error(ONLY_OWNER_MAKES);
      // Staff, or a role this Keystone names (docs/adr/0072); refused before any sign-in is made.
      const role = roleToStart(roles, asked);
      const kept = roleKept(roles, role);

      try {
        return await withHelper(async (helper) => {
          const { user } = await createUserWithEmailAndPassword(helper, email, password);
          const worksAs = worksAsOf(undefined, { role, internId }, roles);
          const made: MemberAccount = { uid: user.uid, name, role, email, ...(internId && { internId }), ...(worksAs && { worksAs }) };

          try {
            await setDoc(doc(members, user.uid), { [MEMBER_FIELD.role]: kept.role, ...(kept.made && { [MEMBER_FIELD.madeRole]: kept.made }), [MEMBER_FIELD.name]: name, [MEMBER_FIELD.email]: email, ...(internId && { [MEMBER_FIELD.internId]: internId }) });
          } catch (e) {
            // A sign-in that is not a member opens nothing; take it back, so the email can be used again.
            await deleteUser(user).catch(() => {});
            throw e instanceof FirebaseError && e.code === 'permission-denied' ? new Error(ONLY_OWNER_MAKES) : e;
          }

          return made;
        });
      } catch (e) {
        throw new Error(explainCloudError(e));
      }
    },

    async remove(uid) {
      // firestore.rules refuse anyone but an owner too. An owner removing themselves would be locked out, so never that.
      if (!isOwner(who)) throw new Error(ONLY_OWNER_REMOVES);

      if (uid === me()) throw new Error(NOT_YOUR_OWN_ACCOUNT);

      try {
        await deleteDoc(doc(members, uid));
      } catch (e) {
        throw new Error(e instanceof FirebaseError && e.code === 'permission-denied' ? ONLY_OWNER_REMOVES : explainCloudError(e));
      }
    },

    async changePassword(current, next) {
      const user = auth.currentUser;

      if (!user?.email) throw new Error('Sign out and in again, then change your password.');

      // Firebase changes a password only for a sign-in made just now, so the current password signs in again first.
      try {
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, current));
      } catch (e) {
        const code = e instanceof FirebaseError ? e.code : '';

        throw new Error(code === 'auth/invalid-credential' || code === 'auth/wrong-password' ? WRONG_CURRENT : explainCloudError(e));
      }

      try {
        await updatePassword(user, next);
      } catch (e) {
        throw new Error(explainCloudError(e));
      }
    },

    // firestore.rules let a member change their own name, and nothing else of their member document (docs/adr/0020).
    async rename(name) {
      const uid = me();

      if (!uid) throw new Error('Sign out and in again, then change your name.');

      try {
        await updateDoc(doc(members, uid), { [MEMBER_FIELD.name]: name });
      } catch (e) {
        throw new Error(explainCloudError(e));
      }
    },

    // firestore.rules let a member keep their own bank account on their member document, and nobody else's but an
    // owner (docs/adr/0052). Null forgets it.
    async setBank(bank) {
      const uid = me();

      if (!uid) throw new Error('Sign out and in again, then save your bank account.');

      try {
        await updateDoc(doc(members, uid), { [MEMBER_FIELD.bank]: bank ? { ...bank } : deleteField() });
      } catch (e) {
        throw new Error(explainCloudError(e));
      }
    },

    // The same for the signature a member links to (docs/adr/0058): their own, or an owner's to change. Null unlinks it.
    async setSignatory(name) {
      const uid = me();

      if (!uid) throw new Error('Sign out and in again, then link your signature.');

      try {
        await updateDoc(doc(members, uid), { [MEMBER_FIELD.signatory]: name ?? deleteField() });
      } catch (e) {
        throw new Error(explainCloudError(e));
      }
    },

    // firestore.rules let an owner write any member's document, so the CEO links anyone from Company Details.
    async linkSignatory(uid, name) {
      if (!owner) throw new Error(ONLY_OWNER_LINKS);

      try {
        await updateDoc(doc(members, uid), { [MEMBER_FIELD.signatory]: name ?? deleteField() });
      } catch (e) {
        throw new Error(e instanceof FirebaseError && e.code === 'permission-denied' ? ONLY_OWNER_LINKS : explainCloudError(e));
      }
    },

    // A member's role, changed to staff or to one this Keystone names (docs/adr/0072). firestore.rules hold the same
    // line: only an owner writes another member's document, and a member never their own role. A CEO's stays: nobody
    // is made an owner here, and no owner stops being one.
    // A role of the company's own (docs/adr/0095) is kept beside the one it was made from, which other APG systems read.
    async setRole(uid, asked) {
      // Another computer may have deleted the role since this one read them.
      if (isOwner(who)) await readRoles().catch(() => roles);
      const kept = roleKept(roles, roleToWrite(roles, asked, uid, who));

      try {
        const found = await getDoc(doc(members, uid));

        if (found.get(MEMBER_FIELD.role) === 'owner') throw new Error(ceoRoleStays(jsonText(found.get(MEMBER_FIELD.name)) || 'This member'));
        await updateDoc(doc(members, uid), { [MEMBER_FIELD.role]: kept.role, [MEMBER_FIELD.madeRole]: kept.made ?? deleteField() });
      } catch (e) {
        // A refusal of our own (a CEO's role) passes through as its sentence.
        throw new Error(e instanceof FirebaseError && e.code === 'permission-denied' ? ONLY_OWNER_CHANGES_ROLES : explainCloudError(e));
      }
    },

    // firestore.rules hold the same line: only an owner writes another member's document, and a member changes only
    // their own name, so nobody gives themselves this. Only a field a connector or module contributed is ever written:
    // never `role`, and nothing a part made up.
    async setGrant(uid, field, on) {
      const grant = grantToWrite(grants, field, who);

      try {
        await updateDoc(doc(members, uid), { [grant.field]: on });
      } catch (e) {
        throw new Error(e instanceof FirebaseError && e.code === 'permission-denied' ? onlyOwnerGrants(grant) : explainCloudError(e));
      }
    },

    // Two lists other APG systems write (docs/adr/0083): interns' ID cards, the ID Maker's, and who has finished, APG
    // Onboard's. Only read here.
    async interns() {
      try {
        const [issued, over] = await Promise.all([
          getDocs(query(collection(company, 'idreg'), where('kind', '==', 'intern'))),
          getDocs(collection(company, 'internended')),
        ]);

        return {
          cards: issued.docs.map((d) => ({ id: d.id, name: jsonText(d.get('name')) || d.id })).sort((a, b) => b.id.localeCompare(a.id, 'en', { numeric: true })),
          ended: over.docs.map((d) => ({ id: d.id, endedOn: jsonText(d.get('endedOn')) })),
        };
      } catch (e) {
        throw new Error(explainCloudError(e));
      }
    },

    // firestore.rules let only an owner write another member's document.
    async linkIntern(uid, internId) {
      if (!isOwner(who)) throw new Error(ONLY_OWNER_LINKS_CARDS);

      try {
        await updateDoc(doc(members, uid), { [MEMBER_FIELD.internId]: internId ?? deleteField() });
      } catch (e) {
        throw new Error(e instanceof FirebaseError && e.code === 'permission-denied' ? ONLY_OWNER_LINKS_CARDS : explainCloudError(e));
      }
    },

    // firestore.rules hold the same line: an owner and IT write this one field of anyone's but a CEO's (docs/adr/0103).
    async setWorksAs(uid, worksAs) {
      checkWorksAs(shippedRoles, { owner: false, name: '' }, who);

      try {
        const found = await getDoc(doc(members, uid));

        checkWorksAs(shippedRoles, { owner: found.get(MEMBER_FIELD.role) === 'owner', name: jsonText(found.get(MEMBER_FIELD.name)) || 'This member' }, who);
        await updateDoc(doc(members, uid), { [MEMBER_FIELD.worksAs]: worksAs });
      } catch (e) {
        throw new Error(e instanceof FirebaseError && e.code === 'permission-denied' ? ONLY_ADMINS_SET_WORKS : explainCloudError(e));
      }
    },

    // The same line for this one (docs/adr/0108).
    async setDepartments(uid, departments) {
      checkDepartments(shippedRoles, { owner: false, name: '' }, who);

      try {
        const found = await getDoc(doc(members, uid));

        checkDepartments(shippedRoles, { owner: found.get(MEMBER_FIELD.role) === 'owner', name: jsonText(found.get(MEMBER_FIELD.name)) || 'This member' }, who);
        await updateDoc(doc(members, uid), { [MEMBER_FIELD.departments]: departments.length ? [...departments] : deleteField() });
      } catch (e) {
        throw new Error(e instanceof FirebaseError && e.code === 'permission-denied' ? ONLY_ADMINS_SET_DEPARTMENTS : explainCloudError(e));
      }
    },
  });

  // What each role opens (docs/adr/0095). firestore.rules hold the same lines: only an owner and IT write a role, never one that
  // opens everything, and only an owner gives a member one.
  const rolesDesk = (who: Member): Roles => {
    return {
      async list() {
        try {
          return await readRoles();
        } catch (e) {
          throw new Error(explainCloudError(e));
        }
      },

      async save(role) {
        const { id, ...kept } = roleToSave(shippedRoles, role, who);

        try {
          await setDoc(doc(savedRoles, id), { ...kept, by: who.uid, at: serverTimestamp() });
        } catch (e) {
          throw new Error(e instanceof FirebaseError && e.code === 'permission-denied' ? ONLY_ADMINS_EDIT_ROLES : explainCloudError(e));
        }
      },

      async remove(id) {
        if (!editsRoles(who, shippedRoles)) throw new Error(ONLY_ADMINS_EDIT_ROLES);

        try {
          const have = await getDocs(query(members, where(MEMBER_FIELD.madeRole, '==', id)));

          if (!have.empty) throw new Error(roleInUse(roles.find((r) => r.id === id)?.label ?? id, have.docs.map((d) => jsonText(d.get(MEMBER_FIELD.name)) || 'A member')));
          await deleteDoc(doc(savedRoles, id));
        } catch (e) {
          throw new Error(e instanceof FirebaseError && e.code === 'permission-denied' ? ONLY_ADMINS_EDIT_ROLES : explainCloudError(e));
        }
      },
    };
  };

  return {
    remote,
    roles: () => roles,
    rolesDesk,
    // A demo project keeps files only in a Storage emulator: Google serves no bucket for it.
    listingOwners: listingOwners(app),
    ownerTexts: ownerTexts(app),
    letterReasons: letterReasons(app),
    signReader: signReader(app),
    claudeKey: claudeKey(app),
    files: options.projectId?.startsWith('demo-') && !emulators?.storage ? null : cloudFiles(app, emulators?.storage ?? null),
    accounts,
    signedIn: async () => {
      await auth.authStateReady();

      return auth.currentUser !== null;
    },
    signIn: async (email, password) => {
      try {
        await signInWithEmailAndPassword(auth, email, password);
      } catch (e) {
        throw new Error(explainCloudError(e));
      }
    },
    sendPasswordReset: async (email) => {
      try {
        await sendPasswordResetEmail(auth, email);
      } catch (e) {
        const code = e instanceof FirebaseError ? e.code : '';

        // A project without email enumeration protection says so for an unknown email; answer as for a known one.
        if (code === 'auth/user-not-found') return;

        throw new Error(code === 'auth/invalid-email' || code === 'auth/missing-email' ? ENTER_EMAIL : explainCloudError(e));
      }
    },
    signOut: () => signOut(auth),
    watchInterns(opensOnboard, onChange) {
      let shared: InternsShared = {};

      const hear = (id: string, read: (v: JsonValue | undefined) => InternsShared) => onSnapshot(doc(company, 'isys_shared', id), (found) => {
        shared = { ...shared, ...read(found.data()) };
        onChange(shared);
      }, (cause) => console.warn(`Keystone could not hear what the interns' apps share (${id}).`, cause));

      const stops = [
        hear('progress', (v) => ({ progress: progressSharedFrom(v) })),
        ...(opensOnboard ? [hear('onboard', (v) => ({ onboard: onboardSharedFrom(v) }))] : []),
      ];

      return () => stops.forEach((stop) => stop());
    },
    member: async () => {
      const uid = me();
      const found = uid ? await getDoc(doc(members, uid)) : null;

      if (!uid || !found?.exists()) throw new Error(NOT_A_MEMBER);
      await readRoles();
      const who: Member = { uid, name: jsonText(found.get(MEMBER_FIELD.name)) || auth.currentUser?.email || 'A member', role: memberRoleOf(found.get(MEMBER_FIELD.role), roles, found.get(MEMBER_FIELD.madeRole)) };
      const bank = payoutAccountOf(found.get(MEMBER_FIELD.bank));

      if (bank) who.bank = bank;
      const signatory = jsonText(found.get(MEMBER_FIELD.signatory));

      if (signatory) who.signatory = signatory;
      const worksAs = worksAsOf(found.get(MEMBER_FIELD.worksAs), { role: who.role, internId: jsonText(found.get(MEMBER_FIELD.internId)) }, roles);

      if (worksAs) who.worksAs = worksAs;
      const departments = memberDepartmentsOf(found.get(MEMBER_FIELD.departments));

      if (departments.length) who.departments = departments;
      // What the CEO gave them: what a connected system lets them do, and the screens of their own (docs/adr/0059),
      // and what their role comes with (docs/adr/0084).
      const held = grantsHeld(grants, (field) => found.get(field) === true || roleGives(roles, who.role, field));

      if (held.length) who.grants = held;

      owner = isOwner(who);
      given = held;
      withheld = withheldFrom(roles, who.role, held);

      if (withheld.length) who.withheld = withheld;

      return who;
    },
    explain: explainCloudError,
  };
}
