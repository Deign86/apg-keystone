import { describe, expect, it } from 'vitest';
import { refusalOf } from '@keystone/kit/testing';
import { withModuleData, type Ctx, type TerminalState } from '@keystone/core';
import {
  attendanceCsv, boardOf, clearDay, clock12, dataOf, daysOf, duration, employeeAttendance, hasCard, missingTimeOuts, narrowed, removeCard, removeHoliday,
  remarksOf, saveDay, saveHoliday, setCard, tally, tapCard, timeIn, timekeepingFigure, timekeepingFinding, timekeepingStat, timeOut, type TimeDay,
} from '../src/rules';
import { sampleState } from '@keystone/core/sample';

/** A moment in Manila (vitest pins TZ): month is 1-based here. */
const at = (y: number, m: number, d: number, h = 9, min = 0): Ctx => ({ now: () => new Date(y, m - 1, d, h, min) });
const state = () => sampleState();
const CARD = { via: 'Card' } as const;

/** The sample data with these days recorded. */
function withDays(days: Partial<TimeDay>[], s: TerminalState = state()) {
  return withModuleData(s, 'timekeeping', {
    days: days.map((d) => ({ emp: 'E-001', date: '', in: '', out: '', ot: 0, note: '', ...d })),
    holidays: [],
  });
}

describe('clocking in and out', () => {
  it('times an employee in and out at the current minute', () => {
    const r = timeIn(state(), 'E-002', CARD, at(2026, 11, 2, 7, 52));
    expect(r.message).toBe('Angelica S. Bautista timed in at 7:52 AM.');
    expect(r.state.log[0]).toEqual({ when: '2026-11-02 07:52', mod: 'DTR', text: 'Angelica S. Bautista timed in at 7:52 AM.' });

    const out = timeOut(r.state, 'E-002', CARD, at(2026, 11, 2, 17, 3));
    expect(out.message).toBe('Angelica S. Bautista timed out at 5:03 PM.');
    expect(dataOf(out.state).days).toEqual([{ emp: 'E-002', date: '2026-11-02', in: '07:52', out: '17:03', ot: 0, note: '', via: 'Card' }]);
  });

  it('says when the weekly grace covers a late arrival, and when it does not', () => {
    const first = timeIn(state(), 'E-001', CARD, at(2026, 11, 2, 8, 12));
    expect(first.message).toBe('Juan Miguel P. Reyes timed in at 8:12 AM, within this week\'s grace.');
    const late = timeIn(first.state, 'E-001', CARD, at(2026, 11, 3, 8, 5));
    expect(late.message).toBe('Juan Miguel P. Reyes timed in at 8:05 AM, 5 min late.');
  });

  it('refuses a second time-in, a time-out before a time-in, and anyone not an employee', () => {
    const s = timeIn(state(), 'E-001', CARD, at(2026, 11, 2, 8)).state;
    expect(refusalOf(() => timeIn(s, 'E-001', CARD, at(2026, 11, 2, 8, 30)))).toEqual({ error: 'Juan Miguel P. Reyes already timed in at 8:00 AM.', fields: [] });
    expect(refusalOf(() => timeOut(state(), 'E-001', CARD, at(2026, 11, 2, 17)))).toEqual({ error: 'Juan Miguel P. Reyes has not timed in today.', fields: [] });
    expect(refusalOf(() => timeIn(state(), 'V-001', CARD, at(2026, 11, 2)))).toEqual({ error: 'Pick an employee from the directory.', fields: ['emp'] });
  });
});

