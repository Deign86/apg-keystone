import { useEffect, useState } from 'react';
import { sentenceOf } from '@keystone/core';
import { useKeystone } from '@keystone/kit';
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
