import { Button, Field, FieldMarks, FieldRow, Panel, ScreenHeader, SelectInput, TextInput, useConfirm, type Refusal } from '@keystone/ui';
import { useId, useState, type FormEvent } from 'react';
import { companyOf, fieldsOf, roleLabel, sentenceOf, SERVICES, signatureOf, signedNames, type Accounts, type Member, type PayoutAccount } from '@keystone/core';
import { useKeystone, useModuleApp, type ModuleDef } from '@keystone/kit';
import { UserRound } from 'lucide-react';
import { bankChanged, checkBank, checkName, checkSignatory, MAX_NAME, nameChanged, NO_SIGN_IN, signatoryChanged, TAG, ID } from './rules';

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
    <Panel className="mt-4 max-w-xl">
      <form className="flex flex-col gap-3.5" aria-label="Your bank account" onSubmit={(e) => { e.preventDefault(); void keep(bank); }}>
        <div>
          <h2 className="m-0 font-display text-[15px] font-semibold">Your bank account</h2>
          <p className="m-0 mt-1 text-[13px] text-pretty text-ink-2">Your requests for funds paid by bank transfer start with this account. Only you and the CEO can change it.</p>
        </div>
        <FieldMarks refusal={error} describedBy={said}>
          <FieldRow>
            <Field name="bank" label="Bank"><TextInput placeholder="BDO" value={bank.bank} onChange={(v) => typed({ bank: v })} /></Field>
            <Field name="branch" label="Branch"><TextInput placeholder="Optional" value={bank.branch} onChange={(v) => typed({ branch: v })} /></Field>
          </FieldRow>
          <FieldRow>
            <Field name="accountName" label="Account name" hint="As the bank holds it."><TextInput capitalize value={bank.name} onChange={(v) => typed({ name: v })} /></Field>
            <Field name="number" label="Account number"><TextInput figures placeholder="0012 3456 7890" value={bank.number} onChange={(v) => typed({ number: v })} /></Field>
          </FieldRow>
        </FieldMarks>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
          {error
            ? <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-xs text-pretty text-bad">{error.error}</p>
            : <span className="mr-auto text-xs text-ink-2">{who.bank ? 'Saved with your sign-in.' : 'None saved yet.'}</span>}
          {who.bank && (
            <Button
              kind="danger"
              disabled={busy}
              onClick={() => confirm({ title: 'Remove your bank account?', body: 'Your next requests for funds by transfer start with the account your last one went to instead.', confirm: 'Remove', danger: true, onConfirm: () => void keep(null) })}
            >
              Remove…
            </Button>
          )}
          <Button kind="primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save bank account'}</Button>
        </div>
      </form>
    </Panel>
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
    <Panel className="mt-4 max-w-xl">
      <form className="flex flex-col gap-3.5" aria-label="Your signature" onSubmit={(e) => { e.preventDefault(); void keep(picked === UNLINKED ? null : picked); }}>
        <div>
          <h2 className="m-0 font-display text-[15px] font-semibold">Your signature</h2>
          <p className="m-0 mt-1 text-[13px] text-pretty text-ink-2">
            Link your sign-in to your signature on Company Details. What you request, prepare or approve is then signed with its name, and with the signature itself where e-signatures are shown.
          </p>
        </div>
        {options.length
          ? <FieldMarks refusal={error} describedBy={said}>
            <Field name="signatory" label="Signature" hint={`You sign as ${who.signatory ?? who.name} now.`}>
              <SelectInput value={picked} onChange={setPicked} options={[{ value: UNLINKED, label: 'None: sign with my name' }, ...options.map((n) => ({ value: n, label: n }))]} />
            </Field>
            {image && (
              <div className="flex h-20 items-center justify-center rounded-md border border-line bg-white p-2">
                <img src={image} alt={`Signature of ${picked}`} className="max-h-full max-w-full object-contain" />
              </div>
            )}
          </FieldMarks>
          : <p className="m-0 text-[13px] text-pretty text-ink-2">Company Details keeps no signatures yet. The CEO adds them there.</p>}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
          {error
            ? <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-xs text-pretty text-bad">{error.error}</p>
            : <span className="mr-auto text-xs text-ink-2">{who.signatory ? `Linked to ${who.signatory}.` : 'Not linked yet.'}</span>}
          {app.has('company') && <Button kind="quiet" onClick={() => app.go('company')}>Open Company Details</Button>}
          {who.signatory && (
            <Button
              kind="danger"
              disabled={busy}
              onClick={() => confirm({ title: 'Unlink your signature?', body: `What you sign from now on is signed as ${who.name}.`, confirm: 'Unlink', danger: true, onConfirm: () => void keep(null) })}
            >
              Unlink…
            </Button>
          )}
          {options.length > 0 && <Button kind="primary" type="submit" disabled={busy || picked === (who.signatory ?? UNLINKED)}>{busy ? 'Saving…' : 'Link signature'}</Button>}
        </div>
      </form>
    </Panel>
  );
}