describe('the weekly grace', () => {
  it('excuses the first arrival up to 15 minutes late each week, and counts the rest from 8:00', () => {
    const s = withDays([
      { date: '2026-11-02', in: '08:20', out: '17:00' }, // 20 minutes: more than the grace, so late, and the grace is kept
      { date: '2026-11-03', in: '08:15', out: '17:00' }, // the grace
      { date: '2026-11-04', in: '08:01', out: '17:00' }, // grace already used this week
      { date: '2026-11-05', in: '07:59', out: '17:00' },
      { date: '2026-11-09', in: '08:09', out: '17:00' }, // a new week, a new grace
    ]);

    const days = daysOf(s, 'E-001', '2026-11-02', '2026-11-09', at(2026, 11, 10));

    expect(days.map((d) => [d.date, d.status, d.late])).toEqual([
      ['2026-11-02', 'Late', 20], ['2026-11-03', 'Grace', 0], ['2026-11-04', 'Late', 1], ['2026-11-05', 'On time', 0],
      ['2026-11-06', 'Absent', 0], ['2026-11-07', 'Rest day', 0], ['2026-11-08', 'Rest day', 0], ['2026-11-09', 'Grace', 0],
    ]);
  });

  it('counts the week from Monday, so a grace used before a cut-off starts is spent', () => {
    const s = withDays([{ date: '2026-09-29', in: '08:10', out: '17:00' }, { date: '2026-10-01', in: '08:10', out: '17:00' }]);
    const [oct1] = daysOf(s, 'E-001', '2026-10-01', '2026-10-01', at(2026, 10, 2));
    expect([oct1.status, oct1.late]).toEqual(['Late', 10]);
  });
});

describe('what a day counts as', () => {
  const day = (d: Partial<TimeDay>) => daysOf(withDays([{ date: '2026-11-02', ...d }]), 'E-001', '2026-11-02', '2026-11-02', at(2026, 11, 3))[0];

  it('a morning or an afternoon only is a half day, and an afternoon is never late', () => {
    expect(day({ in: '12:30', out: '17:00' })).toMatchObject({ status: 'Half day', late: 0, lateHours: 0, undertimeHours: 4 });
    // Late as well as gone by noon: the hour late is charged, and the hours after it that were not worked.
    expect(day({ in: '08:40', out: '12:05' })).toMatchObject({ status: 'Half day', late: 40, lateHours: 1, undertimeHours: 4 });
  });

  it('leaving before 5:00 PM is undertime; a day with no time-out is flagged', () => {
    expect(day({ in: '07:55', out: '16:30' })).toMatchObject({ status: 'On time', undertimeHours: 1 });
    expect(day({ in: '07:55' })).toMatchObject({ status: 'No time-out', open: true, undertimeHours: 0 });
    expect(missingTimeOuts(withDays([{ date: '2026-11-02', in: '07:55' }]), at(2026, 11, 3)).map((d) => d.date)).toEqual(['2026-11-02']);
  });
});

describe('the tally payroll prices', () => {
  it('counts the HR sheet\'s Oct 1–15, 2026 cut-off: 11 standard days, 9 worked, one of them a special holiday', () => {
    const worked = ['2026-10-01', '2026-10-02', '2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09', '2026-10-12', '2026-10-13'];
    let s = withDays(worked.map((date) => ({ date, in: '07:58', out: '17:02' })));
    s = saveHoliday(s, { date: '2026-10-09', name: 'Company foundation day', kind: 'Special' }, at(2026, 10, 1)).state;

    expect(tally(s, 'E-001', '2026-10-01', '2026-10-15', at(2026, 10, 16))).toEqual({
      scheduled: 11, worked: 9, halfDays: 0, absent: 2, regularHolidaysOff: 0, specialHolidaysWorked: 1,
      regularHolidaysWorked: 0, shortMinutes: 0, overtimeHours: 0, dayMinutes: 480, lateMinutes: 0, halfDayMinutes: 0,
      notes: [
        { date: '2026-10-14', kind: 'Absent', minutes: 480, text: 'No time in' }, { date: '2026-10-15', kind: 'Absent', minutes: 480, text: 'No time in' },
      ],
    });
  });

  it('pays a regular holiday not worked instead of marking it absent, and adds up late, undertime and overtime', () => {
    let s = withDays([
      { date: '2026-11-02', in: '08:30', out: '16:45', ot: 0 },
      { date: '2026-11-03', in: '08:00', out: '20:00', ot: 2 },
      { date: '2026-11-07', in: '09:00', out: '13:00', ot: 4 }, // a Saturday: overtime only
    ]);

    s = saveHoliday(s, { date: '2026-11-04', name: 'Example holiday', kind: 'Regular' }, at(2026, 11, 1)).state;
    const t = tally(s, 'E-001', '2026-11-02', '2026-11-08', at(2026, 11, 9));

    expect(t).toMatchObject({ scheduled: 5, worked: 2, absent: 2, regularHolidaysOff: 1, shortMinutes: 60 + 60, lateMinutes: 60, overtimeHours: 6 });
  });

  it('does not count days that have not come yet as absences', () => {
    expect(tally(state(), 'E-001', '2026-11-01', '2026-11-15', at(2026, 11, 3, 9))).toMatchObject({ scheduled: 10, worked: 0, absent: 1 });
  });
});

