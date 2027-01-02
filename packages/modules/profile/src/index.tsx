import { Button, EmptyState, Field, FieldMarks, FieldRow, Panel, ScreenHeader, SelectInput, SettingRow, Sheet, SheetActions, TextInput, useConfirm, type Refusal } from '@keystone/ui';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { companyOf, fieldsOf, MIN_PASSWORD, roleLabel, sentenceOf, SERVICES, signatureOf, signedNames, type Accounts, type Member, type PayoutAccount } from '@keystone/core';
import { useKeystone, useModuleApp, type ModuleDef } from '@keystone/kit';
import { UserRound } from 'lucide-react';
import {
  bankChanged, checkBank, checkName, checkPasswordChange, checkSignatory, nameChanged, newPasswordDraft, NO_SIGN_IN, passwordChanged, signatoryChanged, TAG, ID,
} from './rules';

/** A form's buttons, by its fields, and beside them how it stands, or the sentence that refused it. */
function Foot({ said, error, note, children }: { said: string; error: Refusal | null; note?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="flex flex-wrap gap-2 empty:hidden">{children}</div>
      {error ? <p id={said} role="alert" className="m-0 text-[13px] text-pretty text-bad">{error.error}</p> : note && <span className="text-[13px] text-ink-2">{note}</span>}
    </div>
  );
}

const NO_BANK: PayoutAccount = { bank: '', branch: '', name: '', number: '' };

/**
 * The bank account of whoever is signed in (docs/adr/0052), kept with their sign-in. Their requests for funds by
 * transfer start with it. Only they, and the CEO, can change it.
 */