const LINE = 'How Keystone shows you to everyone: in the rail, on what you prepare and file, and in the activity log.';

/** Whoever is signed in changing the name Keystone shows for them. */
function YourProfile({ accounts, who }: { accounts: Accounts; who: Member }) {
  const { run, ctx, registry } = useKeystone();
  const app = useModuleApp();
  const [name, setName] = useState(who.name);
  const [error, setError] = useState<Refusal | null>(null);
  const said = useId();
  const [busy, setBusy] = useState(false);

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
      <ScreenHeader eyebrow="Your account" title="Profile" line={LINE} />
      <Panel className="max-w-xl">
        <form className="flex flex-col gap-3.5" aria-label="Your profile" onSubmit={(e) => void save(e)}>
          <FieldMarks refusal={error} describedBy={said}>
            <Field name="name" label="Your name" hint={`Your full name, up to ${MAX_NAME} characters. Everyone signed in sees it.`}>
              <TextInput capitalize autoComplete="name" value={name} onChange={setName} />
            </Field>
          </FieldMarks>
          <p className="m-0 text-[13px] text-ink-2">Role: <span className="font-semibold text-ink">{roleLabel(who, registry.roles)}</span>. Only the CEO changes roles.</p>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
            {error
              ? <p id={said} role="alert" className="m-0 mr-auto max-w-[36ch] text-xs text-pretty text-bad">{error.error}</p>
              : <span className="mr-auto text-xs text-ink-2">Saved with your sign-in, on every computer and phone.</span>}
            <Button kind="primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save name'}</Button>
          </div>
        </form>
        {app.has('accounts') && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <p className="m-0 text-[13px] text-ink-2">Your password is changed on User Accounts.</p>
            <Button size="sm" onClick={() => app.go('accounts')}>Open User Accounts</Button>
          </div>
        )}
      </Panel>
      {accounts.setSignatory && <YourSignature setSignatory={accounts.setSignatory} who={ctx.who ?? who} />}
      {accounts.setBank && <YourBank setBank={accounts.setBank} who={ctx.who ?? who} />}
    </>
  );
}

function Profile() {
  const { ctx } = useKeystone();
  const accounts = useModuleApp().service(SERVICES.accounts);

  if (accounts && ctx.who) return <YourProfile accounts={accounts} who={ctx.who} />;

  return (
    <>
      <ScreenHeader eyebrow="Your account" title="Profile" line={LINE} />
      <Panel>
        <p className="m-0 max-w-[68ch] text-[13px] text-pretty text-ink-2">{NO_SIGN_IN}</p>
      </Panel>
    </>
  );
}

export const profileModule: ModuleDef = {
  id: ID,
  title: 'Profile',
  blurb: 'Your name as Keystone shows it to everyone, the signature you sign with, and the bank account your requests for funds are paid into.',
  // Their own, so in the menu under their name at the foot of the rail, beside Sign out (docs/adr/0075).
  order: 88,
  section: 'account',
  icon: UserRound,
  logTags: { [TAG]: 'Profile' },
  Screen: Profile,
};
