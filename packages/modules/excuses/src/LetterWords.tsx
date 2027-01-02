import { Button, Field, TextArea, useConfirm } from '@keystone/ui';
import { useEffect, useRef, useState } from 'react';
import { LETTER_DAYS, sentenceOf, SERVICES } from '@keystone/core';
import { Fills, useModuleApp } from '@keystone/kit';
import { bodyDoubt, BODY_MOST, companyWords, REASON_SAID, withDays, type Letter } from './rules';

/**
 * The letter's own words (docs/adr/0109): drafted by Claude from the reason, or written by hand, and always the writer's to
 * change. Until either is asked for, the letter prints the company's. Nothing the writer typed is replaced without asking, and
 * nothing is sent by it. Without Keystone's server (nobody signs in) only Claude's button does not show.
 */
export function LetterWords({ letter, onBody }: { letter: Letter; onBody: (body: string | undefined) => void }) {
  const claude = useModuleApp().service(SERVICES.letterDrafts);
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // What was put there for the writer, by Claude or from the company's words. Anything else in the box is their own.
  const [given, setGiven] = useState<{ body: string; claude: boolean } | null>(null);
  const now = useRef({ letter, onBody });
  const shown = useRef(true);

  now.current = { letter, onBody };

  // Claude may answer after the form went on to another letter, which is never given these words.
  useEffect(() => {
    shown.current = true;

    return () => { shown.current = false; };
  }, []);

  const { body } = letter;
  const theirs = !!body && body !== given?.body;
  const doubt = bodyDoubt(letter);

  const put = (words: string, byClaude: boolean) => {
    now.current.onBody(words);
    setGiven({ body: words, claude: byClaude });
  };

  const draft = async () => {
    if (!claude) return;
    setBusy(true);
    setError(null);

    try {
      const words = await claude.draft({ said: letter.reason, category: letter.category, group: letter.people.length > 1, kind: letter.kind, span: letter.span });

      if (!shown.current) return;

      // What was typed while Claude wrote is never replaced.
      if (now.current.letter.body !== body) setError('The letter changed while Claude wrote, so yours is kept. Try again.');
      else put(withDays(words, LETTER_DAYS, now.current.letter), true);
    } catch (e) {
      if (shown.current) setError(sentenceOf(e));
    } finally {
      if (shown.current) setBusy(false);
    }
  };

  /** Asks first when what the writer typed would go. */
  const over = (title: string, yes: string, go: () => void) => {
    if (theirs) confirm({ title, body: 'The letter has words of your own. They are not kept.', confirm: yes, onConfirm: go });
    else go();
  };

  const company = () => { onBody(undefined); setGiven(null); setError(null); };

  return (
    <div className="flex flex-col gap-2">
      {body !== undefined && (
        <Fills part="body">
          <Field name="body" label="Letter" hint={`Prints between the greeting and the signature. A blank line starts a new paragraph. ${body.length} of ${BODY_MOST} characters.`}>
            <TextArea rows={12} value={body} onChange={onBody} />
          </Field>
        </Fills>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {claude && (
          <Button size="sm" disabled={busy || letter.reason.length < REASON_SAID} onClick={() => over('Replace your letter with a new draft?', 'Draft it again', () => void draft())}>
            {busy ? 'Writing…' : body === undefined ? 'Draft the letter with Claude' : 'Draft it again with Claude'}
          </Button>
        )}
        {body === undefined
          ? <Button size="sm" kind="quiet" onClick={() => put(companyWords(letter), false)}>Write it myself</Button>
          : <Button size="sm" kind="quiet" onClick={() => over('Go back to the company’s words?', 'Use the company’s words', company)}>Use the company’s words</Button>}
      </div>
      <p role="status" className="m-0 text-xs text-pretty text-ink-2">
        {given?.claude && given.body === body
          ? 'Claude drafted this. Read it, change what you like, and check that it is true before you send it.'
          : claude && body === undefined ? 'Say why in your own words, in any language, and Claude drafts the letter for you to edit. It is sent only the reason and its kind, not your name or the days.' : ''}
      </p>
      {doubt && <p role="note" className="m-0 text-[13px] text-pretty text-warn">{doubt}</p>}
      {error && <p role="alert" className="m-0 text-[13px] text-pretty text-bad">{error}</p>}
    </div>
  );
}
