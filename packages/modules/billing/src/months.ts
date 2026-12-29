import { addMonths, type ISODate } from '@keystone/core';

// The months a charge's description names ("Virtual office, December 2026"), moved on when the next month's statement is
// filled in (docs/adr/0098).

const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-12-05" → "2026-12". */
export const monthOf = (iso: ISODate) => iso.slice(0, 7);

/** "2026-12", 1 → "2027-01". */
export const monthPlus = (month: string, n: number) => monthOf(addMonths(`${month}-01`, n));

/** How many months from one to another: "2026-11" to "2027-01" is 2. */
export const monthsBetween = (from: string, to: string) => index(to) - index(from);

/** "2027-01" → "January 2027". */
export const monthLabel = (month: string) => `${NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

/** Months counted from year 0, so they add and compare across years. */
const index = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;

const DAY = String.raw`\d{1,2}(?:st|nd|rd|th)?(?!\d)`;

/** A month as it is written, then its days (one, or a range) and its year where they are given. */
const MENTION = new RegExp(
  String.raw`\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b(\.?)`
  + String.raw`(?:(\s+)(${DAY})(?:(\s*(?:-|–|—|to)\s*)(${DAY}))?)?(?:(,?\s*)(\d{4})\b)?`, 'gi');

interface Mention { at: number; text: string; name: string; dot: string; gap: string; day: string; to: string; lastDay: string; comma: string; year: string }

function mentionsIn(line: string): Mention[] {
  return [...line.matchAll(MENTION)].flatMap((m) => {
    const [text, name, dot, gap = '', day = '', to = '', lastDay = '', comma = '', year = ''] = m;

    // A word in small letters is not a month ("may", "march"), nor is "May" alone, in any letters, with no day or year.
    if (name[0] === name[0].toLowerCase() || (/^(may|mar|march)$/i.test(name) && !day && !year)) return [];

    return [{ at: m.index, text, name, dot, gap, day, to, lastDay, comma, year }];
  });
}

const monthNo = (name: string) => NAMES.findIndex((n) => n.slice(0, 3).toLowerCase() === name.slice(0, 3).toLowerCase());

/** The month each mention means: its own year's, or the year of the one after it or before it, or the one nearest the month billed. */
function monthsMeant(mentions: Mention[], billed: number): number[] {
  const meant: (number | undefined)[] = mentions.map((m) => (m.year ? Number(m.year) * 12 + monthNo(m.name) : undefined));

  for (let i = mentions.length - 1; i >= 0; i--) {
    const after = meant[i + 1];

    // "December 15 – January 14, 2027": the December is the last one before it.
    if (meant[i] === undefined && after !== undefined) meant[i] = after - ((after - monthNo(mentions[i].name)) % 12 + 12) % 12;
  }

  return mentions.map((m, i) => {
    const before = meant[i - 1];
    const from = before ?? billed - 6;
    const month = meant[i] ?? from + ((monthNo(m.name) - from) % 12 + 12) % 12;

    meant[i] = month;

    return month;
  });
}

const lastDayOf = (month: number) => new Date(Date.UTC(Math.floor(month / 12), (month % 12) + 1, 0)).getUTCDate();

function ordinal(day: number): string {
  if (day > 10 && day < 14) return 'th';

  return ['th', 'st', 'nd', 'rd'][day % 10] ?? 'th';
}

/** A day in the month moved to: a month's last day stays the last day, and any other keeps its number where it can. */
function dayMoved(written: string, from: number, to: number): string {
  if (!written) return '';
  const day = parseInt(written, 10);
  const moved = day === lastDayOf(from) ? lastDayOf(to) : Math.min(day, lastDayOf(to));

  return `${moved}${/\D/.test(written) ? ordinal(moved) : ''}`;
}

/** The month's name written as the other was: in full or short, in capitals or not. */
function named(like: string, dot: string, month: number): string {
  const full = NAMES[month % 12];
  const short = like.length <= 4 && !NAMES.some((n) => n.toLowerCase() === like.toLowerCase());
  // "May" is both, so it is taken as full unless a dot says it was cut short.
  const name = short ? full.slice(0, 3) : full;

  return `${like === like.toUpperCase() ? name.toUpperCase() : name}${full === 'May' && short ? '' : dot}`;
}

/**
 * The text with the months it names moved `n` on, for a statement that billed `billed`: "Rent, Dec 1-31, 2026" →
 * "Rent, Jan 1-31, 2027". Only a line whose every month is the one billed, or the one before or after it, is moved: a
 * line that names another ("contract dated March 5, 2024") is left as it is, for whoever sends it to read.
 */
export function withMonthsMoved(text: string, billed: string, n: number): string {
  const at = index(billed);

  return text.split('\n').map((line) => {
    const mentions = mentionsIn(line);
    const meant = monthsMeant(mentions, at);

    if (meant.some((m) => Math.abs(m - at) > 1)) return line;

    return mentions.reduceRight((out, m, i) => {
      const to = meant[i] + n;
      const year = m.year && String(Math.floor(to / 12));
      const moved = `${named(m.name, m.dot, to)}${m.gap}${dayMoved(m.day, meant[i], to)}${m.to}${dayMoved(m.lastDay, meant[i], to)}${m.comma}${year}`;

      return out.slice(0, m.at) + moved + out.slice(m.at + m.text.length);
    }, line);
  }).join('\n');
}
