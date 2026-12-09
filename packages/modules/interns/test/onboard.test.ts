import { describe, expect, it } from 'vitest';
import { refusalOf } from '@keystone/kit/testing';
import { emptyState, isJsonObject, moduleData, type Ctx, type TerminalState } from '@keystone/core';
import {
  copyStatus, googleMapsLink, hoursMinutes, progressOf, reminderMessage, reviewsSummary, shownEndText, workDaysBetween, workDaysOf, workDaysText,
} from '../src/onboard';
import {
  addPlace, checkReview, dropDocument, dropScan, fileFor, filePaper, internDraftOf, internsFinding, internsOf, keepDocument, keepScan, newIntern, openReviewsEarly,
  placesOf, progressFor, reminderFor, removePlace, reviewsFor, saveIntern, scansOwed, sendReview, setClearance, updateHours, waiveReview, withInterns, type Intern,
  type KeptFile,
} from '../src/rules';

// APG Onboard's rules in Keystone (docs/adr/0064): work days, hours and pace, scanned and physical copies, the Google
// reviews before the certificate, and what the record keeps.

/** Nov 2, 2026 (a Monday), 10:00 in Manila. */
const ctx: Ctx = { now: () => new Date(2026, 10, 2, 10, 0) };

const ceo: Ctx = { ...ctx, who: { uid: 'c', role: 'owner', name: 'The CEO' } };

const staff: Ctx = { ...ctx, who: { uid: 's', role: 'staff', name: 'Jean HR' } };

const intern = (patch: Partial<Intern> = {}): Intern => ({
  no: 'IN-0001', name: 'Juan Dela Cruz', school: 'Sample University', batch: 10, start: '2026-10-05', end: '', schedule: 'Mon-Fri', hours: 486,
  idNo: 'APG-2026-120', endorsement: '', medical: '', police: '', moa: '', proof: '', status: 'Ongoing', volunteer: false, remarks: '', cv: '', clearance: '',
  email: '', phone: '', address: '', emergencyName: '', emergencyPhone: '', course: '', role: '', gender: '', rendered: 0, asOf: '', scans: {}, reviews: {},
  reviewsEarly: false, docs: {}, ...patch,
});

const holding = (...interns: Intern[]): TerminalState => withInterns(emptyState(), interns);

const file = (path: string, patch: Partial<KeptFile> = {}): KeptFile => ({ path, name: 'scan.pdf', type: 'application/pdf', size: 1000, at: '2026-11-02T02:00:00.000Z', by: 'Jean HR', ...patch });

const one = (s: TerminalState) => internsOf(s)[0];

describe('work days', () => {
  it('reads a schedule as written, a run past Sunday too', () => {
    expect(workDaysOf('Mon-Fri')).toEqual(['mon', 'tue', 'wed', 'thu', 'fri']);
    expect(workDaysOf('Tues-Saturday')).toEqual(['tue', 'wed', 'thu', 'fri', 'sat']);
    expect(workDaysOf('Sat-Wednesday')).toEqual(['mon', 'tue', 'wed', 'sat', 'sun']);
    expect(workDaysOf('Monday, Wednesday')).toEqual(['mon', 'wed']);
    expect(workDaysOf('')).toEqual(['mon', 'tue', 'wed', 'thu', 'fri']);
    expect(workDaysText(workDaysOf('Sat-Wednesday'))).toBe('Sat–Wed');
    expect(workDaysText(workDaysOf('Monday, Wednesday'))).toBe('Mon, Wed');
    expect(workDaysText(workDaysOf('mon-sun'))).toBe('Every day');
  });

  it('counts work days between two dates, both included, whatever the span', () => {
    expect(workDaysBetween('2026-11-02', '2026-11-08', workDaysOf('Mon-Fri'))).toBe(5);
    expect(workDaysBetween('2026-11-02', '2026-11-01', workDaysOf('Mon-Fri'))).toBe(0);
    // A mistyped year does not walk a century day by day: 5,218 whole weeks from a Monday to a Sunday.
    expect(workDaysBetween('2026-01-05', '2126-01-06', workDaysOf('Mon-Fri'))).toBe(5218 * 5);

    for (let span = 0; span < 30; span += 1) {
      const to = new Date(Date.UTC(2026, 10, 2 + span)).toISOString().slice(0, 10);
      let walked = 0;

      for (let d = 0; d <= span; d += 1) if (![0, 6].includes(new Date(Date.UTC(2026, 10, 2 + d)).getUTCDay())) walked += 1;
      expect(workDaysBetween('2026-11-02', to, workDaysOf('Mon-Fri'))).toBe(walked);
    }
  });
});