describe('corrections and holidays', () => {
  const ctx = at(2026, 11, 2, 10);

  it('saves a forgotten time-out with approved overtime, and clears a day', () => {
    const s = withDays([{ date: '2026-10-30', in: '08:00' }]);
    const r = saveDay(s, { emp: 'E-001', date: '2026-10-30', in: '08:00', out: '19:00', ot: '2', note: 'Month-end close' }, ctx);
    expect(r.message).toBe('Oct 30, 2026 saved for Juan Miguel P. Reyes.');
    expect(r.state.log[0].text).toBe('Oct 30, 2026 for Juan Miguel P. Reyes corrected: in 8:00 AM, out 7:00 PM, 2 hr overtime.');
    expect(missingTimeOuts(r.state, ctx)).toEqual([]);

    const cleared = saveDay(r.state, { emp: 'E-001', date: '2026-10-30', in: '', out: '', ot: '', note: '' }, ctx);
    expect(daysOf(cleared.state, 'E-001', '2026-10-30', '2026-10-30', ctx)[0]).toMatchObject({ status: 'Absent', record: undefined });
  });

  it('refuses times that cannot be right', () => {
    const d = { emp: 'E-001', date: '2026-10-30', in: '08:00', out: '', ot: '', note: '' };
    expect(refusalOf(() => saveDay(state(), { ...d, date: '2026-11-03' }, ctx))).toEqual({ error: 'Nov 3, 2026 has not come yet.', fields: ['date'] });
    expect(refusalOf(() => saveDay(state(), { ...d, in: '8am' }, ctx))).toEqual({ error: 'Enter the time in as hours and minutes, like 08:00.', fields: ['in'] });
    expect(refusalOf(() => saveDay(state(), { ...d, out: '07:00' }, ctx))).toEqual({ error: 'The time out must be after the time in.', fields: ['out'] });
    expect(refusalOf(() => saveDay(state(), { ...d, in: '', out: '17:00' }, ctx))).toEqual({ error: 'Enter the time in as well as the time out.', fields: ['in'] });
    expect(refusalOf(() => saveDay(state(), { ...d, ot: '-1' }, ctx))).toEqual({ error: 'Enter overtime as hours, from 0 to 16.', fields: ['ot'] });
    expect(refusalOf(() => saveDay(state(), { ...d, out: '5 PM' }, ctx))).toEqual({ error: 'Enter the time out as hours and minutes, like 17:00.', fields: ['out'] });
    expect(refusalOf(() => saveDay(state(), { ...d, date: 'Oct 30' }, ctx))).toEqual({ error: 'Enter the date to correct.', fields: ['date'] });
    expect(refusalOf(() => saveDay(state(), { ...d, in: '', note: '' }, ctx))).toEqual({ error: 'Juan Miguel P. Reyes has nothing recorded on Oct 30, 2026.', fields: [] });
  });

  it('adds and removes holidays', () => {
    const r = saveHoliday(state(), { date: '2026-11-30', name: 'Bonifacio Day', kind: 'Regular' }, ctx);
    expect(r.message).toBe('Nov 30, 2026 set as a regular holiday: Bonifacio Day.');
    expect(dataOf(removeHoliday(r.state, '2026-11-30', ctx).state).holidays).toEqual([]);
    expect(refusalOf(() => saveHoliday(state(), { date: '2026-11-30', name: ' ', kind: 'Regular' }, ctx))).toEqual({ error: 'Enter the holiday\'s name.', fields: ['name'] });
    expect(refusalOf(() => saveHoliday(state(), { date: '', name: 'Bonifacio Day', kind: 'Regular' }, ctx))).toEqual({ error: 'Enter the holiday\'s date.', fields: ['date'] });
  });

  it('reads only what it can trust from the saved data', () => {
    const s = withModuleData(state(), 'timekeeping', { days: [{ emp: 'E-001', date: 'yesterday' }, 'junk', { emp: 'E-002', date: '2026-11-02', in: '08:00', ot: -3 }], holidays: 'none' });
    expect(dataOf(s)).toEqual({ days: [{ emp: 'E-002', date: '2026-11-02', in: '08:00', out: '', ot: 0, note: '' }], holidays: [], cards: [] });
  });
});

