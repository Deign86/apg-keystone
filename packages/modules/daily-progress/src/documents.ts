import { count, DASH, type Company } from '@keystone/core';
import { boldRuns, plain, type WordCell, type WordDocument } from '@keystone/kit';
import { dayLabel, fullDate, type Report, type SchoolReport, type TurnoverDraft } from './rules';

// The progress report, the weekly school report and the turnover document as Word documents (docs/adr/0068), laid out
// as their papers are, for whoever wants to change them after they leave Keystone.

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

/** A task as the progress report writes it: the task, the listings and inquiries it found, then its checklist. */
function taskCell(t: Report['days'][number]['people'][number]['tasks'][number]): WordCell {
  return [
    { text: t.task, bold: true },
    ...(t.listings > 0 || t.inquiries > 0 ? [{ text: `\n${count(t.listings, 'listing')} · ${count(t.inquiries, 'inquiry', 'inquiries')}` }] : []),
    ...t.checklist.map((c) => ({ text: `\n${c.done ? '[x]' : '[ ]'} ${c.text}` })),
  ];
}

/** The progress report: each day under its heading, every intern's tasks with their time and status. */
export function progressWord(r: Report, company: Pick<Company, 'name' | 'address'>): WordDocument {
  return {
    company,
    blocks: [
      { kind: 'title', text: 'Daily Progress Report' },
      { kind: 'centred', text: r.period.label, bold: true },
      { kind: 'centred', text: count(r.tasks, 'task') },
      ...(r.days.length ? [] : [{ kind: 'paragraph' as const, runs: plain(`Nothing was logged for ${r.period.label}.`) }]),
      ...r.days.flatMap((d) => [
        { kind: 'heading' as const, text: dayLabel(d.date) },
        {
          kind: 'table' as const, head: ['Intern', 'Task', 'Time', 'Status'], widths: [1.6, 4, 1.4, 1.2],
          rows: d.people.flatMap((p) => p.tasks.map((t, i) => [plain(i === 0 ? p.who : ''), taskCell(t), plain(t.time || DASH), plain(t.status)])),
        },
      ]),
    ],
  };
}
