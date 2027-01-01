import { describe, expect, it } from 'vitest';
import { emptyState, type Change, type Ctx, type TerminalState } from '@keystone/core';
import { refusalOf } from '@keystone/kit/testing';
import {
  askOf, readLine, unread, withRead, boardOf, columnOf, foundTarps, keepText, moveOf, numbersToText, photosOnlyOf, smsLink, wantsText,
  csvCells, deleteTarp, digitsOf, importTarps, isDue, keepChecks, listingDraft, logCall, markListed, matchesOf, matchText, needsCheck, newTarp, nextTry, numbersIn, numbersToCall, numbersToCheck,
  sameOwner, saveTarp, sheetRows, statusOf, tarpDraftOf, tarpOf, tarpsFinding, tarpsLine, tarpsOf, undoCall, unmarkListed, waitingCalls,
  type Outcome, type TarpDraft,
} from '../src/rules';

// Monday, Nov 2, 2026. Everyone and every number here is made up.
const at = (day: number, name = 'Ana Cruz'): Ctx => ({ now: () => new Date(2026, 10, day, 10, 0), who: { uid: 'u-1', name, role: 'intern' } });
const ctx = at(2);
const MOBILE = '0917 555 0142';
const LANDLINE = '(02) 8555 0199';
const FOLDER = '1AbCdEfGhIjKlMnOp';

const add = (s: TerminalState, d: Partial<TarpDraft>, c = ctx) => saveTarp(s, { ...newTarp(), ...d }, c);
const one = (d: Partial<TarpDraft> = {}) => add(emptyState(), { numbers: MOBILE, place: 'Shaw Boulevard', ...d }).state;

const call = (s: TerminalState, outcome: Outcome, more: { number?: string; again?: string; ctx?: Ctx } = {}) =>
  logCall(s, 'PL-2026-0001', { number: more.number ?? MOBILE, outcome, again: more.again ?? '2026-11-03', note: '' }, more.ctx ?? ctx).state;

const status = (s: TerminalState) => statusOf(tarpOf(s, 'PL-2026-0001')!);

describe('what Claude read on a photo', () => {
  const read = { numbers: ['0917 555 0142', '(02) 8555 01?9'], offer: 'Lease' as const, property: 'Warehouse, 500 sqm' };

  it('goes in the boxes still empty, and nowhere else', () => {
    expect(withRead(newTarp(), read)).toEqual({ ...newTarp(), numbers: '0917 555 0142\n(02) 8555 01?9', offer: 'Lease', property: 'Warehouse, 500 sqm' });
    const typed: TarpDraft = { ...newTarp(), numbers: '0918 555 0100', offer: 'Sale', property: 'Lot', place: 'Pasig' };

    expect(withRead(typed, read)).toEqual(typed);
    expect([unread(newTarp()), unread({ ...typed, property: ' ' }), unread(typed)]).toEqual([true, true, false]);
  });

  it('is told to whoever checks it, and so is finding no number', () => {
    expect(readLine(read)).toBe('Claude read: 0917 555 0142 · (02) 8555 01?9 · For lease · Warehouse, 500 sqm. Check every digit against the photo before you save.');
    expect(readLine({ ...read, numbers: [] })).toContain('It found no phone number.');
    expect(readLine({ numbers: [], offer: '', property: '' })).toContain('Fill this in yourself.');
  });

  it('is not called when a digit could not be read', () => {
    const s = saveTarp(emptyState(), withRead(newTarp(), { ...read, numbers: ['0917 555 01?2'] }), ctx).state;

    expect(status(s)).toBe('No number');
  });
});