describe('what timekeeping contributes', () => {
  it('says who is in today and flags a missing time-out', () => {
    const ctx = at(2026, 11, 2, 10);
    let s = timeIn(state(), 'E-001', CARD, at(2026, 11, 2, 8, 40)).state;
    s = timeIn(s, 'E-002', CARD, at(2026, 11, 2, 7, 55)).state;

    expect(boardOf(s, ctx).map((r) => r.day.status)).toEqual(['Late', 'On time', 'Not in yet', 'Not in yet']);
    expect(timekeepingStat(s, ctx)).toEqual(['In today', '2 of 4']);
    expect(timekeepingFigure(s, ctx)).toEqual({ label: 'Employees in today', value: '2 of 4', caption: '1 late' });
    expect(timekeepingFinding(s, ctx)).toBeNull();
    expect(timekeepingFinding(s, at(2026, 11, 3))).toEqual({ priority: 8, text: 'Juan Miguel P. Reyes did not time out on Nov 2, 2026. 1 other day also has no time-out.' });
  });

  it('writes times the way people read them', () => {
    expect([clock12('00:05'), clock12('12:00'), clock12('17:30'), clock12('')]).toEqual(['12:05 AM', '12:00 PM', '5:30 PM', '—']);
    expect([duration(5), duration(60), duration(75), duration(0)]).toEqual(['5 min', '1 hr', '1 hr 15 min', '0 min']);
  });
});

// ---------- edges and regressions: where day-counting rules break ----------

/** One employee's days, keyed by date, with the given holidays. */
function scenario(days: Record<string, [string, string, number?]>, holidays: { date: string; name: string; kind: 'Regular' | 'Special' }[] = []) {
  return withModuleData(state(), 'timekeeping', {
    days: Object.entries(days).map(([date, [tin, tout, ot]]) => ({ emp: 'E-001', date, in: tin, out: tout, ot: ot ?? 0, note: '' })),
    holidays,
  });
}

const statusOf = (s: TerminalState, date: string, now = at(2027, 2, 1)) => {
  const [d] = daysOf(s, 'E-001', date, date, now);

  return [d.status, d.late, d.undertimeHours];
};

describe('the weekly grace, at its edges', () => {
  it('covers 15 minutes late but not 16', () => {
    expect(statusOf(scenario({ '2026-11-02': ['08:15', '17:00'] }), '2026-11-02')).toEqual(['Grace', 0, 0]);
    expect(statusOf(scenario({ '2026-11-02': ['08:16', '17:00'] }), '2026-11-02')).toEqual(['Late', 16, 0]);
    expect(statusOf(scenario({ '2026-11-02': ['08:00', '17:00'] }), '2026-11-02')).toEqual(['On time', 0, 0]);
  });

  it('is not spent by an arrival too late for it, by a half day, or by a rest day', () => {
    const s = scenario({
      '2026-11-02': ['09:30', '17:00'], // 90 minutes: late, grace kept
      '2026-11-03': ['12:10', '17:00'], // a half day: never late, grace kept
      '2026-11-07': ['08:10', '12:00'], // Saturday: not a working day, grace kept
      '2026-11-04': ['08:07', '17:00'], // the grace
      '2026-11-05': ['08:07', '17:00'], // late
    });

    expect(daysOf(s, 'E-001', '2026-11-02', '2026-11-07', at(2026, 11, 9)).map((d) => [d.date, d.status, d.late])).toEqual([
      ['2026-11-02', 'Late', 90], ['2026-11-03', 'Half day', 0], ['2026-11-04', 'Grace', 0], ['2026-11-05', 'Late', 7],
      ['2026-11-06', 'Absent', 0], ['2026-11-07', 'Rest day', 0],
    ]);
  });

  it('applies on a holiday worked like any other day', () => {
    const s = scenario({ '2026-11-30': ['08:05', '17:00'], '2026-12-01': ['08:05', '17:00'] }, [{ date: '2026-11-30', name: 'Bonifacio Day', kind: 'Regular' }]);

    expect(daysOf(s, 'E-001', '2026-11-30', '2026-12-01', at(2026, 12, 2)).map((d) => d.status)).toEqual(['Grace', 'Late']);
  });

  it('runs Monday to Sunday across a month end and a year end', () => {
    // Mon Dec 28, 2026 to Sun Jan 3, 2027 is one week; Mon Jan 4 starts the next.
    const s = scenario({ '2026-12-29': ['08:05', '17:00'], '2027-01-01': ['08:05', '17:00'], '2027-01-04': ['08:05', '17:00'] });

    expect(daysOf(s, 'E-001', '2026-12-28', '2027-01-04', at(2027, 1, 5)).filter((d) => d.record).map((d) => [d.date, d.status]))
      .toEqual([['2026-12-29', 'Grace'], ['2027-01-01', 'Late'], ['2027-01-04', 'Grace']]);
  });

  it('gives the same answer for a day whether its week is read from Monday or from the cut-off', () => {
    const s = scenario({ '2026-10-13': ['08:05', '17:00'], '2026-10-16': ['08:05', '17:00'] });

    expect(statusOf(s, '2026-10-16')).toEqual(['Late', 5, 0]);
    expect(daysOf(s, 'E-001', '2026-10-12', '2026-10-31', at(2026, 11, 2)).find((d) => d.date === '2026-10-16')?.status).toBe('Late');
  });
});

