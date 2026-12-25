import { sentenceOf } from '@keystone/core';
import { Button, Checkbox, Field, FeedbackProvider, Tip, initialsOf, TextInput } from '@keystone/ui';
import { StrictMode, useState, type FormEvent, type ReactNode } from 'react';
import { calledName, type LastPerson } from './last-person';
import { SKYLINE, skyline } from './skyline';

// What shows before Keystone itself, when the build keeps its records in the cloud (docs/adr/0009): signing in, asking
// for a link to choose a new password when it is forgotten (docs/adr/0016), and the reason Keystone could not open, over
// the skyline (docs/adr/0086). Nothing here knows Firebase; the composition root passes the actions in.

/** Only for the eye. As high as the window leaves it, never so low that it stops short of the window's sides. */
function Skyline() {
  const [layers] = useState(skyline);

  return (
    <div aria-hidden="true" className="skyline pointer-events-none mt-auto flex h-[calc(var(--window-h)*0.36)] max-h-[36rem] min-h-[max(9rem,calc(var(--window-w)*0.113))] shrink justify-center overflow-hidden">
      <svg viewBox={`0 0 ${SKYLINE.width} ${SKYLINE.height}`} className="h-full w-auto max-w-none shrink-0">
        {layers.map(({ kind, d }, i) => <path key={i} className={kind} d={d} />)}
      </svg>
    </div>
  );
}

function Frame({ title, line, children }: { title: string; line?: string; children: ReactNode }) {
  return (
    <StrictMode>
      <FeedbackProvider>
        <main className="flex h-[var(--window-h)] flex-col overflow-x-hidden overflow-y-auto bg-bg pt-[env(safe-area-inset-top)] text-ink">
          <p className="m-0 shrink-0 px-6 pt-6 text-[15px] font-semibold min-[900px]:px-8">Keystone</p>
          <div className="mx-auto w-full max-w-[24.5rem] shrink-0 px-6 pt-[clamp(1.5rem,calc(var(--window-h)*0.1),7rem)] pb-10">
            <h1 className="m-0 text-center text-2xl leading-[1.3] font-semibold text-balance">{title}</h1>
            {line && <p className="mt-1.5 mb-0 text-center text-sm text-pretty text-ink-2">{line}</p>}
            <div className="mt-7">{children}</div>
          </div>
          <Skyline />
        </main>
      </FeedbackProvider>
    </StrictMode>
  );
}

/** The one button that matters here, in ink rather than gold: the gold is the towers' windows. */
const GO = 'h-11 w-full bg-ink text-sm text-bg hover:bg-ink/88';

const ENTER_EMAIL = 'Enter your email.';

/** `Forgot password?` and `Change`: words to press, beside what they are about. */
const WORDS = 'h-auto min-h-7 px-1.5 font-medium';

/**
 * Email and password for the company's records. `signIn` throws the sentence to show when they are refused, and is told
 * whether to remember them on this device. With `last`, the person it remembers, only the password is asked for, until
 * they press Change. With `sendReset`, "Forgot password?" asks for the email and has a link sent to it for choosing a
 * new password (docs/adr/0016); `sendReset` throws the sentence to show for an email it cannot send to.
 */