describe('numbers', () => {
  it.each([
    ['0917 555 0142', '09175550142'], ['+63 917 555 0142', '09175550142'], ['63917-555-0142', '09175550142'], ['+63 (0)917 555 0142', '09175550142'], ['917.555.0142', '09175550142'],
    ['(02) 8555 0199', '0285550199'], ['+63 2 8555 0199', '0285550199'], ['8555-0199', '85550199'], ['555 0199', '5550199'], ['(046) 555 0199', '0465550199'],
    ['8555-0199 loc. 203', '85550199'], ['(02) 8555 0199 local 12', '0285550199'], ['8555-0199 to 98', '85550199'], ['+965 9555 0142', '+96595550142'], ['+965 95?5 0142', null],
    ['0917 5?5 0142', null], ['0917 555', null], ['0917 555 01423', null], ['', null],
  ])('reads %s', (typed, digits) => expect(digitsOf(typed)).toBe(digits));

  it('takes several, however they are split, each once', () => {
    expect(numbersIn(`${MOBILE} / ${LANDLINE}\n${MOBILE}; call now, 8555 0111`)).toEqual([MOBILE, LANDLINE, '8555 0111']);
  });
});

describe('adding a tarp', () => {
  it('numbers them, never gives a deleted one\'s number again, and keeps the owner\'s number out of the log', () => {
    let s = one();
    s = deleteTarp(add(s, { place: 'Pasig' }).state, 'PL-2026-0002', ctx).state;
    s = add(s, { place: 'Makati' }).state;
    expect(tarpsOf(s).map((t) => t.no)).toEqual(['PL-2026-0003', 'PL-2026-0001']);
    expect(JSON.stringify(s.log)).not.toContain('555');
  });

  it('refuses nothing to go by, words for a number, and a photo from tomorrow', () => {
    expect(refusalOf(() => add(emptyState(), {}))?.fields).toEqual(['numbers', 'place']);
    expect(refusalOf(() => add(emptyState(), { numbers: 'call us' }))?.fields).toEqual(['numbers']);
    expect(refusalOf(() => one({ taken: '2026-11-03' }))?.fields).toEqual(['taken']);
  });

  it('changes one and keeps its calls, and what List-It said only while its numbers stay', () => {
    let s = call(one(), 'Interested');
    s = keepChecks(s, [{ no: 'PL-2026-0001', found: [{ number: '09175550142', folders: [FOLDER] }] }], ctx).state;
    const draft = tarpDraftOf(tarpOf(s, 'PL-2026-0001')!);
    const same = saveTarp(s, { ...draft, place: 'EDSA' }, ctx).record;
    expect([same.place, same.calls.length, matchText(same)]).toEqual(['EDSA', 1, '1 listing']);
    expect(matchText(saveTarp(s, { ...draft, numbers: LANDLINE }, ctx).record)).toBe('Not checked');
  });
});

