import { addDays, count, isISODate, longDate, shortDate, weekdayOf } from '@keystone/core';

// APG Onboard's rules, brought into Keystone (docs/adr/0064): the days an intern reports, their OJT hours and pace, the
// Google reviews HR asks for before the Certificate of Completion, a requirement's scanned and physical copies, and the
// reminder HR sends. Plain functions of their inputs, so the record's rules (rules.ts) and the screen say the same.

// ---------- work days ----------

/** Days of the week an intern reports. Most work Monday to Friday; some, for example, Saturday to Wednesday. */
export const WORK_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export type WorkDay = (typeof WORK_DAYS)[number];

export const DEFAULT_WORK_DAYS: readonly WorkDay[] = ['mon', 'tue', 'wed', 'thu', 'fri'];

const SHORT: Record<WorkDay, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };

/** The work day of an ISO date. */
const workDayOn = (iso: string): WorkDay => WORK_DAYS[(weekdayOf(iso) + 6) % 7];

const dayFromWord = (word: string): WorkDay | null =>
  ([['mo', 'mon'], ['tu', 'tue'], ['we', 'wed'], ['th', 'thu'], ['fr', 'fri'], ['sa', 'sat'], ['su', 'sun']] as const).find(([w]) => word.startsWith(w))?.[1] ?? null;

/**
 * The days a schedule names, as the spreadsheet and HR write it: "Mon-Fri", "Mon- Friday", "Tues-Saturday",
 * "Sat-Wednesday" (a run goes past Sunday when it has to), "Monday, Wednesday", "MWF" is not read. Monday to Friday when
 * no day can be read.
 */
export function workDaysOf(schedule: string): WorkDay[] {
  const days = (schedule.toLowerCase().match(/[a-z]+/g) ?? []).map(dayFromWord).filter((d): d is WorkDay => d !== null);

  if (!days.length) return [...DEFAULT_WORK_DAYS];

  if (days.length === 2 && /[-–—]|\bto\b/i.test(schedule)) {
    const run: WorkDay[] = [];

    for (let i = WORK_DAYS.indexOf(days[0]); ; i = (i + 1) % 7) {
      run.push(WORK_DAYS[i]);

      if (WORK_DAYS[i] === days[1]) break;
    }

    return WORK_DAYS.filter((d) => run.includes(d));
  }

  return WORK_DAYS.filter((d) => days.includes(d));
}

/** "Mon–Fri", "Sat–Wed", "Every day", or "Mon, Wed, Fri" when the days are not one run. */
export function workDaysText(days: readonly WorkDay[]): string {
  const list = WORK_DAYS.filter((d) => days.includes(d));

  if (!list.length) return '';

  if (list.length === 7) return 'Every day';
  const has = (i: number) => list.includes(WORK_DAYS[((i % 7) + 7) % 7]);
  const starts = WORK_DAYS.flatMap((_, i) => (has(i) && !has(i - 1) ? [i] : []));

  if (starts.length !== 1) return list.map((d) => SHORT[d]).join(', ');
  let end = starts[0];

  while (has(end + 1) && end + 1 < starts[0] + 7) end += 1;

  return end === starts[0] ? SHORT[WORK_DAYS[end]] : `${SHORT[WORK_DAYS[starts[0]]]}–${SHORT[WORK_DAYS[end % 7]]}`;
}

/** Work days from `from` to `to`, both included; 0 when `to` is before `from`. Whole weeks are counted at once. */
export function workDaysBetween(from: string, to: string, days: readonly WorkDay[]): number {
  if (!isISODate(from) || !isISODate(to) || to < from || !days.length) return 0;
  const span = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
  const weeks = Math.floor(span / 7);
  let n = weeks * days.length;

  for (let d = addDays(from, weeks * 7); d <= to; d = addDays(d, 1)) if (days.includes(workDayOn(d))) n += 1;

  return n;
}

/** The day on which `n` more work days will have passed, counting `from` itself if it is one. */
function afterWorkDays(from: string, n: number, days: readonly WorkDay[]): string {
  const weeks = Math.max(0, Math.floor((n - 1) / days.length));
  let left = n - weeks * days.length;

  for (let d = addDays(from, weeks * 7); ; d = addDays(d, 1)) {
    if (days.includes(workDayOn(d))) left -= 1;

    if (left <= 0) return d;
  }
}

// ---------- hours ----------

