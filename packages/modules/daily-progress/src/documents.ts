import { count, type Company } from '@keystone/core';
import { boldRuns, plain, type WordDocument } from '@keystone/kit';
import { fullDate, type SchoolReport, type TurnoverDraft } from './rules';

// The weekly school report and the turnover document as Word documents (docs/adr/0068), laid out as their papers are,
// for a school or a supervisor who wants to change them after they leave Keystone.

const NO_SCHOOL_ACTIVITIES = 'No recorded activities.';

export function schoolWord(r: SchoolReport, weekly: boolean, company: Pick<Company, 'name' | 'address'>): WordDocument {
  return {
    company,
    blocks: [
      { kind: 'title', text: 'Weekly Internship Accomplishment Report' },
      { kind: 'facts', rows: [['Intern', r.who], ['Period covered', r.period], ['Listings', count(r.listings, 'listing')], ['Inquiries', count(r.inquiries, 'inquiry', 'inquiries')]] },
      weekly
        ? { kind: 'table', head: ['Week', 'Weekly accomplishment summary'], widths: [1.4, 5], rows: [[plain(r.period), plain(r.summary.trim() || 'No recorded activities for the selected period.')]] }
        : { kind: 'table', head: ['Date', 'Day', 'Activities'], widths: [1.5, 1.1, 5], rows: r.days.map((d) => [plain(fullDate(d.date)), plain(d.day), plain(d.text.trim() || NO_SCHOOL_ACTIVITIES)]) },
      { kind: 'signatures', names: [[r.who, 'Prepared by (student intern)'], ['', 'Immediate supervisor · Noted and verified by']] },
    ],
  };
}

export function turnoverWord(t: TurnoverDraft, company: Pick<Company, 'name' | 'address'>): WordDocument {
  return {
    company,
    blocks: [
      { kind: 'title', text: 'Intern Turnover Document' },
      { kind: 'centred', text: t.fullName, bold: true },
      { kind: 'centred', text: t.role },
      { kind: 'table', head: ['Job tasks', 'Turnover'], widths: [1, 1], centre: [1], rows: t.rows.flatMap((row) => (row.jobTask.trim() ? [[boldRuns(row.jobTask), plain(row.turnoverTo)]] : [])) },
    ],
  };
}

/** The Word file's name: the PDF's, as a .docx. */
export const asWord = (pdfName: string) => pdfName.replace(/\.pdf$/, '.docx');