describe('where a tarp stands', () => {
  it('follows its calls', () => {
    expect(status(one())).toBe('To call');
    expect(status(one({ numbers: '0917 5?5 0142' }))).toBe('No number');
    expect(status(call(one(), 'No answer'))).toBe('Call back');
    expect(status(call(call(one(), 'No answer'), 'Interested'))).toBe('In talks');

    for (const o of ['Not available', 'Refused', 'Wrong number'] as const) expect(status(call(one(), o))).toBe('Closed');
  });

  it('leaves a wrong number out, and goes by the others', () => {
    const two = one({ numbers: `${MOBILE}\n${LANDLINE}` });
    const wrong = call(two, 'Wrong number');
    expect(status(wrong)).toBe('To call');
    expect(numbersToCall(tarpOf(wrong, 'PL-2026-0001')!)).toEqual([LANDLINE]);
    expect(status(call(call(two, 'No answer', { number: LANDLINE }), 'Wrong number'))).toBe('Call back');
    expect(status(call(wrong, 'Wrong number', { number: LANDLINE }))).toBe('Closed');
  });

  it('is due a call back on its day, not before', () => {
    const s = call(one(), 'Call back', { again: '2026-11-04' });
    const t = tarpOf(s, 'PL-2026-0001')!;
    expect([3, 4, 5].map((d) => isDue(t, at(d)))).toEqual([false, true, true]);
    expect(waitingCalls(s, ctx)).toBe(0);
    expect(tarpsFinding(s, ctx)).toBeNull();
    expect(tarpsFinding(s, at(4))?.text).toBe('1 property owner is due a call back.');
    // Friday's next try is Monday.
    expect(nextTry(at(6))).toBe('2026-11-09');
  });

  it('refuses a call with no outcome, to a number not on it, or to be made again in the past', () => {
    const d = { number: MOBILE, outcome: 'No answer' as const, again: '2026-11-03', note: '' };
    expect(refusalOf(() => logCall(one(), 'PL-2026-0001', { ...d, outcome: '' }, ctx))?.fields).toEqual(['outcome']);
    expect(refusalOf(() => logCall(one(), 'PL-2026-0001', { ...d, number: LANDLINE }, ctx))?.fields).toEqual(['number']);
    expect(refusalOf(() => logCall(one(), 'PL-2026-0001', { ...d, again: '2026-11-01' }, ctx))?.fields).toEqual(['again']);
  });

  it('takes back a call logged by mistake', () => {
    expect(status(undoCall(call(one(), 'Refused'), 'PL-2026-0001', ctx).state)).toBe('To call');
    expect(refusalOf(() => undoCall(one(), 'PL-2026-0001', ctx))?.error).toBe('PL-2026-0001 has no call to take back.');
  });

  it('is listed once marked, and stands where it did when that is taken back', () => {
    const talking = call(one(), 'Interested');
    const listed = markListed(talking, 'PL-2026-0001', { kind: 'made', link: `https://drive.google.com/drive/folders/${FOLDER}` }, ctx).state;
    expect(status(listed)).toBe('Listed');
    expect(tarpsLine(listed, ctx)).toBe('0 leads to call. 1 of 1 became a listing.');
    expect(status(unmarkListed(listed, 'PL-2026-0001', ctx).state)).toBe('In talks');
    expect(refusalOf(() => markListed(talking, 'PL-2026-0001', { kind: 'made', link: 'javascript:alert(1)' }, ctx))?.fields).toEqual(['link']);
  });
});

describe('the text to the owner', () => {
  const NO = 'PL-2026-0001';
  const t = (s: TerminalState) => tarpOf(s, NO)!;

  it('is asked for with what the lead says and how its calls went, never a phone number', () => {
    const s = logCall(one({ offer: 'Lease', contact: 'Liza Ramos', property: 'Warehouse, 500 sqm', notes: 'Corner lot', numbers: `${MOBILE}\n0918 555 0143` }), NO, { number: MOBILE, outcome: 'Call back', again: '2026-11-04', note: 'Busy, text her' }, ctx).state;
    const wrong = call(s, 'Wrong number', { number: '0918 555 0143' });
    const ask = askOf(wrong, t(wrong), ctx);

    expect(ask).toEqual({
      from: 'Ana Cruz', company: expect.stringMatching(/^ALPHA PREMIER/), offer: 'For lease', property: 'Warehouse, 500 sqm', place: 'Shaw Boulevard', contact: 'Liza Ramos', notes: 'Corner lot',
      calls: ['Nov 2, 2026: Asked to call back. Busy, text her'],
    });
    expect(JSON.stringify(ask)).not.toContain('555');
    // However long the notes, what is sent is what the server takes.
    expect(askOf(one({ notes: 'x'.repeat(5000) }), t(one({ notes: 'x'.repeat(5000) })), ctx).notes).toHaveLength(900);
  });

  it('goes to a mobile number or one abroad, never a landline, one found wrong or one nobody can read', () => {
    const s = call(one({ numbers: `${MOBILE}\n${LANDLINE}\n+965 9555 0142\n0918 5?5 0000\n8555 0111` }), 'Wrong number');

    expect(numbersToText(t(one({ numbers: `${MOBILE}\n${LANDLINE}\n(046) 555 0199` })))).toEqual([MOBILE]);
    expect(numbersToText(t(s))).toEqual(['+965 9555 0142']);
    expect(smsLink('+63 917 555 0142', 'Good day, is it open? Yes & no')).toBe('sms:09175550142?&body=Good%20day%2C%20is%20it%20open%3F%20Yes%20%26%20no');
  });

  it('is wanted until the lead is settled', () => {
    expect([one(), call(one(), 'No answer'), call(one(), 'Interested')].map((s) => wantsText(t(s)))).toEqual([true, true, true]);
    expect([call(one(), 'Refused'), markListed(one(), NO, { kind: 'made', link: '' }, ctx).state, one({ numbers: '' })].map((s) => wantsText(t(s)))).toEqual([false, false, false]);
  });

  it('is kept with who drafted it, through calls, until what it says of the property changes', () => {
    const s = keepText(one(), NO, ' Good day po. ', ctx, askOf(one(), t(one()), ctx)).state;

    expect(t(s).text).toEqual({ body: 'Good day po.', at: '2026-11-02 10:00', by: 'Ana Cruz' });
    expect(t(call(s, 'No answer')).text?.body).toBe('Good day po.');
    const draft = tarpDraftOf(t(s));

    expect(saveTarp(s, { ...draft, numbers: '0918 555 0143' }, ctx).record.text?.body).toBe('Good day po.');
    expect(saveTarp(s, { ...draft, place: 'Ortigas' }, ctx).record.text).toBeUndefined();
  });

  it('is dropped when the lead was deleted, or says something else, by the time it is written', () => {
    const ask = askOf(one(), t(one()), ctx);
    const gone = deleteTarp(one(), NO, ctx).state;
    const moved = saveTarp(one(), { ...tarpDraftOf(t(one())), place: 'Ortigas' }, ctx).state;

    for (const s of [gone, moved, call(one(), 'No answer')]) {
      const r = keepText(s, NO, 'Good day po.', ctx, ask);

      expect([r.record, r.state === s]).toEqual([false, true]);
    }

    expect(keepText(one(), NO, '  ', ctx).record).toBe(false);
  });
});