describe('half days and undertime, at their edges', () => {
  it('counts an arrival from 12:00 as a half day, and 11:59 as very late', () => {
    expect(statusOf(scenario({ '2026-11-02': ['11:59', '17:00'] }), '2026-11-02')).toEqual(['Late', 239, 0]);
    expect(statusOf(scenario({ '2026-11-02': ['12:00', '17:00'] }), '2026-11-02')).toEqual(['Half day', 0, 4]);
  });

  it('counts leaving by 1:00 PM as a half day, and 1:01 PM as undertime', () => {
    expect(statusOf(scenario({ '2026-11-02': ['08:00', '13:00'] }), '2026-11-02')).toEqual(['Half day', 0, 4]);
    expect(statusOf(scenario({ '2026-11-02': ['08:00', '13:01'] }), '2026-11-02')).toEqual(['On time', 0, 4]);
    expect(statusOf(scenario({ '2026-11-02': ['08:00', '16:59'] }), '2026-11-02')).toEqual(['On time', 0, 1]);
    expect(statusOf(scenario({ '2026-11-02': ['08:00', '23:00'] }), '2026-11-02')).toEqual(['On time', 0, 0]);
  });

  it('adds late and undertime on the same day', () => {
    expect(statusOf(scenario({ '2026-11-02': ['08:40', '16:00'] }), '2026-11-02')).toEqual(['Late', 40, 1]);
  });
});

describe('the regression cut-off', () => {
  // Juan, Oct 16–31, 2026: every kind of day once. Payroll's engine prices exactly this tally in test/pay.test.ts
  // (packages/modules/payroll), and the app and end-to-end suites walk the same days.
  const s = scenario({
    '2026-10-16': ['07:58', '17:00'], // on time
    '2026-10-19': ['08:12', '17:00'], // the week's grace
    '2026-10-20': ['08:05', '17:00'], // late 5 minutes, an hour charged
    '2026-10-21': ['08:00', '19:00', 2], // two hours approved overtime
    '2026-10-22': ['12:30', '17:00'], // half day
    // Oct 23: absent
    '2026-10-26': ['07:50', '16:30'], // 30 minutes short, an hour charged
    '2026-10-27': ['08:20', '17:00'], // late 20, too late for the grace, an hour charged
    '2026-10-28': ['08:10', '17:00'], // the week's grace
    '2026-10-29': ['08:00', '17:00'], // a special holiday, worked
    // Oct 30: a regular holiday, not worked
  }, [{ date: '2026-10-29', name: 'Special day', kind: 'Special' }, { date: '2026-10-30', name: 'Regular day', kind: 'Regular' }]);

  it('counts every kind of day', () => {
    expect(tally(s, 'E-001', '2026-10-16', '2026-10-31', at(2026, 11, 2))).toEqual({
      scheduled: 11, worked: 9, halfDays: 1, absent: 1, regularHolidaysOff: 1, specialHolidaysWorked: 1,
      regularHolidaysWorked: 0, shortMinutes: 180, overtimeHours: 2, dayMinutes: 480, lateMinutes: 120, halfDayMinutes: 240,
      notes: expect.any(Array),
    });
    expect(tally(s, 'E-001', '2026-10-16', '2026-10-31', at(2026, 11, 2)).notes?.map((n) => [n.date, n.kind, n.minutes, n.text])).toEqual([
      ['2026-10-19', 'Grace', 0, 'This week\'s 15-minute grace: in 8:12 AM, out 5:00 PM'],
      ['2026-10-20', 'Late', 60, '1 hour charged: in 8:05 AM, out 5:00 PM'],
      ['2026-10-22', 'Half day', 240, '4 hours short: in 12:30 PM, out 5:00 PM'],
      ['2026-10-23', 'Absent', 480, 'No time in'],
      ['2026-10-26', 'Undertime', 60, '1 hour short: in 7:50 AM, out 4:30 PM'],
      ['2026-10-27', 'Late', 60, '1 hour charged: in 8:20 AM, out 5:00 PM'],
      ['2026-10-28', 'Grace', 0, 'This week\'s 15-minute grace: in 8:10 AM, out 5:00 PM'],
    ]);
  });

  it('gives the same tally through the service it publishes', () => {
    expect(employeeAttendance.tally(s, 'E-001', '2026-10-16', '2026-10-31', at(2026, 11, 2))).toEqual(tally(s, 'E-001', '2026-10-16', '2026-10-31', at(2026, 11, 2)));
  });

  it('counts only the days asked for, and nobody else\'s', () => {
    expect(tally(s, 'E-002', '2026-10-16', '2026-10-31', at(2026, 11, 2))).toMatchObject({ worked: 0, absent: 9, regularHolidaysOff: 1 }); // neither holiday is an absence
    expect(tally(s, 'E-001', '2026-10-16', '2026-10-16', at(2026, 11, 2))).toMatchObject({ scheduled: 1, worked: 1, shortMinutes: 0 });
  });
});

