// A picked photo drawn again as a smaller JPEG, for a record or file that keeps it.

/** A picture's bytes, ready to draw. Throws the sentence to show when they are no picture this browser reads. */
export function openPhoto(name: string, bytes: Uint8Array): Promise<HTMLImageElement> {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
  const url = URL.createObjectURL(new Blob([bytes.slice()], { type }));

  return new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };

    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('It could not be read as a photo.')); };

    img.src = url;
  });
}

/** The photo drawn on white at `side` pixels at most on its long side, as a JPEG data URL. */
export function drawPhoto(img: HTMLImageElement, side: number, quality: number): string {
  const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const g = canvas.getContext('2d');

  if (!g) throw new Error('This browser cannot draw the photo.');
  // A transparent PNG would turn black as a JPEG.
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(img, 0, 0, canvas.width, canvas.height);

  return canvas.toDataURL('image/jpeg', quality);
}

/** A data URL's bytes, to keep or save as a file. */
export function dataUrlBytes(url: string): Uint8Array {
  const text = atob(url.slice(url.indexOf(',') + 1));

  return Uint8Array.from(text, (c) => c.charCodeAt(0));
}