describe('deleting a tarp', () => {
  const photo = (path: string) => ({ name: `${path}.jpg`, path: `tarps/${path}.jpg` });

  it('takes its photos with it, but never one another tarp shows', () => {
    const s = add(one({ photos: [photo('a'), photo('b'), { name: 'not-kept.jpg' }] }), { place: 'Pasig', photos: [photo('b')] }).state;
    const gone = deleteTarp(s, 'PL-2026-0001', ctx);

    expect(photosOnlyOf(gone.state, gone.record)).toEqual(['tarps/a.jpg']);
    const last = deleteTarp(gone.state, 'PL-2026-0002', ctx);

    expect(photosOnlyOf(last.state, last.record)).toEqual(['tarps/b.jpg']);
    expect(tarpsOf(last.state)).toEqual([]);
  });

  it('says so when someone else deleted it first, and nothing more can be done to it', () => {
    const gone = deleteTarp(one(), 'PL-2026-0001', ctx).state;
    const said = 'PL-2026-0001 is no longer here. Someone may have deleted it.';

    expect(refusalOf(() => deleteTarp(gone, 'PL-2026-0001', ctx))?.error).toBe(said);
    expect(refusalOf(() => call(gone, 'No answer'))?.error).toBe(said);
    expect(refusalOf(() => saveTarp(gone, { ...tarpDraftOf(tarpOf(one(), 'PL-2026-0001')!) }, ctx))?.error).toBe(said);
  });
});

