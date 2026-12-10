import { describe, expect, it } from 'vitest';
import { refusalOf } from '@keystone/kit/testing';
import { CLOUD_LAYOUT, emptyState, toDocuments, withModuleData, type Ctx, type TerminalState } from '@keystone/core';
import {
  addPeople, addTask, checklistFrom, dayDocuments, dayOf, daysOf, editTask, ID, LISTING_TASK, loggedWork, monthTotals, peopleOf, progressLine, removePerson,
  removeTask, reportOf, reportPeriod, setCount, setStatus, taskDraftOf, toggleCheck,
} from '../src/rules';

/** Thursday, Dec 10, 2026, 10:00 in Manila. */
const ctx: Ctx = { now: () => new Date(2026, 11, 10, 10, 0) };
const DAY = '2026-12-10';

const bea = { who: 'Bea Santos', idNo: 'APG-2026-088' };
const deign = { who: 'Deign Lazaro', idNo: 'APG-2026-102' };

/** Bea and Deign on Dec 10, each with the listing task. */
function twoOn(date = DAY): TerminalState {
  return addPeople(emptyState(), date, [bea, deign], ctx).state;
}

const personOf = (s: TerminalState, who: string, date = DAY) => peopleOf(dayOf(s, date)).find((p) => p.who === who)!;

describe('who is on a day', () => {
  it('adds each intern present with the listing task, and logs who was added', () => {
    const r = addPeople(emptyState(), DAY, [bea, deign], ctx);
    const people = peopleOf(dayOf(r.state, DAY));

    expect(people.map((p) => [p.who, p.idNo, p.tasks.map((t) => t.task)])).toEqual([
      ['Bea Santos', 'APG-2026-088', [LISTING_TASK]],
      ['Deign Lazaro', 'APG-2026-102', [LISTING_TASK]],
    ]);
    expect(people[0].tasks[0]).toMatchObject({ id: 'd20261210-1', time: '', listings: 0, inquiries: 0, status: 'In progress', checklist: [] });
    expect(r.message).toBe('2 interns added to Dec 10, 2026.');
    expect(r.state.log[0]).toMatchObject({ mod: 'DPR', text: 'Bea Santos, Deign Lazaro logged on Dec 10, 2026.' });
  });

  it('never adds someone twice, by ID number or by name', () => {
    const s = twoOn();

    expect(refusalOf(() => addPeople(s, DAY, [{ who: 'Bea S.', idNo: 'APG-2026-088' }], ctx))).toEqual({ error: 'Bea S. is already on Dec 10, 2026.', fields: ['who'] });
    const typed = addPeople(s, DAY, [{ who: 'ana  cruz' }, { who: 'ANA CRUZ' }], ctx);

    expect(peopleOf(dayOf(typed.state, DAY)).map((p) => p.who)).toEqual(['Bea Santos', 'Deign Lazaro', 'ana cruz']);
    expect(refusalOf(() => addPeople(typed.state, DAY, [{ who: 'Ana Cruz' }], ctx))?.error).toBe('Ana Cruz is already on Dec 10, 2026.');
  });

  it('refuses nobody, and a day that is not a date', () => {
    expect(refusalOf(() => addPeople(emptyState(), DAY, [{ who: '  ' }], ctx))).toEqual({ error: 'Pick the interns present, or type a name.', fields: ['who'] });
    expect(refusalOf(() => addPeople(emptyState(), '10/12/2026', [bea], ctx))?.fields).toEqual(['date']);
  });

  it('takes someone off a day with all their tasks; a day with nobody left is not kept', () => {
    let s = twoOn();
    s = removePerson(s, DAY, personOf(s, 'Bea Santos').key, ctx).state;

    expect(peopleOf(dayOf(s, DAY)).map((p) => p.who)).toEqual(['Deign Lazaro']);
    s = removePerson(s, DAY, personOf(s, 'Deign Lazaro').key, ctx).state;

    expect(daysOf(s)).toEqual([]);
  });

  it('says whether removing someone loses work: anything beyond the untouched listing task', () => {
    const s = twoOn();
    const id = personOf(s, 'Bea Santos').tasks[0].id;

    expect(loggedWork(personOf(s, 'Bea Santos'))).toBe(false);
    expect(loggedWork(personOf(setCount(s, DAY, id, 'listings', 1).state, 'Bea Santos'))).toBe(true);
    expect(loggedWork(personOf(setStatus(s, DAY, id, 'Completed').state, 'Bea Santos'))).toBe(true);
    expect(loggedWork(personOf(addTask(s, DAY, personOf(s, 'Bea Santos').key, 'Posting').state, 'Bea Santos'))).toBe(true);
  });
});

