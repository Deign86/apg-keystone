import { sentenceOf } from '@keystone/core';
import { dataUrlBytes, drawPhoto, openPhoto, type PickedFile, type StoredFiles } from '@keystone/kit';
import { ID, type Photo } from './rules';

// Picked photos of tarps, kept beside the records (docs/adr/0064, 0096).

export const PHOTO_FILES = ['jpg', 'jpeg', 'png', 'webp'];

/** The long side a photo is kept at, in pixels: enough to read a phone number across a street. */
const READABLE = 1600;

/** How many photos are made smaller and sent at once. */
const AT_ONCE = 3;

/** Runs `work` on every item, a few at a time. */
export async function eachOf<T>(items: readonly T[], atOnce: number, work: (item: T) => Promise<void>): Promise<void> {
  const left = [...items];

  await Promise.all(Array.from({ length: atOnce }, async () => {
    for (let item = left.shift(); item !== undefined; item = left.shift()) await work(item);
  }));
}

/** Where a photo is kept: named by what is in it, so the same photo picked twice is one file. */
async function pathOf(bytes: Uint8Array): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.slice()));

  return `${ID}/${Array.from(hash.slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('')}.jpg`;
}

export interface Kept {
  photos: Required<Photo>[];
  /** The photos that could not be kept, each with why. */
  failed: string[];
}

/** Makes each photo smaller and keeps it, but for those kept before (`known`). `onDone` hears how many are through. */
export async function keepPhotos(files: readonly PickedFile[], stored: StoredFiles, known: ReadonlySet<string>, onDone: (n: number) => void = () => {}): Promise<Kept> {
  const kept: Kept = { photos: [], failed: [] };
  let done = 0;

  await eachOf(files, AT_ONCE, async (file) => {
    try {
      const bytes = await file.read();
      const path = await pathOf(bytes);

      if (!known.has(path)) await stored.put(path, dataUrlBytes(drawPhoto(await openPhoto(file.name, bytes), READABLE, 0.8)), 'image/jpeg');
      kept.photos.push({ name: file.name, path });
    } catch (e) {
      kept.failed.push(`${file.name}: ${sentenceOf(e)}`);
    }

    done += 1;
    onDone(done);
  });

  const order = files.map((f) => f.name);

  kept.photos.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));

  return kept;
}
