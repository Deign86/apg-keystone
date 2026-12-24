import { CLOUD_LAYOUT, companyOf, KeystoneError, logged, MIN_PASSWORD, signatureKey, signatureOf, type Change, type Ctx, type Member, type PayoutAccount, type TerminalState } from '@keystone/core';

// Your own profile (docs/adr/0020): the name Keystone shows for whoever is signed in, in the rail, as who prepared a
// voucher or asked for funds, and in the activity log. The name lives with the sign-in (core's `accounts` service); these rules
// check the new one and log the change.

/** This module's id, written once: its route, its ModuleDef.id. */
export const ID = 'profile';
export const TAG = 'PROF';

/** The longest name Keystone keeps: the one firestore.rules allows. */
export const MAX_NAME = CLOUD_LAYOUT.maxName;

export const NO_SIGN_IN = 'This Keystone keeps its records on this computer, where nobody signs in, so there is no profile to change.';

/** The new name on one line with single spaces, or the sentence saying what to fix. */
export function checkName(name: string, ctx: Ctx): string {
  if (!ctx.who) throw new KeystoneError(NO_SIGN_IN);
  const next = name.trim().replace(/\s+/g, ' ');

  if (!next) throw new KeystoneError('Enter your name, as Keystone should show it.', 'name');

  if (next.length > MAX_NAME) throw new KeystoneError(`Keep your name to ${MAX_NAME} characters.`, 'name');

  if (next === ctx.who.name) throw new KeystoneError('That is already your name.', 'name');

  return next;
}

// ---------- your bank account (docs/adr/0052) ----------

/** The bank account as typed, trimmed, or the sentence saying what to fix, naming the field. */
export function checkBank(a: PayoutAccount, ctx: Ctx): PayoutAccount {
  if (!ctx.who) throw new KeystoneError(NO_SIGN_IN);
  const bank = { bank: a.bank.trim(), branch: a.branch.trim(), name: a.name.trim(), number: a.number.trim() };

  if (!bank.bank) throw new KeystoneError('Enter your bank.', 'bank');

  if (!bank.name) throw new KeystoneError('Enter the account name, as the bank holds it.', 'accountName');

  if (!/\d/.test(bank.number)) throw new KeystoneError('Enter your account number.', 'number');

  for (const [key, value, most] of [['bank', bank.bank, 100], ['branch', bank.branch, 100], ['accountName', bank.name, 100], ['number', bank.number, 40]] as const) {
    if (value.length > most) throw new KeystoneError(`Keep it to ${most} characters.`, key);
  }

  return bank;
}

/**
 * Logs that the member signed in saved their bank account, or removed it. Everyone reads the log, so it never gives
 * the bank or the number.
 */
export function bankChanged(s: TerminalState, bank: PayoutAccount | null, ctx: Ctx): Change<Member> {
  if (!ctx.who) throw new KeystoneError(NO_SIGN_IN);
  const { bank: _old, ...who } = ctx.who;

  return {
    state: logged(s, TAG, `${ctx.who.name} ${bank ? 'saved' : 'removed'} their bank account.`, ctx),
    record: bank ? { ...who, bank } : who,
    message: bank ? 'Your requests for funds by transfer start with this account from now on.' : 'Your bank account is removed.',
  };
}

/** Logs that the member signed in changed their name, from `from` to `to`. */
export function nameChanged(s: TerminalState, from: string, to: string, ctx: Ctx): Change<Member> {
  if (!ctx.who) throw new KeystoneError(NO_SIGN_IN);

  return {
    state: logged(s, TAG, `${from} changed their name to ${to}.`, ctx),
    record: { ...ctx.who, name: to },
    message: `Keystone shows you as ${to} from now on.`,
  };
}

// ---------- your signature (docs/adr/0058) ----------

/**
 * The name of the signature to link to, as Company Details keeps it, or the sentence saying what to fix. Only a
 * signature Company Details keeps can be linked: the CEO adds them there.
 */
export function checkSignatory(name: string, s: TerminalState, ctx: Ctx): string {
  if (!ctx.who) throw new KeystoneError(NO_SIGN_IN);
  const key = signatureKey(name);

  if (!key) throw new KeystoneError('Choose your signature.', 'signatory');

  if (!signatureOf(companyOf(s), key)) throw new KeystoneError(`Company Details keeps no signature for ${key}. Ask the CEO to add it there first.`, 'signatory');

  if (key === ctx.who.signatory) throw new KeystoneError('Your sign-in is already linked to that signature.', 'signatory');

  return key;
}

/** Logs that the member signed in linked their sign-in to the signature kept under `name`, or with null unlinked it. */
export function signatoryChanged(s: TerminalState, name: string | null, ctx: Ctx): Change<Member> {
  if (!ctx.who) throw new KeystoneError(NO_SIGN_IN);
  const { signatory: _old, ...who } = ctx.who;

  return {
    state: logged(s, TAG, name ? `${ctx.who.name} linked their sign-in to the signature of ${name}.` : `${ctx.who.name} unlinked their signature.`, ctx),
    record: name ? { ...who, signatory: name } : who,
    message: name ? `What you request, prepare or approve is signed as ${name} from now on.` : `What you sign is signed as ${who.name} from now on.`,
  };
}

// ---------- changing your own password (docs/adr/0016) ----------

export interface PasswordDraft {
  current: string;
  next: string;
  again: string;
}

export const newPasswordDraft = (): PasswordDraft => ({ current: '', next: '', again: '' });

/** What the sign-in is asked to do: check `current`, then change it to `next`. */
export interface PasswordChange {
  current: string;
  next: string;
}

/** The current and new passwords, exactly as typed, or the sentence saying what to fix. */
export function checkPasswordChange(d: PasswordDraft, ctx: Ctx): PasswordChange {
  if (!ctx.who) throw new KeystoneError(NO_SIGN_IN);

  if (!d.current) throw new KeystoneError('Enter your current password.', 'current');

  if (d.next.length < MIN_PASSWORD) throw new KeystoneError(`The new password needs at least ${MIN_PASSWORD} characters.`, 'next');

  if (d.again !== d.next) throw new KeystoneError('The new password and its repeat do not match.', 'again');

  if (d.next === d.current) throw new KeystoneError('Choose a new password, not the one you have now.', 'next');

  return { current: d.current, next: d.next };
}

/** Logs that the member signed in changed their password; never the password. */
export function passwordChanged(s: TerminalState, ctx: Ctx): Change<Member> {
  if (!ctx.who) throw new KeystoneError(NO_SIGN_IN);

  return {
    state: logged(s, TAG, `${ctx.who.name} changed their password.`, ctx),
    record: ctx.who,
    message: 'Your password is changed. Sign in with the new one from now on.',
  };
}
