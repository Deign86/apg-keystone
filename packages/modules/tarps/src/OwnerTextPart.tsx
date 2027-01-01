import { Button, Field, TextArea } from '@keystone/ui';
import { MessageSquare } from 'lucide-react';
import { useState } from 'react';
import { sentenceOf, SERVICES, shortDate } from '@keystone/core';
import { useKeystone, useModuleApp } from '@keystone/kit';
import { Part } from './Part';
import { askOf, keepText, numbersToText, smsLink, wantsText, type Tarp } from './rules';

/**
 * The text to a tarp's owner (docs/adr/0101): Claude drafts it from what the tarp says, and whoever is here reads it, changes it
 * and sends it from their own phone.
 */
export function OwnerTextPart({ tarp: t }: { tarp: Tarp }) {
  const { state, ctx, run, notify } = useKeystone();
  const texts = useModuleApp().service(SERVICES.ownerTexts);
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const numbers = numbersToText(t);
  const body = typed ?? t.text?.body ?? '';

  if (!wantsText(t)) return null;

  if (!numbers.length) return <Part title="Text to the owner"><p className="m-0 text-[13px] text-pretty text-ink-2">A landline takes no texts. Call this owner instead.</p></Part>;

  const draft = async () => {
    if (!texts) return;
    const ask = askOf(state, t, ctx);

    setBusy(true);
    setError(null);

    try {
      const written = await texts.draft(ask);
      const r = run((s, c) => keepText(s, t.no, written, c, ask));

      if (r.ok && r.record) setTyped(null);
      else setError('This lead changed while the text was written. Draft it again.');
    } catch (e) {
      setError(sentenceOf(e));
    } finally {
      setBusy(false);
    }
  };

  /** Keeps what was changed by hand, so the next person here finds the text that was sent. */
  const keep = () => {
    if (typed !== null && typed.trim() !== t.text?.body && run((s, c) => keepText(s, t.no, typed, c)).ok) setTyped(null);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(body.trim());
      keep();
      notify('Text copied. Paste it in a message to the owner.');
    } catch {
      setError('The text could not be copied. Select it and copy it by hand.');
    }
  };

  return (
    <Part title="Text to the owner">
      {t.text ? (
        <Field label="Message" hint={`Drafted ${shortDate(t.text.at.slice(0, 10))}${t.text.by && ` by ${t.text.by}`}. Read it before you send it: Keystone sends nothing.`}>
          <TextArea rows={6} readOnly={busy} value={body} onChange={setTyped} />
        </Field>
      ) : (
        <p className="m-0 text-[13px] text-pretty text-ink-2">
          {texts ? 'Claude writes it from what this lead says, asking if the owner works with brokers. You read it and send it from your phone.' : 'Texts are drafted where you sign in to Keystone.'}
        </p>
      )}
      {error && <p role="alert" className="m-0 text-[13px] text-pretty text-bad">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {texts && <Button kind={t.text ? 'quiet' : undefined} disabled={busy} onClick={() => void draft()}>{busy ? 'Writing…' : t.text ? 'Draft again' : 'Draft a text'}</Button>}
        {t.text && body.trim() && !busy && (
          <>
            <Button onClick={() => void copy()}>Copy text</Button>
            {numbers.map((n) => (
              <a key={n} href={smsLink(n, body.trim())} aria-label={`Text ${n}`} onClick={keep} className="inline-flex h-9 items-center gap-2 rounded-control bg-ink/8 px-4 text-[13px] font-semibold tabular-nums hover:bg-ink/14 pointer-coarse:h-11"><MessageSquare size={16} aria-hidden="true" />{n}</a>
            ))}
          </>
        )}
      </div>
    </Part>
  );
}