// ---------- what employees share with interns: Alpha Premier Attendance's policy with the weekly grace ----------

describe('the attendance app\'s day, as its engine counts it (docs/payroll-policy.md, V3_WEEKLY_GRACE)', () => {
  /** Hours late and hours short on a Monday, with the week's grace spent or not. */
  const cost = (tin: string, tout: string, graceSpent: boolean) => {
    const before: Record<string, [string, string]> = graceSpent ? { '2026-11-02': ['08:05', '17:00'] } : {};
    const [d] = daysOf(scenario({ ...before, '2026-11-03': [tin, tout] }), 'E-001', '2026-11-03', '2026-11-03', at(2026, 11, 4));

    return [d.lateHours, d.undertimeHours];
  };

  it.each([
    // Its own worked examples: an 08:01 arrival charged one hour, with undertime measured from 9:00.
    ['08:01', '17:00', [1, 0]], ['08:01', '16:59', [1, 1]], ['08:01', '16:00', [1, 1]], ['08:01', '15:59', [1, 2]], ['08:01', '15:01', [1, 2]], ['08:01', '15:00', [1, 2]],
    ['09:00', '17:00', [1, 0]], ['09:01', '17:00', [2, 0]], ['09:30', '16:30', [2, 1]], ['12:00', '17:00', [0, 4]], ['13:30', '17:00', [0, 5]], ['08:00', '12:00', [0, 4]],
    // Staying late, or coming in after hours, earns nothing by itself.
    ['08:00', '19:30', [0, 0]], ['17:30', '19:30', [0, 8]],
  ] as const)('in %s, out %s with the grace spent', (tin, tout, expected) => {
    expect(cost(tin, tout, true)).toEqual(expected);
  });

  it('charges nothing late within the grace, and counts undertime from 8:00', () => {
    expect(cost('08:15', '17:00', false)).toEqual([0, 0]);
    expect(cost('08:15', '16:30', false)).toEqual([0, 1]);
    expect(cost('08:16', '17:00', false)).toEqual([1, 0]);
  });

  it('never charges more than the day, nor anyone for a minute twice', () => {
    for (let tin = 6 * 60; tin < 18 * 60; tin += 7) {
      for (let tout = tin + 1; tout < 21 * 60; tout += 13) {
        const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; // taste-skill-ignore: a clock time
        const [late, short] = cost(clock(tin), clock(tout), true);
        const lunch = Math.max(0, Math.min(tout, 780) - Math.max(tin, 720));
        const paid = Math.max(0, Math.min(tout, 1020) - Math.max(tin, 480) - lunch);

        expect(late + short).toBeLessThanOrEqual(8);
        // Charged at least what was missed, and less than two started hours more.
        expect((late + short) * 60).toBeGreaterThanOrEqual(480 - paid);
        expect((late + short) * 60).toBeLessThan(480 - paid + 120);
      }
    }
  });

  it('does not pay a day never timed out until HR adds the time out', () => {
    const s = scenario({ '2026-11-02': ['08:00', ''] });

    expect(tally(s, 'E-001', '2026-11-02', '2026-11-02', at(2026, 11, 2, 15))).toMatchObject({ worked: 0, absent: 0 });
    expect(tally(s, 'E-001', '2026-11-02', '2026-11-02', at(2026, 11, 3))).toMatchObject({ worked: 0, absent: 1, notes: [{ kind: 'No time-out', minutes: 480 }] });
  });
});