describe('hours and pace', () => {
  it('writes hours the attendance system’s way', () => {
    expect(hoursMinutes(384)).toBe('384h 00m');
    expect(hoursMinutes(102.5)).toBe('102h 30m');
    expect(hoursMinutes(-3)).toBe('0h 00m');
  });

  it('works out the share done, the pace and an estimated end from the intern’s own days', () => {
    // From Mon Oct 5 to Fri Oct 30: 20 work days at 6 hours = 120 of 486.
    const p = progressOf({ required: 486, rendered: 120, asOf: '2026-10-30', start: '2026-10-05', end: '', days: workDaysOf('Mon-Fri') }, '2026-11-02');

    expect(p).toMatchObject({ percent: 24.7, remaining: 366, pace: 6, done: false, endIsEstimate: true, behind: false });
    // 366 hours at 6 a day is 61 work days from Mon Nov 2: Jan 25, 2027.
    expect(p.projected).toBe('2027-01-25');
    expect(shownEndText(p)).toBe('Jan 25, 2027 (est.)');
  });

  it('says an intern is behind when what is left needs more than eight hours a work day, or the end has passed', () => {
    const tight = progressOf({ required: 486, rendered: 120, asOf: '2026-10-30', start: '2026-10-05', end: '2026-11-30', days: workDaysOf('Mon-Fri') }, '2026-11-02');

    expect(tight.behind).toBe(true);
    expect(tight.perDayNeeded).toBeCloseTo(366 / 21);
    expect(progressOf({ required: 100, rendered: 90, asOf: '', start: '2026-10-01', end: '2026-10-30', days: [] }, '2026-11-02').behind).toBe(true);
    expect(progressOf({ required: 100, rendered: 100, asOf: '', start: '2026-10-01', end: '2026-10-30', days: [] }, '2026-11-02')).toMatchObject({ done: true, behind: false });
    expect(progressOf({ required: 0, rendered: 50, asOf: '', start: '', end: '', days: [] }, '2026-11-02')).toMatchObject({ percent: null, projected: '' });
  });

  it('records hours rendered as of a day, and refuses what cannot be', () => {
    const s = holding(intern());
    const r = updateHours(s, 'IN-0001', '120', '30', '2026-10-30', staff);

    expect(r.record).toMatchObject({ rendered: 120.5, asOf: '2026-10-30' });
    expect(r.state.log[0]).toMatchObject({ mod: 'INT', text: 'Juan Dela Cruz’s hours updated to 120h 30m as of Oct 30, 2026.' });
    expect(refusalOf(() => updateHours(s, 'IN-0001', 'lots', '', '2026-10-30', ctx))?.fields).toEqual(['rendered']);
    expect(refusalOf(() => updateHours(s, 'IN-0001', '1', '75', '2026-10-30', ctx))?.fields).toEqual(['minutes']);
    expect(refusalOf(() => updateHours(s, 'IN-0001', '1', '', '2026-11-03', ctx))).toEqual({ error: 'The hours cannot be counted up to a day still to come.', fields: ['asOf'] });
    expect(refusalOf(() => updateHours(s, 'IN-0001', '1000', '', '2026-11-02', ctx))?.fields).toEqual(['rendered']);
    expect(progressFor(r.record, ctx).percent).toBe(24.8);
  });
});

