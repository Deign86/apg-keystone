import type { KeptFile } from './schema';
import { KeystoneError, type Ctx } from './state';

// A file a part keeps for a record (docs/adr/0064): a scanned paper, a signed contract. The bytes are with the platform's
// stored files; the record keeps where, what and by whom.

export type FileType = { extension: string; type: string };

/** The most one kept file may be, as storage.rules hold it. */
const MAX_FILE_BYTES = 15 * 1024 * 1024;

/** A scanned paper: a PDF or a picture. */
export const SCAN_FILES: readonly FileType[] = [
  { extension: 'pdf', type: 'application/pdf' }, { extension: 'jpg', type: 'image/jpeg' }, { extension: 'jpeg', type: 'image/jpeg' }, { extension: 'png', type: 'image/png' },
];

/** A document: a scan, or a Word file. */
export const DOCUMENT_FILES: readonly FileType[] = [
  ...SCAN_FILES, { extension: 'doc', type: 'application/msword' }, { extension: 'docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
];

/**
 * A picked file as it will be kept, or the sentence why it cannot be: its type from its name, at most 15 MB. `path` is
 * where it goes, without its extension; make it new each time, so a replacement never overwrites the file it replaces
 * before the record moves to it.
 */
export function keptFile(path: string, picked: { name: string; size: number }, types: readonly FileType[], ctx: Ctx): KeptFile {
  const extension = picked.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';
  const type = types.find((t) => t.extension === extension)?.type;

  if (!type) throw new KeystoneError(types.some((t) => t.extension === 'docx') ? 'Choose a PDF, Word file, JPG or PNG.' : 'Choose a PDF, JPG or PNG.');

  if (picked.size > MAX_FILE_BYTES) throw new KeystoneError(`${picked.name} is larger than 15 MB. Scan it at a lower resolution, or as a PDF.`);

  if (!picked.size) throw new KeystoneError(`${picked.name} is empty.`);

  return { path: `${path}.${extension}`, name: picked.name.slice(-120), type, size: picked.size, at: ctx.now().toISOString(), by: ctx.who?.name ?? '' };
}

/** "1.2 MB", "84 KB". */
export const fileSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
