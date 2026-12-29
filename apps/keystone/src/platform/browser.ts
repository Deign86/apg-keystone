import type { FileFilter } from '@keystone/core';
import type { Platform, StoredFiles } from '@keystone/kit';

// The browser preview: everything that does not need the desktop works; the rest says so.

const KEY = 'keystone-state';
const NEEDS_DESKTOP = 'This needs the Keystone desktop app.';

const store = {
  get(key: string) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key: string, value: string | null) {
    try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* private mode */ }
  },
};

// Photos in IndexedDB, so they survive reloads of the preview.
function photoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('keystone-photos', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('photos');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function photoOp<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await photoDb();

  return new Promise((resolve, reject) => {
    const req = op(db.transaction('photos', mode).objectStore('photos'));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// Files kept for records (docs/adr/0064), in IndexedDB too, when no cloud keeps them.
function fileDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('keystone-files', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function fileOp<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await fileDb();

  return new Promise((resolve, reject) => {
    const req = op(db.transaction('files', mode).objectStore('files'));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const browserFiles: StoredFiles = {
  where: 'computer',
  put: async (path, bytes, type) => { await fileOp('readwrite', (s) => s.put(new Blob([bytes.slice()], { type }), path)); },
  read: async (path) => {
    const blob = await fileOp<Blob | undefined>('readonly', (s) => s.get(path));

    if (!blob) throw new Error('That file is no longer kept on this computer.');

    return new Uint8Array(await blob.arrayBuffer());
  },
  remove: async (path) => { await fileOp('readwrite', (s) => s.delete(path)); },
};

function pick(filters: FileFilter[], multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = multiple;
    input.accept = filters.flatMap((f) => f.extensions.map((e) => `.${e}`)).join(',');
    input.onchange = () => resolve([...input.files ?? []]);
    input.oncancel = () => resolve([]);
    input.click();
  });
}

const bytesOf = async (file: File) => new Uint8Array(await file.arrayBuffer());

export const browserPlatform: Platform = {
  kind: 'browser',
  platform: 'web',
  loadState: async () => store.get(KEY),
  saveState: async (json) => store.set(KEY, json),
  putPhoto: async (name, bytes) => { await photoOp('readwrite', (s) => s.put(new Blob([bytes.slice()]), name)); },
  storedFiles: browserFiles,
  photoUrl: async (name) => {
    const blob = await photoOp<Blob | undefined>('readonly', (s) => s.get(name)).catch(() => undefined);

    return blob ? URL.createObjectURL(blob) : null;
  },
  saveFile: async (name, bytes) => {
    const url = URL.createObjectURL(new Blob([bytes.slice()]));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    return name;
  },
  openFile: async (filters) => {
    const [file] = await pick(filters);

    return file ? { name: file.name, bytes: await bytesOf(file) } : null;
  },
  openFiles: async (filters) => (await pick(filters, true)).map((file) => ({ name: file.name, read: () => bytesOf(file) })),
  locateApp: async () => null,
  launchApp: async () => { throw new Error(NEEDS_DESKTOP); },
  openUrl: async (url) => { window.open(url, '_blank', 'noopener'); },
};
