import type { ISODate } from './dates';
import type { JsonValue } from './schema';
import { isJsonObject, jsonNumber, jsonObjects, jsonText, type JsonObject } from './state';

// What the interns' apps (APG Onboard, Daily Progress and Certify, docs/adr/0087) share with the rest of Keystone, read
// live from the cloud: names and counts, never a paper, an intern's hours or a reason. Each app writes its own list;
// Keystone writes none of it, and keeps none of it in the records.

/** An intern as Onboard names them: `id` is the number of their record there. */
export interface InternNamed {
  id: number;
  /** "APG-2026-102", or "" while they have none. */
  idNo: string;
  name: string;
}

/** An intern something waits for. */
export interface InternWaiting extends InternNamed {
  /** Papers they sent since HR last opened their record. */
  papers: number;
  /** Google reviews and changed answers for HR to check. */
  checks: number;
  /** Their Certificate of Completion can be made. */
  certificate: boolean;
}

export interface InternsShared {
  /** Onboard's: for whoever opens it, and nobody else. */
  onboard?: { waiting: InternWaiting[]; current: InternNamed[] };
  /** Daily Progress's: how many interns are in on `date`, of how many. */
  progress?: { date: ISODate; present: number; of: number };
}

const named = (r: JsonObject): InternNamed => ({ id: jsonNumber(r.id), idNo: jsonText(r.employeeId), name: jsonText(r.fullName) });
const whole = (v: JsonValue | undefined) => Math.max(0, Math.trunc(jsonNumber(v)));

/** Onboard's list as the cloud holds it, or undefined while there is none. */
export function onboardSharedFrom(v: JsonValue | undefined): InternsShared['onboard'] {
  if (!isJsonObject(v)) return undefined;

  return {
    current: jsonObjects(v.current).map(named).filter((i) => i.id && i.name),
    waiting: jsonObjects(v.waiting).map((r) => ({ ...named(r), papers: whole(r.papers), checks: whole(r.checks), certificate: r.certificate === true })).filter((i) => i.id && i.name),
  };
}

/** Daily Progress's count as the cloud holds it, or undefined while there is none. */
export function progressSharedFrom(v: JsonValue | undefined): InternsShared['progress'] {
  return isJsonObject(v) && jsonText(v.date) ? { date: jsonText(v.date), present: whole(v.present), of: whole(v.of) } : undefined;
}

/** Opens one of the interns' apps, which are pages beside Keystone's own on the same sign-in: `SERVICES.internApps`. */
export interface InternApps {
  /** Leaves Keystone for the page at `at`, as the apps write their addresses: "/onboard/interns/3", "/certify". */
  open(at: string): void;
}
