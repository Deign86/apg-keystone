import { localDate, type ISODate } from './dates';
import { shortDate, stamp, DASH } from './format';
import type { InternsShared } from './intern-apps';
import type { CertificateSigner, Company, CompanyDetails, JsonValue, ModuleTag, SignatureOffset, TerminalState } from './schema';

// What every domain builds on: the refusal type, the context a rule runs in, the shape
// of a change, the activity log, numbering, and loading a saved state. Nothing here
// knows about vouchers, statements or IDs.

/**
 * A rule's refusal: the sentence to show, and the fields it is about, if any (docs/adr/0044). A field is named as the
 * draft names it (`client`, `sqm`), a line's cell as `lines.<index>.<key>` (`lines.0.amount`), so the screen can mark
 * the field that is wrong or missing. A refusal about no one field (a number already used, a record gone) names none.
 */
export class KeystoneError extends Error {
  readonly fields: readonly string[];

  constructor(message: string, ...fields: string[]) {
    super(message);
    this.name = 'KeystoneError';
    this.fields = fields;
  }
}

/**
 * The sentence to show for whatever was thrown: an Error's message, and anything else as text (the native side and
 * some libraries refuse with a plain sentence, not an Error).
 */
export const sentenceOf = (cause: unknown): string => (cause instanceof Error ? cause.message : String(cause));

/** The fields a refusal is about: a KeystoneError's, and none for anything else. */
export const fieldsOf = (cause: unknown): readonly string[] => (cause instanceof KeystoneError ? cause.fields : []);

/** A bank account money is sent to, as its holder typed it: the bank, an optional branch, the account name and number. */
export interface PayoutAccount {
  bank: string;
  /** Optional: '' when not given. */
  branch: string;
  /** The account name, as the bank holds it. */
  name: string;
  /** As printed: "0012 3456 7890". */
  number: string;
}

/** How a person works for the company (docs/adr/0103). */
export type WorksAs = 'employee' | 'intern';

/** Who is signed in to the company's records in the cloud: their member document (docs/adr/0009, 0010). */
export interface Member {
  uid: string;
  name: string;
  /**
   * `owner`, shown as the CEO, adds members and decides requests for funds; nobody else does either. `staff` opens
   * every screen. Any other is a role this Keystone names (`MemberRole.id`, docs/adr/0072), which opens only its screens.
   */
  role: string;
  /**
   * The member's own bank account, kept on their member document, which only they and an owner change (docs/adr/0052).
   * Their requests for funds by transfer start with it. Absent until they save one on My Profile.
   */
  bank?: PayoutAccount;
  /**
   * The name the member's signature is kept under on Company Details, which they link to on My Profile (docs/adr/0058). What
   * they request, prepare or approve is signed with it. Absent until they link one: they sign with their name.
   */
  signatory?: string;
  /**
   * The ID number of the intern this account is for ("APG-2026-102"), which the CEO picks from the issued ID cards
   * (docs/adr/0083). Absent for anyone who is not an intern, or whose card nobody picked.
   */
  internId?: string;
  /**
   * Whether they work here as an employee or an intern (docs/adr/0103): what the CEO or IT said on User Accounts, or else
   * what their ID card or role says. It decides who their excuse letters are addressed to. Absent when nothing says.
   */
  worksAs?: WorksAs;
  /** The departments they work in, of those Letter settings name (docs/adr/0108). Absent until the CEO or IT sets one. */
  departments?: string[];
  /**
   * What the CEO has given this member, by the field each is kept under on their member document (`MemberGrant.field`,
   * docs/adr/0033): what a connected system lets them do, and a screen of their own (`ModuleDef.grant`, docs/adr/0059).
   */
  grants?: readonly string[];
  /**
   * The cloud's lists their role leaves on the server (`MemberRole.withholds`, docs/adr/0092): Keystone neither asks for them
   * nor holds them. Absent when they are sent every list.
   */
  withheld?: readonly string[];
}

/**
 * The name whoever is signed in signs a paper with: the signature they linked on My Profile (docs/adr/0058), or else their
 * name. Undefined when nobody signs in.
 */
export const signerOf = (ctx: Ctx): string | undefined => (ctx.who ? ctx.who.signatory || ctx.who.name : undefined);

/**
 * A role the CEO may give a member besides staff (docs/adr/0072): its name, and the screens it opens. The composition
 * root lists them (`apps/keystone/src/roles.ts`), as it lists the screens; the kit shows a member with one only its
 * screens. It hides screens; what an account may read in the cloud is still firestore.rules' to decide.
 */
