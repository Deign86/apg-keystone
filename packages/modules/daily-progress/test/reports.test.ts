import { describe, expect, it } from 'vitest';
import { refusalOf } from '@keystone/kit/testing';
import { emptyState, type Ctx, type TerminalState } from '@keystone/core';
import { convertBulletsToParagraph, formatTasksAsBullets, generateWholeWeekSummary, loggedTask } from '../src/narrative';
import { compileTurnover } from '../src/turnover';
import { asWord, progressWord, schoolWord, turnoverWord } from '../src/documents';
import {
  addPeople, addTask, dayOf, editSchoolDay, editSchoolWeek, loggedPeople, nextRowId, peopleOf, saveTurnover, savedTurnover, schoolFile, schoolFromLogs,
  reportOf, reportPeriod, schoolParagraphs, schoolReport, schoolWeekFromLogs, setCount, toggleCheck, turnoverDraftOf, turnoverFromLogs, turnoverFromLogsAgain, workweekOf,
  type Task,
} from '../src/rules';

// The weekly school report and the turnover document (docs/adr/0066). Their words are the APG Daily Progress Report
// app's: each expected text below is what that app's own code wrote for the same tasks, kept exactly (a differential
// test). The rules around them (what is kept as edited, and what is read from the logs) are Keystone's.

const ctx: Ctx = { now: () => new Date(2026, 10, 6, 10, 0), who: { uid: 'hr-1', name: 'Jean Ramos', role: 'staff' } };
const bea = { who: 'Bea Santos', idNo: 'APG-2026-088' };
const KEY = 'APG-2026-088';
const WEEK = { from: '2026-11-02', to: '2026-11-06' };

const task = (t: Partial<Task>): Task => ({ id: 'x', who: 'Bea Santos', task: '', time: '', listings: 0, inquiries: 0, status: 'Completed', checklist: [], ...t });

/** Bea's Monday and Tuesday, as logged on the Day tab. */
function beaWeek(): TerminalState {
  let s = addPeople(emptyState(), '2026-11-02', [bea], ctx).state;
  const monday = (date: string) => peopleOf(dayOf(s, date))[0];
  s = setCount(s, '2026-11-02', monday('2026-11-02').tasks[0].id, 'listings', 3).state;
  s = setCount(s, '2026-11-02', monday('2026-11-02').tasks[0].id, 'inquiries', 1).state;
  const posting = addTask(s, '2026-11-02', KEY, 'Posting\nMakati, 1,110 Gil Puyat Avenue\nTaguig, 70 Rizal Dr.');
  s = toggleCheck(posting.state, '2026-11-02', posting.record.id, 0).state;
  s = addPeople(s, '2026-11-03', [bea], ctx).state;
  s = setCount(s, '2026-11-03', monday('2026-11-03').tasks[0].id, 'listings', 1).state;
  s = addTask(s, '2026-11-03', KEY, 'update the client tracker in google sheets').state;
  s = addTask(s, '2026-11-03', KEY, 'Edited the marketing video in capcut for the fb page').state;

  return s;
}

const MONDAY = '• Look for listing and inquiries (3 listings, 1 inquiry)\n• Posting\n  - Makati, 1,110 Gil Puyat Avenue\n  - Taguig, 70 Rizal Dr.';
const TUESDAY = '• Look for listing and inquiries (1 listing)\n• update the client tracker in google sheets\n• Edited the marketing video in capcut for the fb page';