describe('numbers in List-It already', () => {
  const answer = (s: TerminalState, folders: string[], number = '09175550142'): Change<number> => keepChecks(s, [{ no: 'PL-2026-0001', found: [{ number, folders }] }], ctx);

  it('says how many listings have them, and offers one as this property', () => {
    const t = tarpOf(answer(one(), [FOLDER, 'not a folder/../x']).state, 'PL-2026-0001')!;
    expect(matchesOf(t)).toEqual([FOLDER]);
    expect(listingDraft(t, FOLDER)).toEqual({ kind: 'had', link: `https://drive.google.com/drive/folders/${FOLDER}` });
    expect(matchText(tarpOf(answer(one(), []).state, 'PL-2026-0001')!)).toBe('None found');
  });

  it('are asked about once a day, while the tarp is open, and an answer about other numbers is dropped', () => {
    const t = (s: TerminalState) => tarpOf(s, 'PL-2026-0001')!;
    expect(needsCheck(t(one()), ctx)).toBe(true);
    expect([needsCheck(t(answer(one(), []).state), ctx), needsCheck(t(answer(one(), []).state), at(3))]).toEqual([false, true]);
    expect(needsCheck(t(call(one(), 'Refused')), ctx)).toBe(false);
    expect(t(answer(one(), [FOLDER], '09995550000').state).check).toBeUndefined();
  });

  it('are not asked about for a number abroad, which can still be called', () => {
    const t = tarpOf(one({ numbers: '+965 9555 0142' }), 'PL-2026-0001')!;

    expect(statusOf(t)).toBe('To call');
    expect(numbersToCheck(t)).toEqual([]);
    expect(needsCheck(t, ctx)).toBe(false);
  });

  it('finds other tarps of the same owner, a landline with or without its 02', () => {
    const s = add(add(one({ numbers: LANDLINE }), { numbers: '8555 0199' }).state, { numbers: MOBILE }).state;
    expect(sameOwner(s, tarpOf(s, 'PL-2026-0001')!).map((t) => t.no)).toEqual(['PL-2026-0002']);
  });
});

describe('the board', () => {
  it('finds by place or by number however it is typed, and puts the soonest call back first', () => {
    let s = one();
    s = add(s, { numbers: LANDLINE, place: 'Pasig' }).state;
    const find = (q: string) => foundTarps(tarpsOf(s), q).map((t) => t.no);
    expect(find('shaw')).toEqual(['PL-2026-0001']);
    expect(find('09175550')).toEqual(['PL-2026-0001']);
    expect(find('+63 917')).toEqual([]);
    expect(find('8555-0199')).toEqual(['PL-2026-0002']);
    s = call(s, 'No answer', { again: '2026-11-04' });
    s = logCall(s, 'PL-2026-0002', { number: LANDLINE, outcome: 'Call back', again: '2026-11-06', note: '' }, ctx).state;
    expect(boardOf(tarpsOf(s)).back.map((t) => t.no)).toEqual(['PL-2026-0001', 'PL-2026-0002']);
  });

  const lead = (s: TerminalState) => tarpOf(s, 'PL-2026-0001')!;

  it('moves a lead by what happened to it: only the calls that lead to the column', () => {
    const t = lead(one({ numbers: `${MOBILE}\n${LANDLINE}` }));

    expect(moveOf(t, 'call')).toBeNull();
    expect(moveOf(t, 'back')).toEqual({ by: 'call', outcomes: ['No answer', 'Call back'] });
    expect(moveOf(t, 'talks')).toEqual({ by: 'call', outcomes: ['Interested'] });
    // A wrong number closes a lead only when it is the last one.
    expect(moveOf(t, 'closed')).toEqual({ by: 'call', outcomes: ['Not available', 'Refused'] });
    expect(moveOf(lead(one()), 'closed')).toEqual({ by: 'call', outcomes: ['Not available', 'Refused', 'Wrong number'] });
    expect(moveOf(t, 'listed')).toEqual({ by: 'listing' });
    expect(moveOf(t, 'unread')).toEqual({ by: 'no', why: 'PL-2026-0001 has a number to call. To take it off, edit the lead.' });
    expect(moveOf(lead(one({ numbers: '' })), 'back')).toEqual({ by: 'number' });
  });

  it('puts every call a move offers in the column it was moved to', () => {
    for (const to of ['back', 'talks', 'closed'] as const) {
      const move = moveOf(lead(one()), to);

      if (move?.by !== 'call') throw new Error(`No call moves a lead to ${to}.`);

      for (const outcome of move.outcomes) expect(columnOf(lead(call(one(), outcome)))).toBe(to);
    }
  });

  it('moves a lead back only by taking back what moved it', () => {
    const talking = call(one(), 'Interested');
    expect(moveOf(lead(talking), 'call')).toEqual({ by: 'undo-call' });
    expect(moveOf(lead(call(talking, 'Refused')), 'call')?.by).toBe('no');
    const listed = lead(markListed(talking, 'PL-2026-0001', { kind: 'made', link: '' }, ctx).state);
    expect(moveOf(listed, 'talks')).toEqual({ by: 'undo-listing' });
    expect(moveOf(listed, 'closed')).toEqual({ by: 'no', why: 'PL-2026-0001 is marked as listed. If it is not, move it back to In talks first.' });
    expect(moveOf(lead(call(one(), 'Wrong number')), 'back')?.by).toBe('no');
  });
});