export interface MemberRole {
  /** Saved as the member's `role`: lowercase letters and dashes, never `owner` or `staff`. Other APG systems read it. */
  id: string;
  /** As Keystone shows it: "HR Intern". */
  label: string;
  /**
   * For a role made on the Roles screen (docs/adr/0095): the role this Keystone names that it was made from, by id. Their
   * member document keeps that one as `role`, so another APG system that reads it, and knows no made role, treats them as
   * that; and this one's id beside it. Absent for a role this Keystone names itself.
   */
  kind?: string;
  /** Whether what it opens was ticked on the Roles screen, not only as Keystone came (docs/adr/0095). */
  ticked?: true;
  /**
   * Ids this role had before, or roles it took in (docs/adr/0092): a member saved under one is read as this role. Their
   * member document keeps the old id until the CEO next changes their role, so another APG system that reads it goes on.
   */
  formerly?: readonly string[];
  /** Whether its members are employees or interns until the CEO or IT says otherwise of one (docs/adr/0103). Absent, nothing is assumed. */
  works?: WorksAs;
  /** The screens it opens, by module id, or `all` for every screen. One that is not installed is skipped. */
  opens: 'all' | readonly string[];
  /** The connected systems on its Home, by connector id, or `all`; absent, all (docs/adr/0092). One that is not installed is skipped. */
  systems?: 'all' | readonly string[];
  /**
   * The cloud's lists that never reach a member with this role (docs/adr/0092), by collection: the records of screens it does
   * not open. `unless` is what the CEO gives a member (`MemberGrant.field`) that needs the list after all.
   */
  withholds?: readonly { list: string; unless?: string }[];
  /**
   * What every member with this role may do without being given it one by one, by the field of what the CEO gives
   * (`MemberGrant.field`, docs/adr/0084). firestore.rules hold the same for the role. One no installed part offers is skipped.
   */
  gives?: readonly string[];
}

/**
 * What Keystone calls a member's role. The owner is the CEO; the role stays saved as `owner` in the cloud, where
 * firestore.rules and every member document read it. A role this Keystone names has its own label; any other is staff.
 */
export const roleLabel = (m: Pick<Member, 'role'>, roles: readonly MemberRole[] = []) =>
  (m.role === 'owner' ? 'CEO' : roles.find((r) => r.id === m.role)?.label ?? 'Staff');

/** What every rule needs from outside: the time, and who is signed in. Everything else is in the records. */
export interface Ctx {
  now: () => Date;
  /** The member signed in to the cloud records. Absent when the records are on this computer, where nobody signs in. */
  who?: Member;
  /** What the interns' apps share, as it is now (docs/adr/0088). Absent where nobody signs in or those apps are not built in. */
  interns?: InternsShared;
}

/** A rule's result: the new state, the record it touched, the sentence to show. */
export interface Change<T> {
  state: TerminalState;
  record: T;
  message: string;
}

export const today = (ctx: Ctx): ISODate => localDate(ctx.now());

/**
 * One rule applied to several records in turn, as one change: every one of them, or none if any is refused (the rule's
 * own sentence is thrown). For the actions a register takes on the rows selected in it.
 */
export function changeEach<K, T>(s: TerminalState, keys: readonly K[], one: (s: TerminalState, key: K) => Change<T>, message: (records: T[]) => string): Change<T[]> {
  const records: T[] = [];
  let state = s;

  for (const key of keys) {
    const r = one(state, key);

    state = r.state;
    records.push(r.record);
  }

  return { state, record: records, message: message(records) };
}

export const thisYear = (ctx: Ctx) => ctx.now().getFullYear();

/**
 * Adds a line to the activity log, naming who is signed in, if anyone, so others told of it live know who saved it
 * (docs/adr/0049). Domains, modules and connectors all log through this.
 */
export function logged(s: TerminalState, mod: ModuleTag, text: string, ctx: Ctx): TerminalState {
  return { ...s, log: [{ when: stamp(ctx.now()), mod, text, ...(ctx.who && { by: ctx.who.name }) }, ...s.log] };
}

/** The next number after the highest in use, under this prefix: "CV-2026-0142". */
export function nextNumber(existing: string[], prefix: string, width = 4): string {
  const highest = existing.reduce((max, no) => {
    const m = /(\d+)$/.exec(no);

    return m ? Math.max(max, parseInt(m[1], 10)) : max;
  }, 0);

  return prefix + String(highest + 1).padStart(width, '0');
}

export const newestFirst = <T extends { no: string }>(xs: T[]) => [...xs].sort((a, b) => b.no.localeCompare(a.no));

/** Set on a draft that holds a saved record, so saving can update it in place. */
export interface Editing {
  editing?: string;
  /** The id this form's draft saves under (docs/adr/0041), given when the form shows: saving the form for real takes the draft away. */
  savedDraft?: string;
}

/** What a backup must hold to load: the four record lists. The log and module data may be missing. */
type Backup = Pick<TerminalState, 'dir' | 'cv' | 'bs' | 'ids'> & { log?: TerminalState['log']; ext?: Record<string, JsonValue> };

