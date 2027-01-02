import type { InternsKnown, MemberAccount, NewAccount, SavedRole } from './accounts';
import type { ISODate } from './dates';
import type { InternApps } from './intern-apps';
import type { Centavos } from './money';
import type { BankAccount, CompanyDetails, SignatureOffset, Statement, TerminalState, Tone, Voucher } from './schema';
import type { Change, Ctx, MemberRole, PayoutAccount, WorksAs } from './state';

// Published service contracts. When one part needs something another part does, the
// provider offers it under a name (ModuleDef.provides) and the consumer asks for it by
// that name (ModuleApp.service). Neither imports the other: both see only the contract
// here, the way an OSGi API bundle sits between provider and consumer. If the provider
// is not installed, the consumer gets `undefined` and says so. Six services are offered by
// the platform instead of a module (`Platform.provides`): the accounts, the roles, List-It's owners, and Claude's drafts and key, which only a
// build that signs in has, and opening the interns' apps, where they are built in beside it.

export const SERVICES = {
  /** Offered by the billing module, for settling statements from outside it. */
  statementPayments: 'billing.statement-payments',
  /** Offered by the billing module: what a client was billed, for the client's record in the Directory (docs/adr/0100). */
  clientBilling: 'billing.client-billing',
  /** Offered by the receipts module: the acknowledgement receipts issued, for a statement to name the one for its payment (docs/adr/0110). */
  issuedReceipts: 'receipts.issued',
  /** Offered by the timekeeping module: an employee's days over a period, for pricing a payroll cut-off. */
  employeeAttendance: 'timekeeping.employee-attendance',
  /** Offered by the banks module: the company's bank accounts, for a document that says where to pay. */
  bankAccounts: 'banks.bank-accounts',
  /** Offered by the excuses module: the company's departments, as Letter settings name them (docs/adr/0108). */
  departments: 'excuses.departments',
  /** Offered by the vouchers module: a check voucher drafted for spending approved elsewhere (a request for funds). */
  voucherDrafts: 'vouchers.drafts',
  /** Offered by the platform of a build that signs in: who may open the records in the cloud (docs/adr/0014, 0033). */
  accounts: 'platform.accounts',
  /** Offered by the platform of a build that signs in: the roles the CEO may give, and changing what they open (docs/adr/0095). */
  roles: 'platform.roles',
  /** Offered by the company module: resizing and moving a signatory's signature where a paper shows it. */
  signatureSizes: 'company.signature-sizes',
  /** Offered by the funds module: a request for funds filed for spending planned elsewhere (a budget proposal), and where it stands. */
  fundRequests: 'funds.requests',
  /** Offered by the interns module: the interns on OJT, for a screen that logs their work (the Daily Progress Report). */
  internRoster: 'interns.roster',
  /** Offered by the platform of a signed-in build that has the interns' apps beside it: opening one (docs/adr/0088). */
  internApps: 'platform.intern-apps',
  /** Offered by the platform of a build that signs in: which of List-It's listings have an owner's number (docs/adr/0096). */
  listingOwners: 'platform.listing-owners',
  /** Offered by the platform of a build that signs in: Claude writing the text to a property's owner (docs/adr/0101). */
  ownerTexts: 'platform.owner-texts',
  /** Offered by the platform of a build that signs in: Claude reading the photo of a "for lease" or "for sale" sign (docs/adr/0102). */
  signReader: 'platform.sign-reader',
  /** Offered by the platform of a build that signs in: Claude drafting an excuse letter (docs/adr/0109). */
  letterDrafts: 'platform.letter-drafts',
  /** Offered by the platform of a build that signs in: the company's Claude API key, put in and never read back (docs/adr/0101). */
  claudeKey: 'platform.claude-key',
} as const;

/**
 * Each published name with its contract, so a provider is checked against the contract and
 * a lookup returns it typed. A new service adds its name to SERVICES and a line here.
 */