describe('scanned and physical copies', () => {
  it('is complete with both copies, or with the paper alone once the OJT is over', () => {
    expect(copyStatus('2026-10-26', true, true)).toBe('complete');
    expect(copyStatus('2026-10-26', false, true)).toBe('needs-scan');
    expect(copyStatus('2026-10-26', false, false)).toBe('complete');
    expect(copyStatus('', true, true)).toBe('needs-paper');
    expect(copyStatus('', false, true)).toBe('missing');
    expect(copyStatus('N/A', false, true)).toBe('not-needed');
  });

  it('takes a PDF, Word file (for the CV) or picture of at most 15 MB, at a path of its own', () => {
    expect(fileFor('IN-0001', 'medical', { name: 'Medical.PDF', size: 2048 }, 'k3x9', staff)).toEqual({
      path: 'interns/IN-0001/medical-k3x9.pdf', name: 'Medical.PDF', type: 'application/pdf', size: 2048, at: '2026-11-02T02:00:00.000Z', by: 'Jean HR',
    });
    expect(fileFor('IN-0001', 'cv', { name: 'cv.docx', size: 10 }, 'a', ctx).type).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    expect(refusalOf(() => fileFor('IN-0001', 'medical', { name: 'medical.docx', size: 10 }, 'a', ctx))?.error).toBe('Choose a PDF, JPG or PNG.');
    expect(refusalOf(() => fileFor('IN-0001', 'medical', { name: 'big.pdf', size: 16 * 1024 * 1024 }, 'a', ctx))?.error).toMatch(/larger than 15 MB/);
    expect(refusalOf(() => fileFor('IN-0001', 'medical', { name: 'empty.pdf', size: 0 }, 'a', ctx))?.error).toBe('empty.pdf is empty.');
  });

  it('keeps a scan, replaces it, removes it, and files the paper', () => {
    const s = holding(intern());
    const kept = keepScan(s, 'IN-0001', 'medical', file('interns/IN-0001/medical-a.pdf'), staff);

    expect(one(kept.state).scans.medical?.path).toBe('interns/IN-0001/medical-a.pdf');
    expect(kept.state.log[0].text).toBe('Juan Dela Cruz’s medical certificate scanned copy added.');
    const again = keepScan(kept.state, 'IN-0001', 'medical', file('interns/IN-0001/medical-b.pdf'), staff);

    expect(again.state.log[0].text).toBe('Juan Dela Cruz’s medical certificate scanned copy replaced.');
    const paper = filePaper(again.state, 'IN-0001', 'medical', '2026-11-02', staff);

    expect(paper.record.medical).toBe('2026-11-02');
    expect(refusalOf(() => filePaper(s, 'IN-0001', 'medical', '2026-11-05', ctx))?.fields).toEqual(['medical']);
    expect(scansOwed(paper.record)).toEqual([]);
    const gone = dropScan(paper.state, 'IN-0001', 'medical', staff);

    expect(gone.record.scans).toEqual({});
    expect(scansOwed(gone.record).map((r) => r.key)).toEqual(['medical']);
    expect(refusalOf(() => dropScan(gone.state, 'IN-0001', 'medical', staff))?.error).toBe('Juan Dela Cruz has no scanned copy of the medical certificate kept.');
    expect(setClearance(s, 'IN-0001', 'nbi', ctx).record.clearance).toBe('nbi');
  });

  it('writes no empty Onboard field, so the records from before them stay as they were', () => {
    const s = holding(intern({ scans: { cv: file('interns/IN-0001/cv-a.pdf') } }));
    const kept = moduleData(s, 'interns');
    const first = isJsonObject(kept) && Array.isArray(kept.interns) ? kept.interns[0] : null;

    expect(isJsonObject(first) && Object.keys(first)).not.toContain('email');
    expect(isJsonObject(first) && Object.keys(first)).not.toContain('reviews');
    expect(isJsonObject(first) && first.scans).toEqual({ cv: file('interns/IN-0001/cv-a.pdf') });
    expect(one(s)).toEqual(intern({ scans: { cv: file('interns/IN-0001/cv-a.pdf') } }));
  });
});

describe('the intern’s details', () => {
  it('keeps contact details, and refuses an email or mobile number that cannot be written to', () => {
    const d = { ...newIntern(emptyState(), ctx), name: 'Maria Santos', email: 'maria@gmail.com', phone: '0917 123 4567', course: 'BS Psychology', gender: 'female' as const };
    const r = saveIntern(emptyState(), d, ctx);

    expect(r.record).toMatchObject({ email: 'maria@gmail.com', phone: '0917 123 4567', course: 'BS Psychology', gender: 'female', rendered: 0, scans: {} });
    expect(refusalOf(() => saveIntern(emptyState(), { ...d, email: 'maria@' }, ctx))?.fields).toEqual(['email']);
    expect(refusalOf(() => saveIntern(emptyState(), { ...d, emergencyPhone: '12345' }, ctx))).toEqual({ error: 'Enter the mobile number like 0917 123 4567.', fields: ['emergencyPhone'] });
    expect(saveIntern(emptyState(), { ...d, phone: '+63 917 123 4567' }, ctx).record.phone).toBe('+63 917 123 4567');
  });

  it('keeps the hours, files and reviews when the details are edited', () => {
    const s = holding(intern({ rendered: 40, asOf: '2026-10-09', scans: { cv: file('x') }, reviewsEarly: true }));
    const r = saveIntern(s, { ...internDraftOf(one(s)), course: 'BSIT' }, ctx);

    expect(r.record).toMatchObject({ course: 'BSIT', rendered: 40, asOf: '2026-10-09', scans: { cv: file('x') }, reviewsEarly: true });
  });
});

