import { Button, EmptyState, Field, FieldMarks, Panel, ScreenHeader, SettingRow, TextInput, useConfirm, type Refusal } from '@keystone/ui';
import { sentenceOf, SERVICES, type ClaudeKey, type ClaudeKeyKept } from '@keystone/core';
import { useKeystone, useModuleApp, type ModuleDef } from '@keystone/kit';
import { Bot } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CLOUD_ONLY, CONSOLE, ID, keptLine, keyRemoved, keySaved, LINE, NO_SIGN_IN, TAG } from './rules';

/** The key in place, and putting in another. */
function KeyPanel({ desk }: { desk: ClaudeKey }) {
  const { run, notify } = useKeystone();
  const confirm = useConfirm();
  // Undefined until it is read, which is not the same as none.
  const [kept, setKept] = useState<ClaudeKeyKept | null | undefined>(undefined);
  const [unread, setUnread] = useState<string | null>(null);
  const [key, setKey] = useState('');
  const [error, setError] = useState<Refusal | null>(null);
  const [busy, setBusy] = useState(false);

  const read = useCallback(async () => {
    setUnread(null);

    try {
      setKept(await desk.kept());
    } catch (e) {
      setUnread(sentenceOf(e));
    }
  }, [desk]);

  useEffect(() => { void read(); }, [read]);

  const save = async (e: FormEvent) => {
    e.preventDefault();

    if (busy) return;

    if (!key.trim()) return setError({ error: 'Paste the key first.', fields: ['key'] });
    setError(null);
    setBusy(true);

    try {
      const now = await desk.save(key.trim());

      setKept(now);
      setUnread(null);
      setKey('');
      run((s, c) => keySaved(s, now, c));
    } catch (err) {
      // Said once, by the button: what went wrong may not be the key's fault.
      setError({ error: sentenceOf(err) });
    } finally {
      setBusy(false);
    }
  };

  const remove = () => confirm({
    title: 'Remove the key?', body: 'Nobody can draft a text until there is another. To stop the key itself, delete it in the Claude Console too.', confirm: 'Remove key', danger: true,
    onConfirm: async () => {
      try {
        await desk.remove();
        setKept(null);
        run((s, c) => keyRemoved(s, c));
      } catch (e) {
        notify(sentenceOf(e), 'error');
      }
    },
  });

  return (
    <Panel>
      {unread ? <SettingRow title="Key in use" line={<span role="alert" className="text-bad">{unread}</span>} action={<Button onClick={() => void read()}>Try again</Button>} />
        : <SettingRow title="Key in use" line={kept === undefined ? 'Looking…' : keptLine(kept)} action={kept && <Button onClick={remove}>Remove…</Button>} />}
      <SettingRow title={kept ? 'Another key' : 'Put in a key'} line="Keystone asks Claude once with it, and keeps it if that works. Nobody can read it back here, so keep no other copy.">
        <form noValidate aria-label="Claude API key" className="flex flex-col gap-4" onSubmit={(e) => void save(e)}>
          <FieldMarks refusal={error}>
            <Field name="key" label="Key" hint="It starts with sk-ant-.">
              <TextInput type="password" autoComplete="off" readOnly={busy} value={key} onChange={setKey} />
            </Field>
          </FieldMarks>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {error && !error.fields && <p role="alert" className="m-0 mr-auto max-w-[48ch] text-[13px] text-pretty text-bad">{error.error}</p>}
            <Button kind="primary" type="submit" disabled={busy}>{busy ? 'Asking Claude…' : 'Save key'}</Button>
          </div>
        </form>
      </SettingRow>
      <SettingRow title="Where to get one" line="In the Claude Console, under API keys. Set its scope to one workspace, or Anthropic refuses it. Anthropic bills the company for what is drafted, and a monthly limit is set there too.">
        <a href={CONSOLE} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center text-[13px] text-gold-bright underline underline-offset-2 hover:text-ink pointer-coarse:min-h-11">Open the Claude Console</a>
      </SettingRow>
    </Panel>
  );
}

function ClaudeKeyScreen() {
  const desk = useModuleApp().service(SERVICES.claudeKey);

  return (
    <>
      <ScreenHeader title="Claude API Key" line={desk ? LINE : NO_SIGN_IN} />
      {desk ? <KeyPanel desk={desk} /> : <Panel><EmptyState text={CLOUD_ONLY} /></Panel>}
    </>
  );
}

export const claudeKeyModule: ModuleDef = {
  id: ID,
  title: 'Claude API Key',
  blurb: 'The key Keystone drafts texts with.',
  order: 93.7,
  opensTo: 'admins',
  settings: 'admin',
  icon: Bot,
  logTags: { [TAG]: 'Claude' },
  Screen: ClaudeKeyScreen,
};
