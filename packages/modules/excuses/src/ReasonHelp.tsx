import { Button } from '@keystone/ui';
import { useRef, useState } from 'react';
import { sentenceOf, SERVICES } from '@keystone/core';
import { useModuleApp } from '@keystone/kit';
import type { LetterDraft } from './rules';

/** The least typed that is worth wording. */
const SOMETHING = 3;

/**
 * Claude wording the reason from what the writer typed, in any language (docs/adr/0105). They read it, change it or take their
 * own words back; nothing is sent by it. Without Keystone's server (nobody signs in) it does not show.
 */
export function ReasonHelp({ draft: d, onReason }: { draft: LetterDraft; onReason: (reason: string) => void }) {
  const claude = useModuleApp().service(SERVICES.letterReasons);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // What was typed before Claude's words took its place, and those words.
  const [before, setBefore] = useState<{ typed: string; worded: string } | null>(null);
  const now = useRef({ reason: d.reason, onReason });

  now.current = { reason: d.reason, onReason };

  if (!claude) return null;

  const word = async () => {
    const typed = d.reason;

    setBusy(true);
    setError(null);

    try {
      const worded = await claude.word({ said: typed.trim(), category: d.category, group: d.group, kind: d.kind });

      // What was typed while Claude wrote is never replaced.
      if (now.current.reason !== typed) setError('The reason changed while Claude wrote, so yours is kept. Try again.');
      else {
        now.current.onReason(worded);
        setBefore({ typed, worded });
      }
    } catch (e) {
      setError(sentenceOf(e));
    } finally {
      setBusy(false);
    }
  };

  const mine = before && before.worded === d.reason;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={busy || d.reason.trim().length < SOMETHING} onClick={() => void word()}>{busy ? 'Writing…' : 'Word it with Claude'}</Button>
        {mine && <Button size="sm" kind="quiet" onClick={() => { onReason(before.typed); setBefore(null); }}>Put my words back</Button>}
      </div>
      <p role="status" className="m-0 text-xs text-pretty text-ink-2">
        {mine ? 'Claude worded this. Read it and check that it is true before you send it.' : 'Type why in your own words, in any language. Claude is sent only the reason, not your name or the days.'}
      </p>
      {error && <p role="alert" className="m-0 text-[13px] text-pretty text-bad">{error}</p>}
    </div>
  );
}
