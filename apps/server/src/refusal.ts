import { HttpsError, type FunctionsErrorCode } from 'firebase-functions/https';

/** A refusal with the sentence to show. The sentence is in `details` too, so Keystone can tell it from Firebase's own words. */
export const refusal = (code: FunctionsErrorCode, sentence: string) => new HttpsError(code, sentence, { sentence });