export interface ServiceContracts {
  [SERVICES.statementPayments]: StatementPayments;
  [SERVICES.clientBilling]: ClientBilling;
  [SERVICES.issuedReceipts]: IssuedReceipts;
  [SERVICES.employeeAttendance]: EmployeeAttendance;
  [SERVICES.bankAccounts]: BankAccounts;
  [SERVICES.departments]: Departments;
  [SERVICES.voucherDrafts]: VoucherDrafts;
  [SERVICES.accounts]: Accounts;
  [SERVICES.roles]: Roles;
  [SERVICES.signatureSizes]: SignatureSizes;
  [SERVICES.fundRequests]: FundRequests;
  [SERVICES.internRoster]: InternRoster;
  [SERVICES.internApps]: InternApps;
  [SERVICES.listingOwners]: ListingOwners;
  [SERVICES.ownerTexts]: OwnerTexts;
  [SERVICES.signReader]: SignReader;
  [SERVICES.letterDrafts]: LetterDrafts;
  [SERVICES.claudeKey]: ClaudeKey;
}

export type ServiceName = keyof ServiceContracts;

/** What a module offers: some of the published services, each implementing its contract. */
export type ServiceProviders = { [N in ServiceName]?: ServiceContracts[N] };

export interface Payment {
  /** Pesos received. */
  amount: number;
  method?: string;
  reference?: string;
  /** Where the payment was reported: "the bank deposit slip of Oct 30". */
  source: string;
}

/** A statement that can still be paid, as a consumer of the service sees it. */
export interface OpenStatement {
  no: string;
  /** The client's name. */
  client: string;
  due: ISODate;
  amount: Centavos;
}

export interface StatementPayments {
  /** Statements still to be paid, earliest due first. */
  open(state: TerminalState): OpenStatement[];
  /** Settles a statement with a reported payment; refuses a short one. */
  record(state: TerminalState, no: string, payment: Payment, ctx: Ctx): Change<Statement>;
}

/** A client as their latest statement names them, to start their directory record from. */
export interface BilledClient {
  name: string;
  address: string;
  tin: string;
  attention: string;
  vat: boolean;
  ewt: boolean;
}

/** One statement billed to a client, as a consumer of the service sees it. */
export interface BilledStatement {
  no: string;
  date: ISODate;
  due: ISODate;
  amount: Centavos;
  status: string;
  tone: Tone;
}

/** What a client was billed, and whether they are billed every month. */
export interface ClientAccount {
  /** Their statements, the newest first. */
  statements: BilledStatement[];
  /** What they have not paid yet. */
  owed: Centavos;
  /** Billed every month (docs/adr/0098): which client billing keeps them as, until when, and the next statement's date, if any. */
  monthly?: { id: string; until?: ISODate; next?: ISODate };
}

export interface ClientBilling {
  /** Everyone billed, each once, whoever was billed last first. */
  clients(state: TerminalState): BilledClient[];
  /** What the client of this name was billed, whatever its capitals and spaces. */
  account(state: TerminalState, name: string): ClientAccount;
  /** Bills a monthly client (`ClientAccount.monthly.id`) until their contract's last day. Refuses one before their last statement. */
  billUntil(state: TerminalState, id: string, until: ISODate, ctx: Ctx): Change<string>;
}

/** An acknowledgement receipt the company issued, as a consumer of the service sees it. */
export interface IssuedReceipt {
  no: string;
  date: ISODate;
  /** Who paid, and their company, '' when none was typed. */
  payor: string;
  company: string;
  amount: Centavos;
  /** "Cash", "Bank Transfer" or "Check". */
  mode: string;
}

/** What opening a record on another screen takes of the app (kit's `ModuleApp`). */
export interface ScreenOpener {
  state: TerminalState;
  setDraft<T>(key: string, draft: T): void;
  go(moduleId: string): void;
}

export interface IssuedReceipts {
  /** Every receipt, the newest first. */
  list(state: TerminalState): IssuedReceipt[];
  /** Opens one on its own screen. The screen alone, when it was removed. */
  show(app: ScreenOpener, no: string): void;
}

/**
 * An employee's days over a period, counted by the attendance rules and not yet priced. Payroll turns these into
 * pesos with the employee's own rates; the attendance rules (schedule, grace, half days) stay with timekeeping. A type,
 * not an interface, so a payroll can keep a copy in its saved data.
 */