describe('ID cards', () => {
  const ctx = at(2026, 11, 2, 8, 12);
  const withCard = () => setCard(state(), 'E-001', ' 04a1 b2c3 ', ctx).state;

  it('times an employee in on the first tap and out on the next, however the reader writes the number', () => {
    const tin = tapCard(withCard(), '04A1B2C3', ctx);

    expect(tin.message).toBe('Juan Miguel P. Reyes timed in at 8:12 AM, within this week\'s grace.');
    // A card read twice at once is not a time out.
    expect(refusalOf(() => tapCard(tin.state, '04a1b2c3', ctx))?.error).toBe('Juan Miguel P. Reyes timed in at 8:12 AM; time out after that.');
    const tout = tapCard(tin.state, '04a1b2c3', at(2026, 11, 2, 17, 1));

    expect(tout.record).toEqual({ emp: 'E-001', date: '2026-11-02', in: '08:12', out: '17:01', ot: 0, note: '', via: 'Card' });
    expect(refusalOf(() => tapCard(tout.state, '04a1b2c3', at(2026, 11, 2, 17, 5)))?.error).toBe('Juan Miguel P. Reyes already timed out at 5:01 PM.');
  });

  it('refuses a card nobody has, one someone else has, and an empty tap, and never logs a number', () => {
    const s = withCard();

    expect(refusalOf(() => tapCard(s, 'FFFF', ctx))).toEqual({ error: 'This card is not registered to an employee.', fields: ['card'] });
    expect(refusalOf(() => tapCard(s, '  ', ctx))?.error).toBe('Tap an ID card on the reader.');
    expect(refusalOf(() => setCard(s, 'E-002', '04a1b2c3', ctx))).toEqual({ error: 'This card is already Juan Miguel P. Reyes\'s.', fields: ['card'] });
    expect(refusalOf(() => setCard(s, 'E-002', '', ctx))?.fields).toEqual(['card']);
    expect(s.log[0].text).toBe('ID card registered for Juan Miguel P. Reyes.');
  });

  it('replaces a card, and takes one off', () => {
    const replaced = setCard(withCard(), 'E-001', 'BEEF', ctx).state;

    expect(dataOf(replaced).cards).toEqual([{ emp: 'E-001', card: 'BEEF' }]);
    const off = removeCard(replaced, 'E-001', ctx).state;

    expect(hasCard(off, 'E-001')).toBe(false);
    expect(refusalOf(() => removeCard(off, 'E-001', ctx))?.error).toBe('Juan Miguel P. Reyes has no ID card registered.');
  });
});