describe('tasks', () => {
  it('adds a task; several lines pasted are a task and its checklist', () => {
    const s = twoOn();
    const r = addTask(s, DAY, personOf(s, 'Deign Lazaro').key, 'Posting\n• Makati, 1,110 Gil Puyat Avenue\n[x] BGC, 36 Verve Residences\n\n\u2610 Pasig, 49 Shaw Blvd.');

    expect(r.record).toMatchObject({
      id: 'd20261210-3', who: 'Deign Lazaro', idNo: 'APG-2026-102', task: 'Posting', status: 'In progress',
      checklist: [{ text: 'Makati, 1,110 Gil Puyat Avenue', done: false }, { text: 'BGC, 36 Verve Residences', done: false }, { text: 'Pasig, 49 Shaw Blvd.', done: false }],
    });
    expect(r.message).toBe('Task added for Deign Lazaro.');
    expect(refusalOf(() => addTask(s, DAY, personOf(s, 'Deign Lazaro').key, ' \n '))).toEqual({ error: 'Type what Deign Lazaro did.', fields: ['task'] });
    expect(refusalOf(() => addTask(s, '2026-12-11', personOf(s, 'Deign Lazaro').key, 'Posting'))?.error).toBe('Add them to Dec 11, 2026 first.');
  });

  it('keeps the listing task first, then any task with listings or inquiries', () => {
    let s = twoOn();
    const key = personOf(s, 'Bea Santos').key;
    s = addTask(s, DAY, key, 'Voice over for the marketing video').state;
    s = addTask(s, DAY, key, 'Sorted the listings folder').state;

    expect(personOf(s, 'Bea Santos').tasks.map((t) => t.task)).toEqual([LISTING_TASK, 'Sorted the listings folder', 'Voice over for the marketing video']);
  });

  it('counts listings and inquiries in whole numbers, 0 or more, quietly', () => {
    const s = twoOn();
    const id = personOf(s, 'Bea Santos').tasks[0].id;
    const r = setCount(s, DAY, id, 'inquiries', 3);

    expect(r.record.inquiries).toBe(3);
    expect(r.message).toBe('');
    expect(refusalOf(() => setCount(s, DAY, id, 'listings', -1))).toEqual({ error: 'Listings are a whole number, 0 or more.', fields: ['listings'] });
    expect(refusalOf(() => setCount(s, DAY, id, 'inquiries', 1.5))?.error).toBe('Inquiries are a whole number, 0 or more.');
  });

  it('completing a task ticks its checklist, and reopening it clears the ticks', () => {
    let s = twoOn();
    const t = addTask(s, DAY, personOf(s, 'Bea Santos').key, 'Posting\nMakati\nTaguig');
    s = toggleCheck(t.state, DAY, t.record.id, 1).state;

    expect(dayOf(s, DAY)!.tasks.find((x) => x.id === t.record.id)!.checklist.map((c) => c.done)).toEqual([false, true]);
    const done = setStatus(s, DAY, t.record.id, 'Completed');

    expect(done.record.checklist.map((c) => c.done)).toEqual([true, true]);
    expect(setStatus(done.state, DAY, t.record.id, 'In progress').record.checklist.map((c) => c.done)).toEqual([false, false]);
    expect(setStatus(s, DAY, t.record.id, 'Blocked').record.checklist.map((c) => c.done)).toEqual([false, true]);
  });

  it('saves a task as its form holds it: a blank checklist line goes, new lines are added', () => {
    const s = twoOn();
    const t = addTask(s, DAY, personOf(s, 'Bea Santos').key, 'Posting\nMakati\nTaguig');
    const d = taskDraftOf(t.record);
    const r = editTask(t.state, DAY, t.record.id, { ...d, task: ' Posting on Facebook ', time: '9:00 AM - 12:00 PM', checklist: [{ text: '', done: false }, { text: 'Taguig, 70 Rizal Dr.', done: true }], more: 'Pasig\n- Cavite' });

    expect(r.record).toMatchObject({ task: 'Posting on Facebook', time: '9:00 AM - 12:00 PM', checklist: [{ text: 'Taguig, 70 Rizal Dr.', done: true }, { text: 'Pasig', done: false }, { text: 'Cavite', done: false }] });
    expect(refusalOf(() => editTask(t.state, DAY, t.record.id, { ...d, task: ' ' }))).toEqual({ error: 'A task needs a description. Remove it instead.', fields: ['task'] });
  });

  it('removes a task, and their last task takes them off the day', () => {
    const s = twoOn();
    const t = addTask(s, DAY, personOf(s, 'Bea Santos').key, 'Posting');
    const after = removeTask(t.state, DAY, t.record.id).state;

    expect(personOf(after, 'Bea Santos').tasks.map((x) => x.task)).toEqual([LISTING_TASK]);
    const gone = removeTask(after, DAY, personOf(after, 'Bea Santos').tasks[0].id).state;

    expect(peopleOf(dayOf(gone, DAY)).map((p) => p.who)).toEqual(['Deign Lazaro']);
    expect(refusalOf(() => removeTask(gone, DAY, t.record.id))?.error).toBe('That task is no longer on Dec 10, 2026.');
  });
});