export type AttendanceTally = {
  /** Scheduled working days in the period, holidays included: the payroll sheet's "Standard Working Days". */
  scheduled: number;
  /** Scheduled days so far timed in and out, half days included. */
  worked: number;
  /** Of the days worked, those that count as half a day. */
  halfDays: number;
  /** Scheduled days so far with no time-in, holidays not counted, or never timed out. */
  absent: number;
  /** Regular holidays on a scheduled day that were not worked: paid all the same. */
  regularHolidaysOff: number;
  /** Days worked that were special non-working holidays. */
  specialHolidaysWorked: number;
  /** Days worked that were regular holidays. */
  regularHolidaysWorked: number;
  /** Minutes charged for being late (after the weekly grace), and for leaving early on days that are not half days. */
  shortMinutes: number;
  /** Approved overtime, in hours. */
  overtimeHours: number;
  /** Paid minutes in a full working day, to price a minute or an hour. */
  dayMinutes: number;
  /** Of `shortMinutes`, those charged as late; the rest is undertime. Absent on a tally kept before docs/adr/0090. */
  lateMinutes?: number;
  /** Minutes short on the half days, besides those late. Absent on a tally from before, whose half days each cost half a day. */
  halfDayMinutes?: number;
  /** Why the days cost what they do, in date order, for a breakdown. */
  notes?: DayNote[];
};

/** One reason a day costs something, or that a late arrival was forgiven. */
export type DayNote = {
  date: ISODate;
  kind: 'Grace' | 'Late' | 'Undertime' | 'Half day' | 'Absent' | 'No time-out';
  /** Minutes of the day not paid. */
  minutes: number;
  text: string;
};

export interface EmployeeAttendance {
  /** The tally for one employee (a directory code) from one date to another, both included. */
  tally(state: TerminalState, emp: string, from: ISODate, to: ISODate, ctx: Ctx): AttendanceTally;
}

/** Resizing a signature from a paper, by the rules Company Details keeps signatures by. */
export interface SignatureSizes {
  /** Whether whoever is signed in may resize and move signatures: any member, staff too (docs/adr/0045). */
  canResize(ctx: Ctx): boolean;
  /** Draws whoever is named's signature at `size` of the standard height, on every paper; 1 is the standard. */
  resize(state: TerminalState, name: string, size: number, ctx: Ctx): Change<CompanyDetails>;
  /** Moves whoever is named's signature by `offset` from its place on its line, on every paper; zero puts it back. */
  move(state: TerminalState, name: string, offset: SignatureOffset, ctx: Ctx): Change<CompanyDetails>;
}

export interface Departments {
  /** Each department once, in the order they were set. None until someone sets one. */
  list(state: TerminalState): string[];
}

export interface BankAccounts {
  /** The company's bank accounts as saved, in the order they were added. None until someone adds one. */
  accounts(state: TerminalState): BankAccount[];
  /** How an account is named in a list: "BPI · 4011 0258 68". */
  label(account: BankAccount): string;
  /**
   * Keeps an account not in the list yet, last, under the next number, as the Bank Accounts screen adds one. Refuses
   * one without its bank, account name or account number, or with a number already kept.
   */
  add(state: TerminalState, account: Omit<BankAccount, 'id'>, ctx: Ctx): Change<BankAccount>;
  /** Removes a kept account. Whatever was saved naming it (a voucher's bank, a statement's instructions) keeps the text. */
  remove(state: TerminalState, id: string, ctx: Ctx): Change<BankAccount>;
}

/** Spending approved elsewhere, to be paid by check: one amount to one payee. */
export interface VoucherRequest {
  /** The payee: a directory code, whose record brings the name and address, or a name as typed (docs/adr/0065). */
  payee: string;
  /** Pesos. */
  amount: number;
  /** The voucher's one particular: what the money is for, and the record it was approved on. */
  particulars: string;
}

export interface VoucherDrafts {
  /**
   * Saves a voucher For Approval under the next number, with the signatories and bank a new voucher starts with and no
   * check yet, for accounting to complete. Refuses no payee, or no amount.
   */
  draft(state: TerminalState, request: VoucherRequest, ctx: Ctx): Change<Voucher>;
}

/** Money asked for from outside Requests for Funds: what it is for, each expense, and by when. */
export interface FundsAsk {
  /** What the money is for, in a line. */
  purpose: string;
  /** Each expense with its amount in pesos; at least one. */
  lines: { desc: string; amt: number }[];
  /** The deadline, or undefined for as soon as possible. */
  by?: ISODate;
  /** Who is asking, where nobody signs in; signed in, the member is. */
  requester: string;
}