/** Only the four lists are checked; their records are taken as saved (parseBackup checks each one before a restore). */
function isBackup(json: JsonValue): json is JsonObject & Backup {
  return isJsonObject(json) && Array.isArray(json.dir) && Array.isArray(json.cv) && Array.isArray(json.bs) && Array.isArray(json.ids);
}

/** The file's JSON, or null when it is not JSON at all (a file cut off, or something else). */
function readJson(text: string): JsonValue {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * A state from a backup file or an older version (the file's text), checked enough to load
 * safely. Unknown keys under `ext` (data kept by modules this build does not have) are kept.
 */
export function parseState(text: string): TerminalState {
  const json = readJson(text);

  if (!isBackup(json)) throw new KeystoneError('That file is not a Keystone backup.');
  const state: TerminalState = { dir: json.dir, cv: json.cv, bs: json.bs, ids: json.ids, log: Array.isArray(json.log) ? json.log : [] };

  if (json.ext) state.ext = json.ext;

  if (isJsonObject(json.company)) state.company = companyDetails(json.company);

  return state;
}

/**
 * No records at all: what a new computer, a new browser and an empty cloud start from (docs/adr/0018). Keystone never
 * makes records up to fill it; everything shown comes from what was saved.
 */
export const emptyState = (): TerminalState => ({ dir: [], cv: [], bs: [], ids: [], log: [] });

/** Company details read back from a file or the cloud: each field as text, or a whole number of days or years. */
function companyDetails(raw: JsonObject): CompanyDetails {
  const text = (field: string) => jsonText(raw[field]);
  const whole = (field: string) => Math.max(0, Math.trunc(jsonNumber(raw[field])));

  return {
    name: text('name'), address: text('address'), contact: text('contact'), shortAddress: text('shortAddress'), phone: text('phone'),
    billingEmail: text('billingEmail'), preparedBy: text('preparedBy'), checkedBy: text('checkedBy'), approvedBy: text('approvedBy'),
    paymentInstructions: text('paymentInstructions'), billingNote: text('billingNote'), signatory: text('signatory'),
    billingTerms: text('billingTerms'), dueInDays: whole('dueInDays'), idValidYears: whole('idValidYears'),
    ...certificatesOf(raw.certificates),
    ...signaturesOf(raw.signatures),
    ...signatureSizesOf(raw.signatureSizes),
    ...signatureOffsetsOf(raw.signatureOffsets),
  };
}

/** Who signs certificates, read back: only rows with a position. */
function certificatesOf(raw: JsonValue | undefined): Pick<CompanyDetails, 'certificates'> {
  const kept: CertificateSigner[] = jsonObjects(raw).map((r) => ({ key: jsonText(r.key), name: jsonText(r.name), title: jsonText(r.title) })).filter((r) => r.key && r.name);

  return kept.length ? { certificates: kept } : {};
}

/** Signature offsets read back: only pairs of numbers within the signatory's area, under the names they were kept for. */
function signatureOffsetsOf(raw: JsonValue | undefined): Pick<CompanyDetails, 'signatureOffsets'> {
  if (raw === undefined || !isJsonObject(raw)) return {};

  const kept = Object.entries(raw).flatMap(([name, value]) => {
    if (!isJsonObject(value)) return [];
    const offset = { x: jsonNumber(value.x), y: jsonNumber(value.y) };

    return offset.x === clampOffset(offset).x && offset.y === clampOffset(offset).y ? [[signatureKey(name), offset] as const] : [];
  });

  return kept.length ? { signatureOffsets: Object.fromEntries(kept) } : {};
}

/** Signature sizes read back: only numbers in range, under the names they were saved for. */
function signatureSizesOf(raw: JsonValue | undefined): Pick<CompanyDetails, 'signatureSizes'> {
  if (raw === undefined || !isJsonObject(raw)) return {};

  const kept = Object.entries(raw).flatMap(([name, value]) => {
    const size = jsonNumber(value);

    return size >= SIGNATURE_SIZE.least && size <= SIGNATURE_SIZE.most ? [[signatureKey(name), size] as const] : [];
  });

  return kept.length ? { signatureSizes: Object.fromEntries(kept) } : {};
}

/** Signatures read back: only images, under the names they were saved for. */
function signaturesOf(raw: JsonValue | undefined): Pick<CompanyDetails, 'signatures'> {
  if (raw === undefined || !isJsonObject(raw)) return {};

  const kept = Object.entries(raw).flatMap(([name, value]) => {
    const image = jsonText(value);

    return image.startsWith('data:image/') ? [[signatureKey(name), image] as const] : [];
  });

  return kept.length ? { signatures: Object.fromEntries(kept) } : {};
}

/** How a signature is kept and found: the name in capitals with single spaces, so "A. Bautista" and "A.  BAUTISTA" are one. */
export const signatureKey = (name: string) => name.trim().replace(/\s+/g, ' ').toUpperCase();

/** The signature Company Details keeps for whoever is named, if any. */
export const signatureOf = (company: Pick<CompanyDetails, 'signatures'>, name: string): string | undefined =>
  (name.trim() ? company.signatures?.[signatureKey(name)] : undefined);

/** How small and how large a signature may be drawn, as a share of the standard height. */
export const SIGNATURE_SIZE = { least: 0.5, most: 2 } as const;

/** How far a signature may be moved from its place on its line, in rem: across either way, up, and a little down. */
export const SIGNATURE_OFFSET = { across: 8, up: 4, down: 1 } as const;

/** An offset kept within the signatory's area, to the nearest twentieth of a rem. */
export const clampOffset = ({ x, y }: SignatureOffset): SignatureOffset => {
  const round = (n: number) => Math.round(n * 20) / 20 || 0;

  return {
    x: round(Math.min(SIGNATURE_OFFSET.across, Math.max(-SIGNATURE_OFFSET.across, x))),
    y: round(Math.min(SIGNATURE_OFFSET.down, Math.max(-SIGNATURE_OFFSET.up, y))),
  };
};

/** Where whoever is named has their signature moved to from its place on its line: none unless it was moved. */
export const signatureOffsetOf = (company: Pick<CompanyDetails, 'signatureOffsets'>, name: string): SignatureOffset =>
  (name.trim() ? company.signatureOffsets?.[signatureKey(name)] : undefined) ?? { x: 0, y: 0 };

/** How large whoever is named has their signature drawn: a share of the standard height, 1 unless it was resized. */
export const signatureSizeOf = (company: Pick<CompanyDetails, 'signatureSizes'>, name: string): number =>
  (name.trim() ? company.signatureSizes?.[signatureKey(name)] : undefined) ?? 1;

/** Whose signatures Company Details keeps, by name as kept (in capitals), in alphabetical order. */
export const signedNames = (company: Pick<CompanyDetails, 'signatures'>): string[] =>
  Object.keys(company.signatures ?? {}).sort((a, b) => a.localeCompare(b));

/**
 * The company itself, built in (docs/adr/0023): every document, the rail and every new record print these, whatever
 * was saved before. Changing them is a code change and a release.
 */
export const COMPANY: Company = {
  name: 'ALPHA PREMIER GROUP OF COMPANIES OPC',
  address: 'Suites 3104, Philippine Stock Exchange Centre, Tektite East Tower, Exchange Road, Ortigas Center, Pasig City 1605',
  contact: '0915 888 9482 / 02 8650 2540 / www.alphapremiergroup.com',
  shortAddress: 'Tektite East Tower, Ortigas Center, Pasig',
  phone: '02 8650 2540',
  billingEmail: 'billing@alphapremiergroup.com',
};

/**
 * The company's details: the built-in company (`COMPANY`), and what documents start from as saved on Company Details,
 * with "" or 0 for anything not filled in yet.
 */
export const companyOf = (s: TerminalState): CompanyDetails => ({ ...companyDetails({}), ...s.company, ...COMPANY });

/** What a module keeps under `state.ext[id]`, or undefined when it has kept nothing yet (rule 9 in AGENTS.md). */
export const moduleData = (s: TerminalState, id: string): JsonValue | undefined => s.ext?.[id];

/** The state with a module's own data replaced. Every other module's data is kept untouched. */
export const withModuleData = (s: TerminalState, id: string, data: JsonValue): TerminalState => ({ ...s, ext: { ...s.ext, [id]: data } });

// Decoding module data read back from a file: each field becomes the value it should be, or a safe fallback when the
// file holds something else (an older build's data, a hand-edited backup).

export type JsonObject = { [key: string]: JsonValue };

/** A JSON object: not null, not a list, not a string or number (Object() wraps those in a new object). */
export const isJsonObject = (v: JsonValue | undefined): v is JsonObject => v !== null && v !== undefined && !Array.isArray(v) && v === Object(v);

/** The string, or "" for anything else. */
export const jsonText = (v: JsonValue | undefined): string => (v === String(v) ? String(v) : '');

/** The finite number, or 0 for anything else. */
export const jsonNumber = (v: JsonValue | undefined): number => (Number.isFinite(v) ? Number(v) : 0);

/** The objects in a list; anything that is not a list, or not an object, is left out. */
export const jsonObjects = (v: JsonValue | undefined): JsonObject[] => (Array.isArray(v) ? v.filter(isJsonObject) : []);

/** The date of the newest log entry, or a dash. */
export const lastEntryDate = (s: TerminalState) => (s.log.length ? shortDate(s.log[0].when.slice(0, 10)) : DASH);