describe('Google reviews before the certificate', () => {
  const placed = () => {
    const a = addPlace(holding(intern()), 'Alpha Premier Group of Companies', '', 'k1', ctx);

    return addPlace(a.state, 'Virtual Office Alpha Premier Group', 'https://maps.app.goo.gl/abc?g_st=ic', 'k2', ctx);
  };

  it('takes only Google Maps links', () => {
    expect(googleMapsLink('maps.app.goo.gl/AbC123?g_st=ic')).toBe('https://maps.app.goo.gl/AbC123');
    expect(googleMapsLink('https://www.google.com/maps/reviews/data=xyz')).toBe('https://www.google.com/maps/reviews/data=xyz');
    expect(googleMapsLink('https://www.google.com.ph/maps/place/APG')).toBe('https://www.google.com.ph/maps/place/APG');
    expect(googleMapsLink('https://docs.google.com/document/d/1')).toBeNull();
    expect(googleMapsLink('https://www.google.com/search?q=apg')).toBeNull();
    expect(googleMapsLink('https://google.example.ph/maps')).toBeNull();
    expect(googleMapsLink('javascript:alert(1)')).toBeNull();
  });

  it('keeps the places, at most five, none twice, and starts with none', () => {
    expect(placesOf(emptyState())).toEqual([]);
    const s = placed().state;

    expect(placesOf(s)).toEqual([
      { id: 'alpha-premier-group-of-c-k1', name: 'Alpha Premier Group of Companies', url: '' },
      { id: 'virtual-office-alpha-pre-k2', name: 'Virtual Office Alpha Premier Group', url: 'https://maps.app.goo.gl/abc' },
    ]);
    expect(refusalOf(() => addPlace(s, 'alpha premier group of companies', '', 'k3', ctx))?.fields).toEqual(['place']);
    expect(refusalOf(() => addPlace(s, 'Head office', 'https://www.facebook.com/alphapremiergroup', 'k3', ctx))?.fields).toEqual(['placeUrl']);
    expect(placesOf(removePlace(s, 'alpha-premier-group-of-c-k1', ctx).state)).toHaveLength(1);
  });

  it('opens at 90% of the hours or early, holds Completed and the certificate until every place is verified or waived', () => {
    const s = placed().state;
    const [a, b] = placesOf(s).map((p) => p.id);

    expect(reviewsFor(s, one(s), ctx)).toMatchObject({ asked: true, open: false, cleared: false, done: 0, total: 2 });
    expect(reviewsSummary({ places: placesOf(s), certified: false, percent: 90, finished: false, early: false, statusOf: () => 'none' }).open).toBe(true);
    const early = openReviewsEarly(s, 'IN-0001', ctx);

    expect(reviewsFor(early.state, one(early.state), ctx).open).toBe(true);
    const done = { ...internDraftOf(one(s)), status: 'Completed' as const };

    expect(refusalOf(() => saveIntern(s, done, ctx))).toEqual({
      error: 'Juan Dela Cruz’s Google reviews are not all verified yet (0 of 2). Check them on the OJT tab first.', fields: ['status'],
    });
    expect(refusalOf(() => keepDocument(s, 'IN-0001', 'coc', file('c'), ctx))?.error).toMatch(/not all verified yet \(0 of 2\)/);

    const sent = sendReview(s, 'IN-0001', a, 'https://maps.app.goo.gl/r1', file('interns/IN-0001/review-a.png', { type: 'image/png' }), staff);

    expect(sent.record.reviews[a]).toMatchObject({ status: 'sent', link: 'https://maps.app.goo.gl/r1', by: 'Jean HR' });
    expect(reviewsFor(sent.state, sent.record, ctx).toCheck).toBe(1);
    const papersIn = withInterns(sent.state, [{ ...sent.record, endorsement: 'N/A', medical: 'N/A', police: 'N/A', moa: 'N/A', cv: 'N/A' }]);

    expect(internsFinding(papersIn, ctx)).toEqual({ priority: 5, text: 'Juan Dela Cruz sent Google reviews to check.' });
    expect(refusalOf(() => checkReview(sent.state, 'IN-0001', a, false, ' ', staff))?.fields).toEqual(['note']);
    const verified = checkReview(sent.state, 'IN-0001', a, true, '', staff);

    expect(refusalOf(() => sendReview(verified.state, 'IN-0001', a, 'https://maps.app.goo.gl/r9', undefined, staff))?.error).toBe('Juan Dela Cruz’s review of Alpha Premier Group of Companies is verified already.');
    expect(refusalOf(() => waiveReview(verified.state, 'IN-0001', b, 'No Google account', staff))?.error).toBe('Only the CEO waives a Google review.');
    const waived = waiveReview(verified.state, 'IN-0001', b, 'No Google account', ceo);

    expect(reviewsFor(waived.state, one(waived.state), ctx)).toMatchObject({ cleared: true, done: 2 });
    expect(saveIntern(waived.state, { ...internDraftOf(one(waived.state)), status: 'Completed' }, ctx).record.status).toBe('Completed');
    const coc = keepDocument(waived.state, 'IN-0001', 'coc', file('interns/IN-0001/coc-a.pdf'), ctx);

    expect(coc.record).toMatchObject({ proof: 'Certificate', docs: { coc: { path: 'interns/IN-0001/coc-a.pdf' } } });
    expect(dropDocument(coc.state, 'IN-0001', 'coc', ctx).record).toMatchObject({ proof: 'Certificate', docs: {} });
  });

  it('refuses another intern’s same link, and never holds an intern who finished before the rule', () => {
    const s0 = placed().state;
    const [a] = placesOf(s0).map((p) => p.id);
    const s = withInterns(s0, [...internsOf(s0), intern({ no: 'IN-0002', name: 'Ana Reyes', idNo: 'APG-2026-121' }), intern({ no: 'IN-0003', name: 'Fe Lim', idNo: 'APG-2026-122', status: 'Completed' })]);
    const sent = sendReview(s, 'IN-0001', a, 'https://maps.app.goo.gl/r1', undefined, ctx);

    expect(refusalOf(() => sendReview(sent.state, 'IN-0002', a, 'maps.app.goo.gl/r1?g_st=ic', undefined, ctx))).toEqual({
      error: 'Juan Dela Cruz sent that same link. Ask Ana Reyes for the link to their own review.', fields: ['link'],
    });
    const fe = internsOf(s).find((i) => i.no === 'IN-0003')!;

    expect(reviewsFor(s, fe, ctx).asked).toBe(false);
    expect(saveIntern(s, { ...internDraftOf(fe), proof: 'Certificate' }, ctx).record.proof).toBe('Certificate');
  });
});

describe('the reminder', () => {
  it('lists what is still owed, the details missing and the reviews to send', () => {
    const s = holding(intern({ medical: '2026-10-20', scans: { medical: file('m') }, police: '2026-10-21', phone: '0917 123 4567' }));

    expect(reminderFor(s, one(s), ctx)).toBe([
      'Hi Juan! This is APG HR. To complete your internship requirements, we still need:',
      '• Endorsement letter: scanned copy and physical copy',
      '• NBI or police clearance: scanned copy',
      '• MOA: scanned copy and physical copy',
      '• CV or résumé: soft copy and physical copy',
      '• Your details: course, emergency contact',
      '',
      'Please also hand the physical copies to the HR office.',
      'Thank you!',
    ].join('\n'));
    expect(reminderMessage({ firstName: 'Ana', owed: [], details: [], reviews: [] })).toBe('Hi Ana! This is APG HR. Thank you, we have all your internship requirements.');
    expect(reminderMessage({ firstName: 'Ana', owed: [], details: [], reviews: ['APG'], link: { url: 'https://k/x', until: '2026-11-16' } })).toContain('(This private link works until November 16, 2026. Please don’t share it.)');
  });
});