describe('the words, as the Daily Progress Report app wrote them', () => {
  it('writes a day as bullets, a checklist under its task and the counts beside it', () => {
    const tasks = [
      task({ task: 'Look for listing and inquiries', listings: 3, inquiries: 1 }),
      task({ task: 'Posting', checklist: [{ text: 'Makati, 1,110 Gil Puyat Avenue', done: true }, { text: 'Taguig, 70 Rizal Dr.', done: false }] }),
    ];

    expect(formatTasksAsBullets(tasks.map((t) => loggedTask(t, '2026-11-02')))).toBe(MONDAY);
  });

  it('writes a day’s bullets as one formal paragraph', () => {
    expect(convertBulletsToParagraph(MONDAY, 0)).toBe('I searched for property listings and monitored client inquiries, successfully recording 3 listings and 1 inquiry, and created and published social media property postings across various online platforms.');
    expect(convertBulletsToParagraph(TUESDAY, 1)).toBe('Throughout the workday, I searched for property listings and monitored client inquiries, successfully recording 1 listing, and updated the client tracker in Google Sheets. Furthermore, I edited the marketing video in CapCut for the Facebook Page.');
  });

  it('writes a week in one paragraph', () => {
    const week = [
      loggedTask(task({ task: 'Look for listing and inquiries', listings: 3, inquiries: 1 }), '2026-11-02'),
      loggedTask(task({ task: 'Posting', checklist: [{ text: 'Makati, 1,110 Gil Puyat Avenue', done: true }, { text: 'Taguig, 70 Rizal Dr.', done: false }] }), '2026-11-02'),
      loggedTask(task({ task: 'Look for listing and inquiries', listings: 1 }), '2026-11-03'),
      loggedTask(task({ task: 'update the client tracker in google sheets' }), '2026-11-03'),
      loggedTask(task({ task: 'Edited the marketing video in capcut for the fb page' }), '2026-11-03'),
    ];

    expect(generateWholeWeekSummary(week, 'November 2, 2026 – November 6, 2026')).toBe('During the week of November 2, 2026 – November 6, 2026, I searched for property listings and monitored client inquiries, successfully recording a total of 4 property listings and 1 client inquiry, and created and published social media property postings across various online platforms. In addition, I updated the client tracker in Google Sheets and edited the marketing video in CapCut for the Facebook Page. Overall, these weekly accomplishments contributed to ongoing real estate marketing operations, client coordination, and administrative support.');
  });

  it('works a turnover out of the logs: the routine work left out, the rest as job tasks, and a role read from them', () => {
    const logs = [
      ['2026-11-02', 'Updated the company website listings page'], ['2026-11-03', 'Fixed the website contact form'],
      ['2026-11-04', 'Designed social media posts in Canva for the Facebook page'], ['2026-11-05', 'Prepared the DTR summary for HR'],
      ['2026-11-06', 'Look for listing and inquiries'], ['2026-11-06', 'Built the inventory tracker spreadsheet for the office supplies'],
    ].map(([date, words]) => loggedTask(task({ task: words, listings: words.startsWith('Look') ? 2 : 0 }), date));

    const c = compileTurnover(logs, '');

    expect(c).toEqual({
      role: 'IT Associate',
      rows: [
        { id: 'row-1', jobTask: 'Developing, revising, and maintaining company websites.', turnoverTo: '' },
        { id: 'row-2', jobTask: 'Checking, verifying, and computing intern and employee daily time records (DTR).', turnoverTo: '' },
        { id: 'row-3', jobTask: 'Designed social media posts in Canva for the Facebook page.', turnoverTo: '' },
        { id: 'row-4', jobTask: 'Built the inventory tracker spreadsheet for the office supplies.', turnoverTo: '' },
      ],
      totalLogsScanned: 6, qualifyingLogsCount: 5, dateRangeLabel: 'Nov 2, 2026 – Nov 6, 2026',
    });
    expect(compileTurnover(logs, 'Marketing intern').role).toBe('Marketing intern');
  });
});