describe('time recorded for someone', () => {
  const who = { uid: 'hr', name: 'Ana Cruz', role: 'staff' };

  it('says why and by whom, and a card tapped later keeps that', () => {
    const ctx: Ctx = { ...at(2026, 11, 2, 7, 50), who };

    expect(refusalOf(() => timeIn(state(), 'E-001', { via: 'Assisted', why: ' ' }, ctx))).toEqual({ error: 'Say why they are timed without their ID card.', fields: ['why'] });
    const s = timeIn(state(), 'E-001', { via: 'Assisted', why: 'Forgot ID card' }, ctx).state;

    expect(s.log[0].text).toBe('Juan Miguel P. Reyes timed in at 7:50 AM (assisted: Forgot ID card).');
    const out = timeOut(s, 'E-001', CARD, at(2026, 11, 2, 17)).state;

    expect(dataOf(out).days[0]).toMatchObject({ via: 'Assisted', why: 'Forgot ID card', by: 'Ana Cruz', out: '17:00' });
    expect(remarksOf(boardOf(out, at(2026, 11, 2, 18))[0].day)).toBe('Assisted by Ana Cruz: Forgot ID card');
  });

  it('needs a reason for a past day added by hand, and keeps how a day was recorded when it is corrected', () => {
    const ctx: Ctx = { ...at(2026, 11, 3), who };
    const d = { emp: 'E-001', date: '2026-11-02', in: '08:00', out: '17:00', ot: '', note: '' };

    expect(refusalOf(() => saveDay(state(), d, ctx))).toEqual({ error: 'Say in the note why Nov 2, 2026 is added by hand.', fields: ['note'] });
    expect(saveDay(state(), { ...d, note: 'Field work' }, ctx).record).toMatchObject({ via: 'Added by hand', by: 'Ana Cruz' });
    const tapped = timeIn(state(), 'E-001', CARD, at(2026, 11, 2, 8)).state;

    expect(saveDay(tapped, d, ctx).record).toMatchObject({ via: 'Card', out: '17:00' });
  });
});

describe('one date\'s attendance', () => {
  const now = at(2026, 11, 2, 18, 30);
  let s = timeIn(state(), 'E-001', { via: 'Assisted', why: 'Forgot ID card' }, at(2026, 11, 2, 9)).state;

  s = timeOut(timeIn(s, 'E-002', CARD, at(2026, 11, 2, 8)).state, 'E-002', CARD, at(2026, 11, 2, 18, 20)).state;
  const names = (show: Parameters<typeof narrowed>[1], find?: string) => narrowed(boardOf(s, now), show, find).map((r) => r.emp);

  it('narrows to who is in, out, late, assisted or missing, and to a name', () => {
    expect(names('In the office')).toEqual(['E-001']);
    expect(names('Timed out')).toEqual(['E-002']);
    expect(names('Late')).toEqual(['E-001']);
    expect(names('Assisted')).toEqual(['E-001']);
    expect(names('Not in')).toHaveLength(2);
    expect(names('Everyone', 'angelica')).toEqual(['E-002']);
    expect(remarksOf(boardOf(s, now)[1].day)).toBe('Out after 6:00 PM');
    // The day before, nobody.
    expect(narrowed(boardOf(s, now, '2026-10-30'), 'Not in')).toHaveLength(4);
  });

  it('exports what is shown as CSV, with nothing a spreadsheet would run', () => {
    const noted = saveDay(s, { emp: 'E-002', date: '2026-11-02', in: '08:00', out: '18:20', ot: '', note: '=1+1 "x"' }, now).state;
    const [head, row] = attendanceCsv([boardOf(noted, now)[1]]).split('\r\n');

    expect(head).toBe('"Code","Employee","Position","Date","Time in","Time out","Status","Recorded","Remarks"');
    expect(row).toMatch(/^"E-002","Angelica S\. Bautista",".*","2026-11-02","08:00","18:20","On time","Card","Out after 6:00 PM · =1\+1 ""x"""$/);
    const formula = saveDay(state(), { emp: 'E-002', date: '2026-11-02', in: '', out: '', ot: '', note: '=1+1' }, now).state;

    expect(attendanceCsv([boardOf(formula, now)[1]])).toContain('"\'=1+1"');
  });

  it('keeps every other day in its place when one is saved or cleared, so only its own document is written', () => {
    const places = (x: TerminalState) => dataOf(x).days.map((d) => d.emp);

    expect(places(clearDay(s, 'E-001', '2026-11-02', now).state)).toEqual(['E-001', 'E-002']);
    expect(refusalOf(() => clearDay(s, 'E-003', '2026-11-02', now))?.error).toMatch(/has nothing recorded on Nov 2, 2026\.$/);
  });

  it('moves days saved before each had a document of its own, once', () => {
    const old = withModuleData(state(), 'timekeeping', { days: [{ emp: 'E-001', date: '2026-10-30', in: '08:00', out: '17:00', ot: 0, note: '' }], holidays: [] });
    const next = timeIn(old, 'E-002', CARD, at(2026, 11, 2, 8)).state;

    expect(next.ext?.timekeeping).toMatchObject({ days: [], records: [{ id: 'E-001 2026-10-30' }, { id: 'E-002 2026-11-02', via: 'Card' }] });
    expect(dataOf(next).days).toHaveLength(2);
  });
});
