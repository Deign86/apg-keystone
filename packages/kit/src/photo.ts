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

/** The extensions a file picker offers for a file kept inside a record (`readForRecord`). */
export const KEPT_IN_RECORD = ['jpg', 'jpeg', 'png', 'webp', 'pdf'];

/** The long side a kept photo starts at, in pixels: still sharp enough to read. */
const READABLE = 1600;

/** Bytes as base64, a chunk at a time, so a large file does not overflow the call stack. */
function base64(bytes: Uint8Array): string {
  let text = '';

  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));

  return btoa(text);
}

/**
 * A picked file as a record keeps it inside itself, a data URL: a PDF as it is, a photo as a JPEG, smaller each time until it
 * comes to `most` characters. A record is one document in the cloud, so the rule that keeps it refuses one still too large.
 * Throws when it is neither.
 */
export async function readForRecord(file: { name: string; bytes: Uint8Array }, most: number): Promise<{ name: string; data: string }> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';

  if (ext === 'pdf') return { name: file.name, data: `data:application/pdf;base64,${base64(file.bytes)}` };

  const img = await openPhoto(file.name, file.bytes);
  const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
  let data = drawPhoto(img, READABLE, 0.8);

  for (const [side, quality] of [[1400, 0.7], [1200, 0.6], [1000, 0.55]] as const) {
    if (data.length <= most) break;
    data = drawPhoto(img, side, quality);
  }

  return { name, data };
}