describe('the weekly school report', () => {
  it('reads each weekday of the week from the logs, and the week in one paragraph', () => {
    const r = schoolReport(beaWeek(), KEY, WEEK.from, WEEK.to);

    expect(r).toMatchObject({ who: 'Bea Santos', period: 'November 2, 2026 – November 6, 2026', listings: 4, inquiries: 1, summaryEdited: false });
    expect(r.days.map((d) => [d.date, d.day, d.edited])).toEqual([
      ['2026-11-02', 'Monday', false], ['2026-11-03', 'Tuesday', false], ['2026-11-04', 'Wednesday', false], ['2026-11-05', 'Thursday', false], ['2026-11-06', 'Friday', false],
    ]);
    expect(r.days[0].text).toBe(MONDAY);
    expect(r.days[1].text).toBe(TUESDAY);
    expect(r.days[2].text).toBe('');
    expect(r.summary).toMatch(/^During the week of November 2, 2026 – November 6, 2026, I searched for property listings/);
    expect(workweekOf('2026-11-05')).toEqual(WEEK);
    expect(schoolFile(r)).toBe('Bea Santos weekly report November 2, 2026 to November 6, 2026.pdf');
  });

  it('skips the weekend, and reads one day as one date', () => {
    expect(schoolReport(beaWeek(), KEY, '2026-10-30', '2026-11-02').days.map((d) => d.day)).toEqual(['Friday', 'Monday']);
    expect(schoolReport(beaWeek(), KEY, '2026-11-03', '2026-11-03').period).toBe('November 3, 2026');
  });

  it('keeps a day and the week as typed, quietly, until put back from the logs', () => {
    let s = editSchoolDay(beaWeek(), KEY, '2026-11-04', 'Attended the orientation on property law.').state;
    s = editSchoolWeek(s, KEY, WEEK.from, WEEK.to, 'A good week.').state;
    const r = schoolReport(s, KEY, WEEK.from, WEEK.to);

    expect(editSchoolDay(s, KEY, '2026-11-04', 'x').message).toBe('');
    expect(r.days[2]).toMatchObject({ text: 'Attended the orientation on property law.', edited: true });
    expect(r).toMatchObject({ summary: 'A good week.', summaryEdited: true });
    // Another week, or another intern, is its own.
    expect(schoolReport(s, KEY, '2026-11-02', '2026-11-05').summaryEdited).toBe(false);

    const back = schoolFromLogs(s, KEY, WEEK.from, WEEK.to);

    expect(schoolReport(back.state, KEY, WEEK.from, WEEK.to).days.every((d) => !d.edited)).toBe(true);
    expect(schoolReport(schoolWeekFromLogs(s, KEY, WEEK.from, WEEK.to).state, KEY, WEEK.from, WEEK.to).summaryEdited).toBe(false);
  });

  it('writes the days with words as paragraphs, and refuses a week with nothing logged', () => {
    const r = schoolParagraphs(beaWeek(), KEY, WEEK.from, WEEK.to);
    const days = schoolReport(r.state, KEY, WEEK.from, WEEK.to).days;

    expect(r.message).toBe('2 days written as paragraphs.');
    expect(days[0].text).toBe(convertBulletsToParagraph(MONDAY, 0));
    expect(days[1].text).toBe(convertBulletsToParagraph(TUESDAY, 1));
    expect(days[2]).toMatchObject({ text: '', edited: false });
    expect(refusalOf(() => schoolParagraphs(beaWeek(), KEY, '2026-11-09', '2026-11-13'))?.error).toBe('Nothing is logged for these days to write as paragraphs.');
    expect(refusalOf(() => schoolParagraphs(beaWeek(), KEY, WEEK.to, WEEK.from))).toEqual({ error: 'The last day comes before the first.', fields: ['to'] });
  });
});

describe('the turnover document', () => {
  /** Bea's logs, with work worth handing over. */
  function beaLogs(): TerminalState {
    let s = addPeople(emptyState(), '2026-11-02', [bea], ctx).state;
    s = addTask(s, '2026-11-02', KEY, 'Updated the company website listings page').state;
    s = addPeople(s, '2026-11-05', [bea], ctx).state;

    return addTask(s, '2026-11-05', KEY, 'Prepared the DTR summary for HR').state;
  }

  it('is worked out from the logs until one is saved', () => {
    const s = beaLogs();
    const fromLogs = turnoverFromLogs(s, KEY);

    expect(loggedPeople(s)).toEqual([{ key: KEY, ...bea }]);
    expect(fromLogs).toMatchObject({ fullName: 'Bea Santos', logs: 4, kept: 2, period: 'Nov 2, 2026 – Nov 5, 2026' });
    expect(fromLogs.rows.map((r) => r.jobTask)).toEqual([
      'Developing, revising, and maintaining company websites.',
      'Checking, verifying, and computing intern and employee daily time records (DTR).',
    ]);
    expect(turnoverDraftOf(s, KEY, 'IT Intern').role).toBe('IT Intern');
    expect(savedTurnover(s, KEY)).toBeUndefined();
  });

  it('saves the turnover as edited, a blank row dropped, and logs who saved it', () => {
    const s = beaLogs();
    const d = turnoverDraftOf(s, KEY);

    const r = saveTurnover(s, KEY, {
      ...d, role: ' IT Associate ',
      rows: [{ ...d.rows[0], jobTask: 'Maintaining the **company website**.', turnoverTo: 'Gio Sy' }, { id: nextRowId(d.rows), jobTask: '  ', turnoverTo: '' }],
    }, ctx);

    expect(r.record).toEqual({ fullName: 'Bea Santos', role: 'IT Associate', rows: [{ id: 'row-1', jobTask: 'Maintaining the **company website**.', turnoverTo: 'Gio Sy' }], at: ctx.now().toISOString(), by: 'Jean Ramos' });
    expect(r.state.log[0]).toMatchObject({ mod: 'DPR', text: 'Bea Santos\'s turnover saved.', by: 'Jean Ramos' });
    expect(turnoverDraftOf(r.state, KEY).rows).toHaveLength(1);
    expect(nextRowId(d.rows)).toBe('row-3');

    const again = turnoverFromLogsAgain(r.state, KEY);

    expect(savedTurnover(again.state, KEY)).toBeUndefined();
    expect(again.record.rows).toHaveLength(2);
  });

  it('refuses a turnover with no name or no job task', () => {
    const s = beaLogs();

    expect(refusalOf(() => saveTurnover(s, KEY, { fullName: ' ', role: '', rows: turnoverDraftOf(s, KEY).rows }, ctx))).toEqual({ error: 'Enter the intern’s name as it prints.', fields: ['fullName'] });
    expect(refusalOf(() => saveTurnover(s, KEY, { fullName: 'Bea Santos', role: '', rows: [{ id: 'row-1', jobTask: '', turnoverTo: 'Gio Sy' }] }, ctx))).toEqual({ error: 'List at least one job task to hand over.', fields: ['rows'] });
  });
});