describe('importing', () => {
  const SHEET = `photo,taken,lat,lng,place,offer,numbers,contact,property,notes,unsure,group,link
IMG_1.jpg,2026-10-30,14.58,121.05,"Shaw Blvd, Mandaluyong",for lease,0917 555 0142;8555 0199,Ana,Warehouse,"Says ""rush""",,A,x
IMG_2.HEIC,2026-10-29,,,,for sale,0917 555 0142,,,,last digit,A,
IMG_3.jpg,soon,900,1,Pasig,both,0918 5?5 0000,,,,yes,,
`;

  const pic = (name: string) => ({ name, path: `tarps/${name.toLowerCase().replace(/\W/g, '')}.jpg` });

  it('reads a sheet: quoted cells, headings in any order, one tarp per group', () => {
    expect(csvCells('a,"b,\n""c"""\r\n\r\nd')).toEqual([['a', 'b,\n"c"'], ['d']]);
    const r = importTarps(emptyState(), sheetRows(SHEET), [pic('IMG_1.jpg'), pic('img_2.jpg')], ctx);
    expect(r.record).toEqual({ added: 2, filled: 0, known: 0 });
    const [second, first] = tarpsOf(r.state);
    expect(first).toMatchObject({
      no: 'PL-2026-0001', offer: 'Lease or sale', numbers: ['0917 555 0142', '8555 0199'], place: 'Shaw Blvd, Mandaluyong', taken: '2026-10-29', spot: { lat: 14.58, lng: 121.05 },
      notes: 'Says "rush"\nHard to read: last digit', photos: [pic('IMG_1.jpg'), pic('img_2.jpg')],
    });
    expect(second).toMatchObject({ no: 'PL-2026-0002', offer: 'Lease or sale', photos: [{ name: 'IMG_3.jpg' }], notes: 'Something on it is hard to read.' });
    expect([second.taken, second.spot, statusOf(second)]).toEqual([undefined, undefined, 'No number']);
    expect(refusalOf(() => sheetRows('name,total\nx,1'))?.error).toContain('photo');
  });

  it('adds nothing twice, and fills in a photo that was missing', () => {
    const first = importTarps(emptyState(), sheetRows(SHEET), [], ctx).state;
    const again = importTarps(first, sheetRows(SHEET), [pic('IMG_1.jpg'), pic('IMG_3.jpg')], ctx);
    expect(again.record).toEqual({ added: 0, filled: 2, known: 0 });
    expect(tarpsOf(again.state).map((t) => t.photos)).toEqual([[pic('IMG_3.jpg')], [pic('IMG_1.jpg'), { name: 'IMG_2.HEIC' }]]);
    const third = importTarps(again.state, sheetRows(SHEET), [pic('IMG_1.jpg'), pic('IMG_3.jpg')], ctx);
    expect(third).toMatchObject({ record: { added: 0, filled: 0, known: 2 }, message: 'Those are all here already.' });
    expect(third.state).toBe(again.state);
    // The photos alone, with no sheet, are known too.
    expect(importTarps(again.state, [], [pic('IMG_1.jpg')], ctx).record).toEqual({ added: 0, filled: 0, known: 1 });
  });

  it('makes a tarp of each photo no sheet names, two photos of one name included', () => {
    const r = importTarps(emptyState(), [], [{ name: 'image.jpg', path: 'tarps/aa.jpg' }, { name: 'image.jpg', path: 'tarps/bb.jpg' }], ctx);
    expect(r.record.added).toBe(2);
    expect(tarpsOf(r.state).map(statusOf)).toEqual(['No number', 'No number']);
    expect(importTarps(r.state, [], [{ name: 'image.jpg', path: 'tarps/cc.jpg' }], ctx).record.added).toBe(1);
  });
});
