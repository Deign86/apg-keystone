import { useEffect, useRef, useState } from 'react';
import { sentenceOf } from '@keystone/core';
import { useKeystone, type StoredFiles } from '@keystone/kit';
import type { Photo } from './rules';

/** A tarp's photo, read from where it is kept, or a line saying why there is none to see. */
export function Picture({ photo, label }: { photo: Photo; label: string }) {
  const { stored } = useKeystone();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { path } = photo;

  useEffect(() => {
    let live = true;
    let made: string | null = null;

    setUrl(null);
    setError(null);

    if (!path || !stored) return undefined;
    stored.read(path).then((bytes) => {
      if (!live) return;
      made = URL.createObjectURL(new Blob([bytes.slice()], { type: 'image/jpeg' }));
      setUrl(made);
    }, (e: Error) => { if (live) setError(sentenceOf(e)); });

    return () => {
      live = false;

      if (made) URL.revokeObjectURL(made);
    };
  }, [path, stored]);

  if (url) {
    return (
      <a href={url} target="_blank" rel="noreferrer" aria-label={`Open ${label} full size`} className="block">
        <img src={url} alt={label} className="block max-h-80 w-full rounded-control bg-ink/6 object-contain" />
      </a>
    );
  }

  return (
    <p className="m-0 grid min-h-24 place-items-center rounded-control bg-ink/6 px-4 text-center text-[13px] text-pretty text-ink-2">
      {error ?? (path && stored ? 'Opening the photo…' : `${photo.name} is not in Keystone yet. Import it to see it here.`)}
    </p>
  );
}

/** The long side of a photo on a card, in pixels: sharp at twice a card's width. */
const SMALL = 480;

/** The small pictures made so far, by where each photo is kept, so going back to the board opens none of them again. */
const made = new WeakMap<StoredFiles, Map<string, Promise<string>>>();

async function smaller(stored: StoredFiles, path: string): Promise<string> {
  const photo = await createImageBitmap(new Blob([(await stored.read(path)).slice()], { type: 'image/jpeg' }));
  const scale = Math.min(1, SMALL / Math.max(photo.width, photo.height));
  const canvas = document.createElement('canvas');

  canvas.width = Math.round(photo.width * scale);
  canvas.height = Math.round(photo.height * scale);
  canvas.getContext('2d')?.drawImage(photo, 0, 0, canvas.width, canvas.height);
  photo.close();

  return canvas.toDataURL('image/jpeg', 0.75);
}

function smallOf(stored: StoredFiles, path: string): Promise<string> {
  const known = made.get(stored) ?? new Map<string, Promise<string>>();

  made.set(stored, known);
  const picture = known.get(path) ?? smaller(stored, path);

  known.set(path, picture);
  // One that did not open is tried again the next time its card comes into view.
  picture.catch(() => known.delete(path));

  return picture;
}

/** A tarp's photo on its card. Opened once the card is nearly in view: a board holds hundreds. */
export function CardPhoto({ path, label }: { path: string; label: string }) {
  const { stored } = useKeystone();
  const box = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const el = box.current;

    if (!el || !stored || !('IntersectionObserver' in window)) return undefined;
    let live = true;

    const near = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      near.disconnect();
      smallOf(stored, path).then((small) => { if (live) setUrl(small); }, (e: Error) => console.warn(`${label} did not open.`, e));
    }, { rootMargin: '300px' });

    near.observe(el);

    return () => {
      live = false;
      near.disconnect();
    };
  }, [label, path, stored]);

  return (
    <div ref={box} className="h-28 overflow-hidden @max-[900px]:h-44 rounded-t-control bg-ink/6">
      {url && <img src={url} alt={label} draggable={false} className="block size-full object-cover" />}
    </div>
  );
}