describe('the month', () => {
  it('totals the month and names who found the most, every one who ties', () => {
    let s = twoOn();
    s = addPeople(s, '2026-12-01', [bea], ctx).state;
    s = addPeople(s, '2026-11-30', [deign], ctx).state;
    const id = (date: string, who: string) => personOf(s, who, date).tasks[0].id;
    s = setCount(s, DAY, id(DAY, 'Bea Santos'), 'listings', 4).state;
    s = setCount(s, '2026-12-01', id('2026-12-01', 'Bea Santos'), 'listings', 1).state;
    s = setCount(s, DAY, id(DAY, 'Deign Lazaro'), 'listings', 5).state;
    s = setCount(s, DAY, id(DAY, 'Deign Lazaro'), 'inquiries', 2).state;
    s = setCount(s, '2026-11-30', id('2026-11-30', 'Deign Lazaro'), 'listings', 9).state;

    expect(monthTotals(s, DAY)).toEqual({ tasks: 3, listings: 10, inquiries: 2, topLister: 'Bea Santos, Deign Lazaro (5)', topInquirer: 'Deign Lazaro (2)', days: ['2026-12-01', DAY] });
    expect(progressLine(s, ctx)).toBe('2 interns logged today; 10 listings and 2 inquiries found in December 2026.');
    expect(progressLine(emptyState(), ctx)).toBe('Nothing logged this month yet. Add the interns present today, then what each one does.');
  });
});

describe('the progress report', () => {
  it('is a day, the Monday-to-Friday week, or the month', () => {
    expect(reportPeriod(DAY, 'day')).toEqual({ scope: 'day', from: DAY, to: DAY, label: 'Thursday, Dec 10, 2026' });
    expect(reportPeriod(DAY, 'week')).toEqual({ scope: 'week', from: '2026-12-07', to: '2026-12-11', label: 'Dec 7–11, 2026' });
    expect(reportPeriod('2026-12-01', 'week').label).toBe('Nov 30 – Dec 4, 2026');
    expect(reportPeriod('2026-12-31', 'week').label).toBe('Dec 28, 2026 – Jan 1, 2027');
    expect(reportPeriod(DAY, 'month')).toEqual({ scope: 'month', from: '2026-12-01', to: '2026-12-31', label: 'December 2026' });
    expect(reportPeriod('2027-02-14', 'month').to).toBe('2027-02-28');
  });

  it('holds the days in the period, oldest first, and counts their tasks', () => {
    let s = twoOn();
    s = addPeople(s, '2026-12-08', [bea], ctx).state;
    s = addPeople(s, '2026-12-14', [bea], ctx).state;
    const r = reportOf(s, reportPeriod(DAY, 'week'));

    expect(r.days.map((d) => [d.date, d.people.map((p) => p.who)])).toEqual([['2026-12-08', ['Bea Santos']], [DAY, ['Bea Santos', 'Deign Lazaro']]]);
    expect(r.tasks).toBe(3);
  });
});

describe('in the cloud', () => {
  it('keeps each day as a document of its own, named by its date, in a collection firestore.rules names', () => {
    let s = twoOn();
    s = addPeople(s, '2026-12-11', [bea], ctx).state;
    const docs = toDocuments(s, { [ID]: dayDocuments }).filter((d) => d.collection === 'dpr');

    expect(docs.map((d) => [d.id, d.pos])).toEqual([[DAY, 0], ['2026-12-11', 1]]);
    expect(JSON.parse(docs[0].body).tasks).toHaveLength(2);
    expect(CLOUD_LAYOUT.own).toHaveProperty('dpr');
  });

  it('reads back a day as it was saved, and what it cannot read as nothing', () => {
    const s = twoOn();

    expect(dayOf(withModuleData(emptyState(), ID, JSON.parse(JSON.stringify(s.ext?.[ID]))), DAY)).toEqual(dayOf(s, DAY));
    expect(daysOf(withModuleData(emptyState(), ID, { days: [{ date: 'yesterday', tasks: [] }, 'x'] }))).toEqual([]);
  });

  it('reads a pasted checklist without the boxes and bullets it was copied with', () => {
    expect(checklistFrom('\u2611 Makati\n[ ] Taguig\n* Pasig\n\n')).toEqual([{ text: 'Makati', done: false }, { text: 'Taguig', done: false }, { text: 'Pasig', done: false }]);
  });
});