/** Where a request for funds stands, as Requests for Funds says it. */
export interface FundsStanding {
  /** "Pending" while it waits for the CEO, then "Approved", "Paid", "Declined" or "Withdrawn". */
  status: string;
  tone: Tone;
  /** The CEO's note with their answer, if they wrote one. */
  note?: string;
}

export interface FundRequests {
  /**
   * Files a request For Approval, paid the way a new request of this person's starts in Requests for Funds (to the bank
   * account they keep on My Profile, or as their last one was). Refuses, with the sentence to show, what the form would.
   */
  file(state: TerminalState, ask: FundsAsk, ctx: Ctx): Change<{ no: string }>;
  /** Where the request numbered `no` stands, or undefined when there is none (deleted). */
  standing(state: TerminalState, no: string): FundsStanding | undefined;
}

/**
 * Who may open the records in the cloud, and the sign-in of whoever is using Keystone now. Every method throws the
 * sentence to show when it is refused or cannot be done.
 */
export interface Accounts {
  /** Everyone who may open the records. */
  list(): Promise<MemberAccount[]>;
  /**
   * Makes a sign-in with this email and password and makes it a member, leaving the CEO signed in: staff, or the role
   * asked for (`NewAccount.role`, docs/adr/0072), never an owner. Only an owner may; when refused, no sign-in is left
   * behind.
   */
  create(account: NewAccount): Promise<MemberAccount>;
  /**
   * Changes a member's role to staff or to one this Keystone names (`MemberRole.id`, docs/adr/0072). Only an owner
   * may, never their own, and never a CEO's, to it or from it. The member opens their new screens from their next
   * start. Absent where it cannot be kept.
   */
  setRole?(uid: string, role: string): Promise<void>;
  /**
   * Takes a member's access away: their member document goes, so they open nothing from then on (docs/adr/0015). Their
   * sign-in itself stays, since only a server can delete someone else's. Only an owner may, and never their own.
   */
  remove(uid: string): Promise<void>;
  /**
   * Changes the password of the member signed in, after checking their current one (docs/adr/0016). They stay signed
   * in here.
   */
  changePassword(current: string, next: string): Promise<void>;
  /**
   * Changes the name of the member signed in, as Keystone shows them to everyone (docs/adr/0020). Their role and email
   * stay. The rail and the rules see the new name from the next change on, so log one after.
   */
  rename(name: string): Promise<void>;
  /**
   * Keeps the bank account of the member signed in, or with null forgets it (docs/adr/0052). Only they, or an owner,
   * change it; their requests for funds by transfer start with it. Absent where it cannot be kept.
   */
  setBank?(bank: PayoutAccount | null): Promise<void>;
  /**
   * Links the member signed in to the signature Company Details keeps under `name`, or with null unlinks them
   * (docs/adr/0058). What they request, prepare or approve is then signed with that name. Absent where it cannot be kept.
   */
  setSignatory?(name: string | null): Promise<void>;
  /**
   * Links any member to the signature Company Details keeps under `name`, or with null unlinks them (docs/adr/0058): the
   * CEO's, from Company Details. Only an owner may. Absent where it cannot be kept.
   */
  linkSignatory?(uid: string, name: string | null): Promise<void>;
  /**
   * Gives a staff member something a connected system lets the CEO give (`MemberGrant.field`), or takes it back
   * (docs/adr/0030). Only an owner may, and only a field a connector contributed. Absent where it cannot be kept.
   */
  setGrant?(uid: string, field: string, on: boolean): Promise<void>;
  /**
   * The interns with an ID card, and those whose internship ended (docs/adr/0083), so the CEO can say which account is
   * whose and is reminded of one a finished intern still has. Absent where neither is kept.
   */
  interns?(): Promise<InternsKnown>;
  /**
   * Says which intern an account is for, by their ID number, or with null that it is for none (docs/adr/0083). Only an
   * owner may. Absent where it cannot be kept.
   */
  linkIntern?(uid: string, internId: string | null): Promise<void>;
  /**
   * Says whether a member is an employee or an intern (docs/adr/0103), their own account too. Only the CEO and IT may
   * (`editsRoles`), and never of a CEO. Absent where it cannot be kept.
   */
  setWorksAs?(uid: string, worksAs: WorksAs): Promise<void>;
  /** Says which departments a member is in, or none (docs/adr/0108): the CEO and IT, of anyone but a CEO. */
  setDepartments?(uid: string, departments: readonly string[]): Promise<void>;
}