describe('as Word documents', () => {
  const company = { name: 'Alpha Premier Group of Companies', address: 'Sample Tower, Pasig City' };

  it('lays the school report out as its paper: the facts, each day or the week, and the signature lines', () => {
    const r = schoolReport(beaWeek(), KEY, WEEK.from, WEEK.to);
    const daily = schoolWord(r, false, company);

    expect(daily.blocks.map((b) => b.kind)).toEqual(['title', 'facts', 'table', 'signatures']);
    expect(daily.blocks[1]).toEqual({ kind: 'facts', rows: [['Intern', 'Bea Santos'], ['Period covered', 'November 2, 2026 – November 6, 2026'], ['Listings', '4 listings'], ['Inquiries', '1 inquiry']] });
    expect(daily.blocks[2]).toMatchObject({ head: ['Date', 'Day', 'Activities'] });
    expect(daily.blocks[2].kind === 'table' && daily.blocks[2].rows.map((row) => row.map((cell) => cell.map((run) => run.text).join('')))).toEqual([
      ['November 2, 2026', 'Monday', MONDAY], ['November 3, 2026', 'Tuesday', TUESDAY], ['November 4, 2026', 'Wednesday', 'No recorded activities.'],
      ['November 5, 2026', 'Thursday', 'No recorded activities.'], ['November 6, 2026', 'Friday', 'No recorded activities.'],
    ]);
    expect(schoolWord(r, true, company).blocks[2]).toMatchObject({ head: ['Week', 'Weekly accomplishment summary'], rows: [[[{ text: r.period }], [{ text: r.summary }]]] });
    expect(asWord(schoolFile(r))).toBe('Bea Santos weekly report November 2, 2026 to November 6, 2026.docx');
  });

  it('lays the progress report out as its paper: each day under its heading, each intern named once over their tasks', () => {
    const doc = progressWord(reportOf(beaWeek(), reportPeriod('2026-11-02', 'week')), company);
    const text = (cell: { text: string }[]) => cell.map((r) => r.text).join('');

    expect(doc.blocks.map((b) => (b.kind === 'heading' || b.kind === 'centred' || b.kind === 'title' ? `${b.kind}: ${b.text}` : b.kind))).toEqual([
      'title: Daily Progress Report', 'centred: Nov 2–6, 2026', 'centred: 5 tasks', 'heading: Monday, Nov 2, 2026', 'table', 'heading: Tuesday, Nov 3, 2026', 'table',
    ]);
    expect(doc.blocks[4].kind === 'table' && doc.blocks[4].rows.map((row) => row.map(text))).toEqual([
      ['Bea Santos', 'Look for listing and inquiries\n3 listings · 1 inquiry', '—', 'In progress'],
      ['', 'Posting\n[x] Makati, 1,110 Gil Puyat Avenue\n[ ] Taguig, 70 Rizal Dr.', '—', 'In progress'],
    ]);
    expect(progressWord(reportOf(beaWeek(), reportPeriod('2026-12-01', 'day')), company).blocks.at(-1)).toEqual({ kind: 'paragraph', runs: [{ text: 'Nothing was logged for Tuesday, Dec 1, 2026.' }] });
  });

  it('lays the turnover out as its paper, a blank row left out and the double-asterisk words bold', () => {
    const doc = turnoverWord({ fullName: 'Bea Santos', role: 'IT Associate', rows: [{ id: 'row-1', jobTask: 'Keeping the **website** up.', turnoverTo: 'Gio Sy' }, { id: 'row-2', jobTask: ' ', turnoverTo: '' }] }, company);

    expect(doc.blocks).toEqual([
      { kind: 'title', text: 'Intern Turnover Document' },
      { kind: 'centred', text: 'Bea Santos', bold: true },
      { kind: 'centred', text: 'IT Associate' },
      { kind: 'table', head: ['Job tasks', 'Turnover'], widths: [1, 1], centre: [1], rows: [[[{ text: 'Keeping the ' }, { text: 'website', bold: true }, { text: ' up.' }], [{ text: 'Gio Sy' }]]] },
    ]);
  });
});
