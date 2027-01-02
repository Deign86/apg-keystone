import { shortDate, fileSize, sentenceOf, type Change, type Ctx, type FileType, type KeptFile, type TerminalState } from '@keystone/core';
import { Button } from '@keystone/ui';
import { useState } from 'react';
import { useKeystone } from './context';
import type { StoredFiles } from './platform';
import type { Outcome } from './store';

// Files kept for a record (docs/adr/0064), as every screen that keeps them picks, opens and removes them.

/** A path of its own for each file kept, so a replacement never overwrites the file the record still names. */
const nonce = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join('');

/** A file picked and read, to be kept once its form is saved. */
export type FileToKeep = { name: string; bytes: Uint8Array };

type Rule<T> = (s: TerminalState, c: Ctx) => Change<T>;

/**
 * Picking a file and keeping it, and opening or removing one kept. A file goes to storage first, then onto the record;
 * if the record refuses it, the file is taken back out, and a file the record no longer names is removed after.
 */
export function useKeptFiles() {
  const { files, stored, kind, run, notify, ctx } = useKeystone();
  const [busy, setBusy] = useState<string | null>(null);

  const pick = async (types: readonly FileType[]): Promise<FileToKeep | null> => {
    try {
      return await files.open([{ name: types.some((t) => t.extension === 'docx') ? 'PDF, Word or picture' : 'PDF or picture', extensions: types.map((t) => t.extension) }]);
    } catch (e) {
      notify(sentenceOf(e), 'error');

      return null;
    }
  };

  /**
   * Keeps a picked file as `make` says, and puts it on the record with `rule`, in place of `before`, which is then
   * removed. What the rule answered, or null when the file could not be kept (said already). `busy` is `what` meanwhile.
   */
  async function keep<T>(what: string, picked: FileToKeep, make: (picked: { name: string; size: number }, nonce: string, ctx: Ctx) => KeptFile, rule: (file: KeptFile) => Rule<T>, before?: KeptFile): Promise<Outcome<T> | null> {
    if (!stored) return null;
    setBusy(what);

    try {
      const file = make({ name: picked.name, size: picked.bytes.length }, nonce(), ctx);

      await stored.put(file.path, picked.bytes, file.type);
      const r = run(rule(file));

      if (!r.ok) await stored.remove(file.path).catch(() => undefined);
      else if (before && before.path !== file.path) await stored.remove(before.path).catch(() => undefined);

      return r;
    } catch (e) {
      notify(sentenceOf(e), 'error');

      return null;
    } finally {
      setBusy(null);
    }
  }

  /** Opens a kept file: in a new tab in a browser, or saved where the person says on the desktop. */
  async function open(file: KeptFile) {
    if (!stored) return;
    // Opened at once, while the tap still counts, so a phone's browser does not block it; filled when the file arrives.
    const tab = kind === 'browser' ? window.open('', '_blank') : null;

    try {
      const bytes = await stored.read(file.path);

      if (tab) {
        tab.location.href = URL.createObjectURL(new Blob([bytes.slice()], { type: file.type }));

        return;
      }

      await files.save(file.name, bytes, [{ name: file.name, extensions: [file.name.split('.').pop() ?? 'pdf'] }]);
    } catch (e) {
      tab?.close();
      notify(sentenceOf(e), 'error');
    }
  }

  /** Takes `dropped` off the record with `rule`, then removes them from storage. */
  async function remove<T>(what: string, dropped: readonly KeptFile[], rule: Rule<T>) {
    if (!run(rule).ok || !stored) return;
    setBusy(what);

    try {
      for (const file of dropped) await stored.remove(file.path);
    } catch (e) {
      notify(sentenceOf(e), 'error');
    }

    setBusy(null);
  }

  return { stored, busy, pick, keep, open, remove };
}

/** The file a form will keep: picking one, and which was picked. */
export function PickFile({ kept, types, label, picked, onPick }: { kept: ReturnType<typeof useKeptFiles>; types: readonly FileType[]; label: string; picked: FileToKeep | null; onPick: (file: FileToKeep) => void }) {
  if (!kept.stored) return <NoStorage stored={kept.stored} />;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" disabled={kept.busy !== null} onClick={() => void kept.pick(types).then((file) => { if (file) onPick(file); })}>{label}</Button>
      <span className="min-w-0 text-[13px] [overflow-wrap:anywhere] text-ink-2">{picked?.name ?? `PDF, ${types.some((t) => t.extension === 'docx') ? 'Word, ' : ''}JPG or PNG, up to 15 MB.`}</span>
    </div>
  );
}

/** A kept file's line: its name, size, who kept it when, and Open. */
export function FileLine({ file, onOpen }: { file: KeptFile; onOpen: () => void }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <button type="button" onClick={onOpen} className="min-w-0 truncate text-left text-[13px] font-semibold text-ink underline decoration-ink-3 underline-offset-2 hover:decoration-ink" aria-label={`Open ${file.name}`}>
        {file.name}
      </button>
      <span className="shrink-0 text-xs text-ink-2 tabular-nums">{fileSize(file.size)} · {shortDate(file.at.slice(0, 10))}{file.by ? ` · ${file.by}` : ''}</span>
    </div>
  );
}

/** Why files cannot be kept here, when they cannot. */
export function NoStorage({ stored }: { stored: StoredFiles | undefined }) {
  if (stored) return null;

  return <p className="m-0 text-xs text-ink-2">Scanned copies are kept in the cloud’s file storage, which this Keystone does not have.</p>;
}
