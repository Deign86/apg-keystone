import { dataUrlBytes, drawPhoto, openPhoto } from '@keystone/kit';
import type { Receipt } from './rules';

// A picked file as a receipt the request keeps (docs/adr/0050). A request is one document in the cloud, so a phone's
// photo of several megabytes is drawn again as a JPEG no longer than READABLE on its long side, still sharp enough to
// read, and smaller each time until it fits ONE_MOST. A PDF is kept as it is; the rule refuses one too large to keep.

/** The extensions the file picker offers. */
export const RECEIPT_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'pdf'];

/** The long side of a receipt's photo, in pixels, and the most one photo may come to, in characters of its data URL. */
const READABLE = 1600;
const ONE_MOST = 260_000;

/** Bytes as base64, a chunk at a time, so a large file does not overflow the call stack. */
function base64(bytes: Uint8Array): string {
  let text = '';

  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));

  return btoa(text);
}

/** A picked file as a receipt: a PDF as it is, a photo as a JPEG small enough to keep. Throws when it is neither. */
export async function receiptOf(file: { name: string; bytes: Uint8Array }): Promise<Receipt> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';

  if (ext === 'pdf') return { name: file.name, data: `data:application/pdf;base64,${base64(file.bytes)}` };

  const img = await openPhoto(file.name, file.bytes);
  const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
  let data = drawPhoto(img, READABLE, 0.8);

  for (const [side, quality] of [[1400, 0.7], [1200, 0.6], [1000, 0.55]] as const) {
    if (data.length <= ONE_MOST) break;
    data = drawPhoto(img, side, quality);
  }

  return { name, data };
}

/** A kept receipt's file, to save: its bytes. */
export const receiptBytes = (r: Receipt): Uint8Array => dataUrlBytes(r.data);