/**
 * The roles the CEO may give a member besides staff, as they are in the cloud now (docs/adr/0095). Every method throws the
 * sentence to show when it is refused or cannot be done.
 */
export interface Roles {
  /** The roles in force: the ones this Keystone names, as last ticked, then the company's own. */
  list(): Promise<MemberRole[]>;
  /**
   * Keeps what a role opens, new or changed. Only the CEO and IT may (`editsRoles`), never for a role that opens every
   * screen, and a role keeps the one it was made from. Its members' screens follow from their next start.
   */
  save(role: SavedRole): Promise<void>;
  /**
   * Deletes a role of the company's own, refused while a member has it, or puts one this Keystone names back as it came.
   */
  remove(id: string): Promise<void>;
}

/** An intern on OJT, as HR's register names them. */
export interface RosterIntern {
  /** The ID number they were given: "APG-2026-102"; '' while they have none. */
  idNo: string;
  name: string;
  /** Their role, as HR wrote it ("IT Intern"); '' when none was. */
  role: string;
}

export interface InternRoster {
  /** The interns on OJT, by name. */
  onOjt(state: TerminalState): RosterIntern[];
}

/** Asking List-It, as the member signed in, whose listings a number is on (docs/adr/0096). */
export interface ListingOwners {
  /**
   * The Google Drive folders of the listings whose owner has this number (seven digits or more), none when List-It knows
   * of none. Throws the sentence to show when List-It cannot be asked, or does not open for this account.
   */
  find(number: string): Promise<string[]>;
}

/** What is known of a property and its owner, for a text to them. '' for what is not. A phone number is never sent, nor
 * who is asking: every text is from an admin, by no name. */
export type OwnerTextAsk = {
  /** What the sign says: "For lease". */
  offer: string;
  property: string;
  place: string;
  contact: string;
  notes: string;
  /** Each call so far as a line, the oldest first. */
  calls: string[];
};

/** Claude writing a text for a person to read, change and send themselves (docs/adr/0101). Keystone sends nothing. */
export interface OwnerTexts {
  /** The text asking the owner whether they work with brokers. Throws the sentence to show when there is none. */
  draft(ask: OwnerTextAsk): Promise<string>;
}

/** Where Claude leaves the days in a letter, for the app to put them: it is not told them. */
export const LETTER_DAYS = '[days]';

/** What Claude is told of an excuse letter: why, as typed, and how it is worded. Never who is absent, or when. */
export type LetterDraftAsk = {
  said: string;
  category: string;
  group: boolean;
  kind: WorksAs;
  span: 'full' | 'half' | 'multi';
};

/** Claude drafting an excuse letter from its reason, for its writer to read and change before it is sent (docs/adr/0109). */
export interface LetterDrafts {
  /** The paragraphs between the greeting and the closing, with `LETTER_DAYS` where the days go. Throws the sentence to show when there are none. */
  draft(ask: LetterDraftAsk): Promise<string>;
}

/** What Claude read on a sign. '' or none for what the sign does not say. */
export interface SignRead {
  /** As printed, one each. A digit it could not see clearly is "?". */
  numbers: string[];
  offer: 'Lease' | 'Sale' | 'Lease or sale' | '';
  /** The kind of property, and its size when printed: "Warehouse, 500 sqm". */
  property: string;
}

/** Claude reading the photos of a sign, for a person to check before anything is saved (docs/adr/0102). */
export interface SignReader {
  /** What is on the one sign these photos (JPEGs, four at most) show. Throws the sentence to show when it was not read. */
  read(photos: Uint8Array[]): Promise<SignRead>;
}

/** The Claude API key in place, as far as anyone is told of it. */
export interface ClaudeKeyKept {
  /** Its last four characters. */
  ends: string;
  /** Who put it in, by name. */
  by: string;
  /** When (ms). */
  at: number;
}

/**
 * The company's Claude API key (docs/adr/0101). The server keeps it and never gives it back. Every method is the CEO's and
 * IT's (`editsRoles`), and throws the sentence to show when it is refused or cannot be done.
 */
export interface ClaudeKey {
  /** The key in place, or null. */
  kept(): Promise<ClaudeKeyKept | null>;
  /** Puts in a key once Claude has answered with it, in place of the one before. */
  save(key: string): Promise<ClaudeKeyKept>;
  remove(): Promise<void>;
}