export function SignIn({ signIn, sendReset, last = null }: {
  signIn: (email: string, password: string, remember: boolean) => Promise<void>;
  sendReset?: (email: string) => Promise<void>;
  last?: LastPerson | null;
}) {
  const [known, setKnown] = useState(last);
  const [email, setEmail] = useState(last?.email ?? '');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  // Why it was refused, and the field that says so.
  const [error, setError] = useState<{ text: string; on: 'email' | 'password' } | null>(null);
  const [busy, setBusy] = useState(false);
  // Signing in, asking for a reset link, or told that one is on its way to `sentTo`.
  const [step, setStep] = useState<'sign-in' | 'forgot' | 'sent'>('sign-in');
  const [sentTo, setSentTo] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();

    if (!email.trim()) return setError({ text: ENTER_EMAIL, on: 'email' });

    if (!password) return setError({ text: 'Enter your password.', on: 'password' });
    setBusy(true);
    setError(null);

    try {
      await signIn(email.trim(), password, remember);
    } catch (err) {
      setError({ text: sentenceOf(err), on: 'password' });
      setBusy(false);
    }
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();

    if (!sendReset) return;

    if (!email.trim()) return setError({ text: ENTER_EMAIL, on: 'email' });
    setBusy(true);
    setError(null);

    try {
      await sendReset(email.trim());
      setSentTo(email.trim());
      setStep('sent');
    } catch (err) {
      setError({ text: sentenceOf(err), on: 'email' });
    }

    setBusy(false);
  };

  const back = () => {
    // The link went to another address than the one remembered: sign in with that one.
    if (known && email.trim() !== known.email) setKnown(null);
    setStep('sign-in');
    setError(null);
  };

  const change = () => {
    setKnown(null);
    setEmail('');
    setPassword('');
    setError(null);
  };

  if (step === 'sent') {
    return (
      <Frame title="Check your email" line="Then sign in here with the new password.">
        <p role="status" className="m-0 mb-6 text-center text-sm text-pretty">
          If <span className="wrap-anywhere">{sentTo}</span> has a Keystone account, a link to choose a new password is on its way to it. It can take a few minutes;
          look in spam too.
        </p>
        <Button className={GO} onClick={back}>Back to sign in</Button>
      </Frame>
    );
  }

  if (step === 'forgot') {
    return (
      <Frame title="Forgot your password?" line="Keystone emails you a link to choose a new one.">
        <form noValidate onSubmit={send} className="flex flex-col gap-4" aria-label="Forgot password">
          <Field label="Email" error={error?.text}>
            <TextInput type="email" value={email} onChange={setEmail} autoFocus autoComplete="username" className="h-11" />
          </Field>
          <Button className={GO} type="submit" disabled={busy}>
            {busy ? 'Sending…' : 'Send link'}
          </Button>
          <Button kind="quiet" onClick={back}>Back to sign in</Button>
        </form>
      </Frame>
    );
  }

  return (
    <Frame title={known ? `Welcome back, ${calledName(known.name)}` : 'Sign in to Keystone'}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4 in-data-touch:gap-6" aria-label="Sign in">
        {known ? (
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-3 text-xs font-semibold">{initialsOf(known.name)}</span>
            <Tip text={known.email} says="cut"><span className="min-w-0 flex-1 truncate text-[13px] text-ink-2">{known.email}</span></Tip>
            <Button kind="quiet" className={`${WORDS} -mr-1.5`} aria-label="Change to another account" onClick={change}>Change</Button>
            {/* So a password manager knows whose password to fill in and to save. */}
            <input type="email" autoComplete="username" value={known.email} readOnly tabIndex={-1} aria-hidden="true" className="sr-only" />
          </div>
        ) : (
          <Field label="Email" error={error?.on === 'email' ? error.text : undefined}>
            <TextInput type="email" value={email} onChange={setEmail} autoFocus autoComplete="username" className="h-11" />
          </Field>
        )}
        <div className="relative">
          <Field label="Password" error={error?.on === 'password' ? error.text : undefined}>
            <TextInput type="password" value={password} onChange={setPassword} autoFocus={!!known} autoComplete="current-password" className="h-11" />
          </Field>
          {/* After the password, so Tab goes from the email to it. A finger's 44px grow upwards, clear of the box below. */}
          {sendReset && <Button kind="quiet" className={`${WORDS} absolute -top-1 -right-1.5 in-data-touch:top-6.5 in-data-touch:-translate-y-full in-data-touch:items-end in-data-touch:pb-1.5`} onClick={() => { setStep('forgot'); setError(null); }}>Forgot password?</Button>}
        </div>
        {!known && <Checkbox checked={remember} onChange={setRemember}>Remember me on this device</Checkbox>}
        <Button className={GO} type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
        {!known && <p className="m-0 text-center text-[13px] text-ink-3">No account? Ask the CEO.</p>}
      </form>
    </Frame>
  );
}

/** Why Keystone could not open its records, with a way to try again and, when signed in, to switch accounts. */
export function StartFailed({ reason, onRetry, onSignOut }: { reason: string; onRetry: () => void; onSignOut?: () => void }) {
  return (
    <Frame title="Keystone could not open the records" line="Nothing was changed or saved.">
      <p role="alert" className="m-0 mb-6 text-center text-sm text-pretty wrap-anywhere">{reason}</p>
      <div className="flex flex-col gap-2">
        <Button className={GO} onClick={onRetry}>Try again</Button>
        {onSignOut && <Button kind="quiet" onClick={onSignOut}>Sign in as someone else</Button>}
      </div>
    </Frame>
  );
}
