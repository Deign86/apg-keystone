import { dataUrlBytes, KEPT_IN_RECORD, readForRecord } from '@keystone/kit';
import type { Receipt } from './rules';

// A picked file as a receipt the request keeps (docs/adr/0050). A request is one document in the cloud, so a phone's
// photo of several megabytes is drawn again as a JPEG until it fits ONE_MOST. A PDF is kept as it is; the rule refuses one
// too large to keep.

/** The extensions the file picker offers. */
export const RECEIPT_EXTENSIONS = KEPT_IN_RECORD;

/** The most one photo may come to, in characters of its data URL. */
const ONE_MOST = 260_000;

/** A picked file as a receipt. Throws when it is neither a PDF nor a photo. */
export const receiptOf = (file: { name: string; bytes: Uint8Array }): Promise<Receipt> => readForRecord(file, ONE_MOST);

/** A kept receipt's file, to save: its bytes. */
export const receiptBytes = (r: Receipt): Uint8Array => dataUrlBytes(r.data);