/** 384 → "384h 00m", 102.5 → "102h 30m": the way the attendance system writes hours. */
export function hoursMinutes(hours: number): string {
  const m = Number.isFinite(hours) ? Math.max(0, Math.round(hours * 60)) : 0;

  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

/** Hours and minutes typed apart, as hours (to the minute). */
export const hoursFrom = (hours: number, minutes: number) => Math.round((Number.isFinite(hours) ? hours : 0) * 60 + (Number.isFinite(minutes) ? minutes : 0)) / 60;

/** A slower pace than this many years of work days says the hours are out of date, not when they will finish. */
const MAX_DAYS_AHEAD = 2600;

export interface HoursInput {
  /** The hours the school requires; 0 when not known. */
  required: number;
  /** The hours rendered so far. */
  rendered: number;
  /** The day the rendered hours were counted up to; '' when not given. */
  asOf: string;
  start: string;
  end: string;
  days: readonly WorkDay[];
}

export interface Progress {
  required: number;
  rendered: number;
  remaining: number;
  /** 0–100 with one decimal, or null without required hours. */
  percent: number | null;
  done: boolean;
  /** Hours a work day needed to finish by the end date; null when there is nothing to work out. */
  perDayNeeded: number | null;
  /** Hours averaged a work day since the start (8 until there are three days to go on); null when not working it out. */
  pace: number | null;
  /** When they will likely finish at that pace; null once done, without required hours or a start date. */
  projected: string;
  /** The end date to show: HR's when set, else the estimate. */
  shownEnd: string;
  endIsEstimate: boolean;
  /** Behind: what is left needs more than eight hours a work day before the end date. */
  behind: boolean;
  /** The day the hours count to, when given and not in the future. */
  asOf: string;
}

/**
 * Where an intern stands on their hours, as of `today`. Hours typed in late (`asOf`) do not make the pace look slow: the
 * work still to do starts the day after they were counted.
 */
export function progressOf(i: HoursInput, today: string): Progress {
  const days = i.days.length ? i.days : DEFAULT_WORK_DAYS;
  const rendered = Math.max(0, i.rendered || 0);
  const required = Math.max(0, i.required || 0);
  const remaining = Math.max(0, required - rendered);
  const percent = required ? Math.min(100, Math.round((rendered / required) * 1000) / 10) : null;
  const done = required > 0 && remaining === 0;
  const start = isISODate(i.start) ? i.start : '';
  const end = isISODate(i.end) ? i.end : '';
  const asOf = isISODate(i.asOf) && i.asOf <= today ? i.asOf : '';
  const next = asOf ? addDays(asOf, 1) : today;
  const lastCounted = asOf || addDays(today, -1);
  const from = start && next < start ? start : next;
  const toWork = end && from <= end ? workDaysBetween(from, end, days) : 0;
  const perDayNeeded = !done && required && toWork ? remaining / toWork : null;
  let pace: number | null = null;
  let projected = '';

  if (start && required && !done) {
    const elapsed = lastCounted >= start ? workDaysBetween(start, lastCounted, days) : 0;

    pace = elapsed >= 3 && rendered > 0 ? Math.min(8, rendered / elapsed) : 8;
    projected = afterWorkDays(from, Math.min(MAX_DAYS_AHEAD, Math.max(1, Math.ceil(remaining / pace))), days);
  }

  const behind = !done && required > 0 && !!end && (end < today ? true : perDayNeeded !== null && perDayNeeded > 8);

  return { required, rendered, remaining, percent, done, perDayNeeded, pace, projected, shownEnd: end || projected, endIsEstimate: !end && !!projected, behind, asOf };
}

/** "Dec 3, 2026", or "Dec 3, 2026 (est.)" for an estimate; '' when there is none. */
export const shownEndText = (p: Pick<Progress, 'shownEnd' | 'endIsEstimate'>) => (p.shownEnd ? `${shortDate(p.shownEnd)}${p.endIsEstimate ? ' (est.)' : ''}` : '');

// ---------- requirements: the scanned copy and the physical copy ----------

/**
 * Each requirement has two copies: the scanned one, kept as a file, and the signed paper, filed in the HR cabinet on
 * the day it came in. N/A means HR marked it not needed for this intern.
 */
export type CopyStatus = 'complete' | 'needs-paper' | 'needs-scan' | 'missing' | 'not-needed';

export const COPY_STATUS_LABEL: Record<CopyStatus, string> = {
  complete: 'Complete', 'needs-paper': 'Physical copy pending', 'needs-scan': 'Scanned copy pending', missing: 'Not submitted', 'not-needed': 'Not needed',
};

/**
 * A requirement's status from its paper's date (or N/A) and whether a scan is kept. `scanAsked` is false for an intern
 * whose OJT is over: the batches before Keystone handed in paper only, so the paper alone completes it.
 */
export function copyStatus(paper: string, hasScan: boolean, scanAsked: boolean): CopyStatus {
  if (paper === 'N/A') return 'not-needed';
  const filed = !!paper.trim();

  if (filed && (hasScan || !scanAsked)) return 'complete';

  if (filed) return 'needs-scan';

  return hasScan ? 'needs-paper' : 'missing';
}

// ---------- Google reviews before the Certificate of Completion ----------

/** A place HR asks interns to review on Google Maps. */
export interface ReviewPlace {
  id: string;
  name: string;
  /** Its Google Maps page, which the intern opens to post the review; '' when not given. */
  url: string;
}

export const REVIEW_STATUSES = ['sent', 'verified', 'not-found', 'waived'] as const;

export type ReviewStatus = 'none' | (typeof REVIEW_STATUSES)[number];

export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = { none: 'Not sent', sent: 'To check', verified: 'Verified', 'not-found': 'Not found', waived: 'Waived' };

/** The most places HR asks for. */
export const MAX_REVIEW_PLACES = 5;

/** The step opens once an intern has rendered this much of their required hours. */
export const REVIEWS_OPEN_PERCENT = 90;

/**
 * Google's own addresses only: its short links, and google.com or a country's Google, plain or under www. or maps.
 * "google.example.ph" is somebody else's site.
 */
const GOOGLE_HOST = /^(maps\.app\.goo\.gl|goo\.gl|g\.co|g\.page|share\.google|(?:(?:www|maps)\.)?google\.(?:com|[a-z]{2}|com\.[a-z]{2}|co\.[a-z]{2}))$/;

/** The link as it is kept, when it is a Google Maps link; otherwise null. HR opens these, so nothing else is taken. */
export function googleMapsLink(text: string): string | null {
  const typed = text.trim();

  if (!typed || typed.length > 600 || /\s/.test(typed)) return null;
  let url: URL;

  try {
    url = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`);
  } catch {
    return null;
  }

  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();

  if (!GOOGLE_HOST.test(host) || (host === 'goo.gl' && !url.pathname.startsWith('/maps/'))) return null;

  if (/^(?:www\.)?google\./.test(host) && !/^\/(maps|local)(\/|$)/.test(url.pathname)) return null;

  if (url.pathname === '/' && !url.search) return null;
  url.protocol = 'https:';
  url.hash = '';

  // A short link is the same review with or without what a phone's Share adds ("?g_st=ic").
  if (host === 'maps.app.goo.gl') url.search = '';

  return url.toString();
}

export interface ReviewsSummary {
  /** The rule holds for this intern: there are places, and no certificate was issued before it. */
  asked: boolean;
  /** Asked, and nothing holds the certificate back: every place verified or waived. */
  cleared: boolean;
  /** Asked, and the step is open for the intern: 90% of the hours, opened early by HR, or begun. */
  open: boolean;
  done: number;
  total: number;
  /** Sent and waiting for HR to check. */
  toCheck: number;
}

/** Where an intern stands on the Google reviews. */
export function reviewsSummary(input: { places: readonly ReviewPlace[]; certified: boolean; percent: number | null; finished: boolean; early: boolean; statusOf: (id: string) => ReviewStatus }): ReviewsSummary {
  const asked = input.places.length > 0 && !input.certified;
  const statuses = input.places.map((p) => input.statusOf(p.id));
  const done = statuses.filter((s) => s === 'verified' || s === 'waived').length;
  const begun = statuses.some((s) => s === 'sent' || s === 'verified' || s === 'not-found');
  const byHours = input.percent !== null ? input.percent >= REVIEWS_OPEN_PERCENT : input.finished;

  return {
    asked, cleared: !asked || done === statuses.length, open: asked && (input.early || begun || byHours), done, total: statuses.length,
    toCheck: asked ? statuses.filter((s) => s === 'sent').length : 0,
  };
}

/** Why a Certificate of Completion, or Completed, waits: said the same way everywhere. */
export const reviewsHold = (name: string, s: Pick<ReviewsSummary, 'done' | 'total'>) =>
  `${name}’s Google reviews are not all verified yet (${s.done} of ${s.total}). Check them on the OJT tab first.`;

// ---------- the reminder ----------

export interface ReminderInput {
  firstName: string;
  /** What is still owed, one line each: "Medical certificate: scanned copy and physical copy". */
  owed: string[];
  /** Details still empty that the intern can give: "mobile number". */
  details: string[];
  /** Places whose review the intern can send now. */
  reviews: string[];
  /** The intern's own link, when one is open, and the day it stops. */
  link?: { url: string; until: string };
}

/** A ready-to-send message saying what is still missing. HR can edit it before sending it. */
export function reminderMessage(r: ReminderInput): string {
  const name = r.firstName.trim() || 'there';

  if (!r.owed.length && !r.details.length && !r.reviews.length) return `Hi ${name}! This is APG HR. Thank you, we have all your internship requirements.`;
  const lines = [`Hi ${name}! This is APG HR. To complete your internship requirements, we still need:`, ...r.owed.map((x) => `• ${x}`)];

  if (r.details.length) lines.push(`• Your details: ${r.details.join(', ')}`);

  if (r.reviews.length) lines.push(`• Google ${r.reviews.length === 1 ? 'review' : 'reviews'} (the link and a screenshot): ${r.reviews.join(', ')}`);
  lines.push('');
  const upload = r.owed.some((x) => /scanned copy|soft copy/.test(x)) || r.details.length > 0 || r.reviews.length > 0;

  if (r.link && upload) {
    lines.push(`Please send them here: ${r.link.url}`);
    lines.push(`(This private link works until ${longDate(r.link.until)}. Please don’t share it.)`);
  }

  if (r.owed.some((x) => x.includes('physical copy'))) lines.push('Please also hand the physical copies to the HR office.');
  lines.push('Thank you!');

  return lines.join('\n');
}

/** "2 of 5 verified". */
export const reviewsText = (s: Pick<ReviewsSummary, 'done' | 'total'>) => `${s.done} of ${count(s.total, 'review')} verified`;
