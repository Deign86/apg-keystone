import { Button, EmptyState, Panel } from '@keystone/ui';
import { dataUrlBytes, KEPT_IN_RECORD, readForRecord, useKeystone } from '@keystone/kit';
import { useState } from 'react';
import { sentenceOf } from '@keystone/core';
import { isPdf, ORIGINAL_MOST, type Original } from './rules';

// The original of a letter sent outside Keystone (docs/adr/0103). It is kept inside the letter's own record, not in the
// cloud's file storage, which every member reads: a letter is read only by the people on it, HR and the CEO.

/** Opens an original: in a new tab in a browser, or saved where the person says on the desktop. */
function useOpen() {
  const { files, kind, notify } = useKeystone();

  return async (o: Original) => {
    const bytes = dataUrlBytes(o.data);

    if (kind === 'browser') {
      window.open(URL.createObjectURL(new Blob([bytes.slice()], { type: isPdf(o) ? 'application/pdf' : 'image/jpeg' })), '_blank');

      return;
    }

    try {
      await files.save(o.name, bytes, [{ name: isPdf(o) ? 'PDF' : 'Photo', extensions: [isPdf(o) ? 'pdf' : 'jpg'] }]);
    } catch (e) {
      notify(sentenceOf(e), 'error');
    }
  };
}

/** Picks the original, or takes it off. */
export function PickOriginal({ original, onPick }: { original: Original | undefined; onPick: (o: Original | undefined) => void }) {
  const { files, notify } = useKeystone();
  const [busy, setBusy] = useState(false);

  const pick = async () => {
    setBusy(true);

    try {
      const file = await files.open([{ name: 'PDF or picture', extensions: KEPT_IN_RECORD }]);

      if (file) onPick(await readForRecord(file, ORIGINAL_MOST));
    } catch (e) {
      notify(sentenceOf(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Button onClick={() => void pick()} disabled={busy}>{busy ? 'Reading…' : original ? 'Pick another…' : 'Pick the letter…'}</Button>
      {original && <>
        <span className="min-w-0 truncate text-[13px] text-ink">{original.name}</span>
        <Button kind="quiet" aria-label={`Remove ${original.name}`} onClick={() => onPick(undefined)}>Remove</Button>
      </>}
    </div>
  );
}

/** The original as it was sent: its picture, or a PDF to open. */
export function OriginalView({ no, original }: { no: string; original: Original | undefined }) {
  const open = useOpen();

  if (!original) return <Panel><EmptyState text="The original letter shows here once you pick it." /></Panel>;

  return (
    <Panel as="section" aria-label={`Original of ${no}`} className="flex flex-col gap-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[13px] font-semibold text-ink">{original.name}</span>
        <Button size="sm" onClick={() => void open(original)}>Open original</Button>
      </div>
      {isPdf(original)
        ? <p className="m-0 text-[13px] text-pretty text-ink-2">A PDF, kept as it was sent.</p>
        : <img src={original.data} alt={`Original of ${no}`} className="block w-full rounded-control" />}
    </Panel>
  );
}