function YourBank({ setBank, who }: { setBank: NonNullable<Accounts['setBank']>; who: Member }) {
  const { run, ctx } = useKeystone();
  const confirm = useConfirm();
  const [bank, setTyped] = useState<PayoutAccount>(() => ({ ...NO_BANK, ...who.bank }));
  const [error, setError] = useState<Refusal | null>(null);
  const [busy, setBusy] = useState(false);
  const said = useId();
  const typed = (patch: Partial<PayoutAccount>) => setTyped({ ...bank, ...patch });

  const keep = async (next: PayoutAccount | null) => {
    setError(null);
    setBusy(true);

    try {
      const checked = next && checkBank(next, ctx);

      await setBank(checked);
      run((s, c) => bankChanged(s, checked, c));
      setTyped(checked ?? NO_BANK);
    } catch (err) {
      setError({ error: sentenceOf(err), fields: fieldsOf(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingRow title="Bank account" line="Your requests for funds paid by bank transfer start with it. Only you and the CEO can change it.">
      <form className="flex max-w-[520px] flex-col gap-4" aria-label="Your bank account" onSubmit={(e) => { e.preventDefault(); void keep(bank); }}>
        <FieldMarks refusal={error} describedBy={said}>
          <FieldRow>
            <Field name="bank" label="Bank"><TextInput placeholder="BDO" value={bank.bank} onChange={(v) => typed({ bank: v })} /></Field>
            <Field name="branch" label="Branch"><TextInput placeholder="Optional" value={bank.branch} onChange={(v) => typed({ branch: v })} /></Field>
          </FieldRow>
          <FieldRow>
            <Field name="accountName" label="Account name" hint="As the bank holds it."><TextInput capitalize value={bank.name} onChange={(v) => typed({ name: v })} /></Field>
            <Field name="number" label="Account number"><TextInput placeholder="0012 3456 7890" value={bank.number} onChange={(v) => typed({ number: v })} /></Field>
          </FieldRow>
        </FieldMarks>
        <Foot said={said} error={error} note={who.bank ? 'Saved with your sign-in.' : 'None saved yet.'}>
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save bank account'}</Button>
          {who.bank && (
            <Button
              kind="danger"
              disabled={busy}
              onClick={() => confirm({ title: 'Remove your bank account?', body: 'Your next requests for funds by transfer start with the account your last one went to instead.', confirm: 'Remove', danger: true, onConfirm: () => void keep(null) })}
            >
              Remove…
            </Button>
          )}
        </Foot>
      </form>
    </SettingRow>
  );
}

/** The choice for no signature: never a signature's name, which Company Details keeps in capitals. */
const UNLINKED = 'none';

/**
 * The signature on Company Details that whoever is signed in signs with (docs/adr/0058): linked to their sign-in, so
 * what they request, prepare or approve prints that name and, where e-signatures are shown, that signature.
 */
function YourSignature({ setSignatory, who }: { setSignatory: NonNullable<Accounts['setSignatory']>; who: Member }) {
  const { state, run, ctx } = useKeystone();
  const app = useModuleApp();
  const confirm = useConfirm();
  const company = companyOf(state);
  const kept = signedNames(company);
  const [picked, setPicked] = useState(who.signatory ?? UNLINKED);
  const [error, setError] = useState<Refusal | null>(null);
  const [busy, setBusy] = useState(false);
  const said = useId();
  const image = picked === UNLINKED ? undefined : signatureOf(company, picked);
  // A linked signature Company Details no longer keeps still shows, so it can be unlinked.
  const options = [...(who.signatory && !kept.includes(who.signatory) ? [who.signatory] : []), ...kept];

  const keep = async (next: string | null) => {
    setError(null);
    setBusy(true);

    try {
      const checked = next && checkSignatory(next, state, ctx);

      await setSignatory(checked);
      run((s, c) => signatoryChanged(s, checked, c));
      setPicked(checked ?? UNLINKED);
    } catch (err) {
      setError({ error: sentenceOf(err), fields: fieldsOf(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingRow title="Signature" line="What you request, prepare or approve is signed with its name, and with the signature itself where e-signatures are shown.">
      <form className="flex flex-col gap-3" aria-label="Your signature" onSubmit={(e) => { e.preventDefault(); void keep(picked === UNLINKED ? null : picked); }}>
        {options.length
          ? <FieldMarks refusal={error} describedBy={said}>
            <Field name="signatory" label="Your signature on Company Details" hint={`You sign as ${who.signatory ?? who.name} now.`} className="max-w-80">
              <SelectInput value={picked} onChange={setPicked} options={[{ value: UNLINKED, label: 'None: sign with my name' }, ...options.map((n) => ({ value: n, label: n }))]} />
            </Field>
            {image && (
              <div className="flex h-20 max-w-80 items-center justify-center rounded-control border border-line bg-white p-2">
                <img src={image} alt={`Signature of ${picked}`} className="max-h-full max-w-full object-contain" />
              </div>
            )}
          </FieldMarks>
          : <p className="m-0 text-[13px] text-pretty text-ink-2">Company Details keeps no signatures yet. The CEO adds them there.</p>}
        <Foot said={said} error={error} note={options.length ? (who.signatory ? `Linked to ${who.signatory}.` : 'Not linked yet.') : undefined}>
          {options.length > 0 && <Button type="submit" disabled={busy || picked === (who.signatory ?? UNLINKED)}>{busy ? 'Saving…' : 'Link signature'}</Button>}
          {who.signatory && (
            <Button
              kind="danger"
              disabled={busy}
              onClick={() => confirm({ title: 'Unlink your signature?', body: `What you sign from now on is signed as ${who.name}.`, confirm: 'Unlink', danger: true, onConfirm: () => void keep(null) })}
            >
              Unlink…
            </Button>
          )}
          {app.has('company') && <Button onClick={() => app.go('company')}>Open Company Details</Button>}
        </Foot>
      </form>
    </SettingRow>
  );
}

/** Anyone signed in changing their own password: the current one, then the new one twice. */
function PasswordForm({ accounts, onDone }: { accounts: Accounts; onDone: () => void }) {
  const { ctx, run } = useKeystone();
  const [d, setD] = useState(newPasswordDraft);
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();
  const [busy, setBusy] = useState(false);

  const change = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);

    try {
      const { current, next } = checkPasswordChange(d, ctx);

      await accounts.changePassword(current, next);
      run((s, c) => passwordChanged(s, c));
      onDone();
    } catch (err) {
      setError({ error: sentenceOf(err), fields: fieldsOf(err) });
      setBusy(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" aria-label="Change password" onSubmit={(e) => void change(e)}>
      <FieldMarks refusal={error} describedBy={said}>
        <Field name="current" label="Current password">
          <TextInput type="password" autoFocus autoComplete="current-password" value={d.current} onChange={(current) => setD({ ...d, current })} />
        </Field>
        <Field name="next" label="New password" hint={`At least ${MIN_PASSWORD} characters.`}>
          <TextInput type="password" autoComplete="new-password" value={d.next} onChange={(next) => setD({ ...d, next })} />
        </Field>
        <Field name="again" label="New password again">
          <TextInput type="password" autoComplete="new-password" value={d.again} onChange={(again) => setD({ ...d, again })} />
        </Field>
      </FieldMarks>
      <SheetActions>
        {error
          // Narrower than the other forms' errors, so the longer Change password button keeps to the same row.
          ? <p id={said} role="alert" className="m-0 mr-auto max-w-[30ch] text-xs text-pretty text-bad">{error.error}</p>
          : <span className="mr-auto text-xs text-ink-2">You stay signed in here.</span>}
        <Button onClick={onDone}>Cancel</Button>
        <Button kind="primary" type="submit" disabled={busy}>{busy ? 'Changing…' : 'Change password'}</Button>
      </SheetActions>
    </form>
  );
}

const LINE = 'How Keystone shows you to everyone: in the rail, on what you prepare and file, and in the activity log.';

/** Whoever is signed in changing the name Keystone shows for them. */
function YourProfile({ accounts, who }: { accounts: Accounts; who: Member }) {
  const { run, ctx, registry } = useKeystone();
  const [name, setName] = useState(who.name);
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);

    try {
      const next = checkName(name, ctx);

      // The rail shows the new name with the log line that says so.
      await accounts.rename(next);
      run((s, c) => nameChanged(s, who.name, next, c));
      setName(next);
    } catch (err) {
      setError({ error: sentenceOf(err), fields: fieldsOf(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ScreenHeader title="My Profile" line={LINE} />
      <Panel>
        <SettingRow title="Name" line="Everyone signed in sees it.">
          <form className="flex flex-col gap-3" aria-label="Your profile" onSubmit={(e) => void save(e)}>
            <FieldMarks refusal={error} describedBy={said}>
              <Field name="name" label="Your name" className="max-w-80">
                <TextInput capitalize autoComplete="name" value={name} onChange={setName} />
              </Field>
            </FieldMarks>
            <p className="m-0 text-[13px] text-ink-2">Role: <span className="font-semibold text-ink">{roleLabel(who, registry.roles)}</span>. Only the CEO changes roles.</p>
            {who.worksAs && <p className="m-0 text-[13px] text-ink-2">You are <span className="font-semibold text-ink">{who.worksAs === 'employee' ? 'an employee' : 'an intern'}</span>{who.departments && <> in <span className="font-semibold text-ink">{who.departments.join(' and ')}</span></>}. The CEO and IT set this in User Accounts.</p>}
            <Foot said={said} error={error}>
              <Button kind="primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save name'}</Button>
            </Foot>
          </form>
        </SettingRow>
        {accounts.setSignatory && <YourSignature setSignatory={accounts.setSignatory} who={ctx.who ?? who} />}
        <SettingRow
          title="Password"
          line="The password you sign in with, on every computer and phone."
          action={<Button onClick={() => setChanging(true)}>Change password</Button>}
        />
      </Panel>
      {accounts.setBank && <Panel className="mt-4"><YourBank setBank={accounts.setBank} who={ctx.who ?? who} /></Panel>}
      <Sheet
        open={changing}
        onOpenChange={(o) => !o && setChanging(false)}
        title="Change password"
        description="The password you sign in to Keystone with, on every computer and phone."
      >
        {changing && <PasswordForm accounts={accounts} onDone={() => setChanging(false)} />}
      </Sheet>
    </>
  );
}

function Profile() {
  const { ctx } = useKeystone();
  const accounts = useModuleApp().service(SERVICES.accounts);

  if (accounts && ctx.who) return <YourProfile accounts={accounts} who={ctx.who} />;

  return (
    <>
      <ScreenHeader title="My Profile" line={LINE} />
      <Panel>
        <EmptyState text={NO_SIGN_IN} />
      </Panel>
    </>
  );
}

export const profileModule: ModuleDef = {
  id: ID,
  title: 'My Profile',
  blurb: 'Your name, password, signature and bank account.',
  // Their own: a page of Settings, and in the menu under their name at the foot of the rail too (docs/adr/0075).
  order: 89,
  opensTo: 'everyone',
  section: 'account',
  settings: 'you',
  icon: UserRound,
  logTags: { [TAG]: 'Profile' },
  Screen: Profile,
};
