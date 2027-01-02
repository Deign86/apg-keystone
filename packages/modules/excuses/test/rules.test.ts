import { describe, expect, it } from 'vitest';
import { companyOf, emptyState, isJsonObject, jsonObjects, KeystoneError, moduleData, sharedOf, toDocuments, type Ctx, type JsonObject, type Member, type TerminalState } from '@keystone/core';
import {
  absencesIn, absencesLine, addressedTo, alsoOut, answerLetter, answerRefusal, APPROVER, approves, bodyDoubt, companyWords, DAYS_BLANK, deleteLetter, departmentFor, earlierLetters, ID, letterDraftBlank, letterDraftOf, letterDraftTitle, letterDocuments, letterLock, letterOf, letterPreview,
  lettersFinding, lettersLine, lettersOf, lettersWaiting, monthAfter, monthBefore, monthName, movedDays, newLetter, nextLetterNo, officeOf, openingOf, paperReceived, paragraphsOf, prints, reasonText, printsSignature, saveOffice, sendLetter, sentLetter, signatoriesOf, signatoriesText, signingLine, waitingLetters, whenText, whose,
  withDays, withdrawLetter, wordsOf, type LetterDraft, type Office,
} from '../src/rules';

// A Monday. Everyone here is made up.
const at = (day: string): Ctx => ({ now: () => new Date(`${day}T10:00:00`) });
const MONDAY = at('2026-11-02');
const as = (who: Member, day = '2026-11-02'): Ctx => ({ ...at(day), who });

const bianca: Member = { uid: 'u-bianca', name: 'Bianca Torres', role: 'marketing-intern' };
const carlo: Member = { uid: 'u-carlo', name: 'Carlo Mendoza', role: 'it-intern' };
const hr: Member = { uid: 'u-hr', name: 'Carmela Reyes', role: 'staff', grants: [APPROVER.field] };
const ceo: Member = { uid: 'u-ceo', name: 'Rafael Villanueva', role: 'owner' };
const known = [bianca, carlo, hr, ceo].map(({ uid, name }) => ({ uid, name }));

const INK = 'data:image/png;base64,iVBORw0KGgo=';
const WHY = 'as I am required to attend my thesis defense at the university';
const OUR_WHY = 'as we are required to attend our thesis defense at the university';

const office: Office = {
  to: { name: 'Carmela Reyes', title: 'HR Officer' }, greeting: 'Dear Ma’am Carmela:',
  noted: { intern: [{ name: 'Carmela Reyes', title: 'HR Officer' }], employee: [{ name: 'Rafael Villanueva', title: 'CEO' }, { name: 'Carmela Reyes', title: 'HR Officer' }] },
};

const start = () => saveOffice(emptyState(), office, as(hr)).state;

const draft = (s: TerminalState, ctx: Ctx, more: Partial<LetterDraft> = {}): LetterDraft => ({ ...newLetter(s, ctx), department: 'Marketing', reason: WHY, signature: INK, ...more });
const send = (s: TerminalState, ctx: Ctx, more: Partial<LetterDraft> = {}) => sendLetter(s, draft(s, ctx, more), ctx, known);

interface Refused { text: string; fields: readonly string[] }

const refused = (f: () => void): Refused => {
  try {
    f();
  } catch (e) {
    if (e instanceof KeystoneError) return { text: e.message, fields: e.fields ?? [] };
    throw e;
  }

  throw new Error('It was not refused.');
};

/** The letters as the state holds them, before a rule reads them. */
const saved = (s: TerminalState): JsonObject[] => {
  const data = moduleData(s, ID);

  return isJsonObject(data) ? jsonObjects(data.letters) : [];
};

describe('writing a letter', () => {
  it('starts for tomorrow, from whoever is signed in, with the department they gave last', () => {
    const s = start();

    expect(newLetter(s, as(bianca))).toMatchObject({ name: 'Bianca Torres', kind: 'intern', department: '', from: '2026-11-03', to: '2026-11-03', span: 'full', signing: 'draw', group: false });
    expect(newLetter(send(s, as(bianca)).state, as(bianca)).department).toBe('Marketing');
    // Someone else's is not offered.
    expect(newLetter(send(s, as(bianca)).state, as(carlo)).department).toBe('');
  });

  it('is numbered, dated and kept for whoever filed it, and the log never says who is absent, when or why', () => {
    const { state, record, message } = send(start(), as(bianca));

    expect(record).toMatchObject({ no: 'EL-2026-0001', date: '2026-11-02', status: 'For Review', uid: 'u-bianca', uids: ['u-bianca'], people: [{ name: 'Bianca Torres', position: '', signature: INK }] });
    expect(message).toBe('EL-2026-0001 sent to HR.');
    expect(state.log[0]).toMatchObject({ mod: 'EL', text: 'EL-2026-0001 sent to HR by Bianca Torres.' });
    expect(JSON.stringify(state.log)).not.toMatch(/thesis|Nov 3|2026-11-03/);
    expect(nextLetterNo(state, as(bianca))).toBe('EL-2026-0002');
    expect(nextLetterNo(state, as(bianca, '2027-01-04'))).toBe('EL-2027-0001');
  });

  it('counts on from the last number given out, though a member sees only their own letters', () => {
    const s = start();
    const cloud: TerminalState = { ...s, ext: { [ID]: { letters: [], last: 'EL-2026-0041' } } };

    expect(send(cloud, as(bianca)).record.no).toBe('EL-2026-0042');
  });

  it('refuses what HR could not act on, naming the field', () => {
    const s = start();
    const no = (more: Partial<LetterDraft>) => refused(() => send(s, as(bianca), more));

    expect(no({ department: ' ' })).toEqual({ text: 'Enter the department.', fields: ['department'] });
    expect(no({ kind: 'employee' }).fields).toEqual(['position']);
    expect(no({ reason: 'as I am sick' })).toEqual({ text: 'Give the reason in 30 to 400 characters.', fields: ['reason'] });
    expect(no({ reason: 'x'.repeat(401) }).fields).toEqual(['reason']);
    expect(no({ signature: '' })).toEqual({ text: 'Sign the letter before sending it.', fields: ['signing'] });
    expect(no({ signing: 'kept' }).text).toBe('Company Details keeps no signature for Bianca Torres. Draw it here, or sign the printed copy.');
    expect(no({ from: '' }).fields).toEqual(['from']);
    // Seven days late is the most: Oct 26 is taken, Oct 25 is not.
    expect(no({ from: '2026-10-25' }).fields).toEqual(['from']);
    expect(send(s, as(bianca), { from: '2026-10-26' }).record.from).toBe('2026-10-26');
    // Anything but a drawn picture is no signature.
    expect(no({ signature: 'data:image/svg+xml;utf8,<svg/>' }).fields).toEqual(['signing']);
    expect(no({ signature: `data:image/png;base64,${'A'.repeat(100_001)}` }).text).toMatch(/too large/);
  });

  it('counts several days by their weekdays, from 1 to 60', () => {
    const s = start();
    const days = (from: string, to: string) => ({ span: 'multi' as const, from, to });

    // Thursday to Tuesday is 4 weekdays.
    expect(openingOf(send(s, as(bianca), days('2026-11-05', '2026-11-10')).record).when).toBe('from Thursday, November 05, 2026 to Tuesday, November 10, 2026 (4 days) ');
    expect(refused(() => send(s, as(bianca), days('2026-11-07', '2026-11-08'))).text).toMatch(/weekend/);
    expect(refused(() => send(s, as(bianca), days('2026-11-05', '2026-11-05'))).fields).toEqual(['to']);
    // 12 weeks from a Monday to a Friday are 60; one more weekday is refused, and so is a mistyped year.
    expect(send(s, as(bianca), days('2026-11-09', '2027-01-29')).record.to).toBe('2027-01-29');
    expect(refused(() => send(s, as(bianca), days('2026-11-09', '2027-02-01'))).text).toMatch(/at most 60 weekdays/);
    expect(refused(() => send(s, as(bianca), days('2026-11-09', '9026-11-10'))).text).toMatch(/at most 60 weekdays/);
  });

  it('never lets one person be absent twice for the same half day', () => {
    const s = send(start(), as(bianca), { span: 'half', half: 'morning', from: '2026-11-05' }).state;

    expect(refused(() => send(s, as(bianca), { from: '2026-11-05' }))).toEqual({ text: 'Bianca Torres already has a letter for Nov 5, 2026, morning: EL-2026-0001, for review.', fields: ['from'] });
    expect(refused(() => send(s, as(bianca), { span: 'multi', from: '2026-11-04', to: '2026-11-06' })).fields).toEqual(['from']);
    // The other half is free, and so is the day once the letter is withdrawn.
    expect(send(s, as(bianca), { span: 'half', half: 'afternoon', from: '2026-11-05' }).record.no).toBe('EL-2026-0002');
    expect(send(withdrawLetter(s, 'EL-2026-0001', as(bianca)).state, as(bianca), { from: '2026-11-05' }).record.no).toBe('EL-2026-0002');
  });

  it('is from whoever is signed in, whatever the form holds, but for an approver filing for someone', () => {
    const s = start();

    expect(send(s, as(bianca), { name: 'Carlo Mendoza' }).record.people[0].name).toBe('Bianca Torres');
    const filed = send(s, as(hr), { name: 'Lito Cruz' }).record;

    // Lito has no account: HR filed it and nobody else is sent it.
    expect(filed).toMatchObject({ uid: 'u-hr', uids: [], people: [{ name: 'Lito Cruz' }] });
    // Carlo has one, so he reads the letter HR filed for him.
    expect(send(s, as(hr), { name: 'Carlo Mendoza' }).record).toMatchObject({ uid: 'u-hr', uids: ['u-carlo'] });
  });

  it('is signed with a kept signature only by the one it is kept for', () => {
    const s = start();
    const kept: TerminalState = { ...s, company: { ...companyOf(s), signatures: { 'CARLO MENDOZA': INK } } };

    expect(newLetter(kept, as(carlo)).signing).toBe('kept');
    expect(send(kept, as(carlo), { signing: 'kept' }).record.people[0]).toEqual({ name: 'Carlo Mendoza', position: '' });
    expect(refused(() => send(kept, as(hr), { name: 'Carlo Mendoza', signing: 'kept' })).text).toMatch(/^Only Carlo Mendoza signs/);
  });
});

describe('a group\'s letter', () => {
  const others = [{ name: 'Carlo Mendoza', position: '', signature: INK }, { name: 'Nina Aquino', position: '', signature: INK }];
  const group = { group: true, others, reason: OUR_WHY };

  it('is for up to six, and everyone on it with an account reads it', () => {
    const l = send(start(), as(bianca), group).record;

    expect(whose(l)).toBe('Bianca Torres and 2 others');
    // Nina has no account.
    expect(l.uids).toEqual(['u-bianca', 'u-carlo']);
    expect(refused(() => send(start(), as(bianca), { ...group, others: Array.from({ length: 6 }, (_, i) => ({ name: `Person ${'ABCDEF'[i]}`, position: '', signature: INK })) })).text).toBe('One letter is for at most 6 people.');
  });

  it('needs every name once and every signature, unless they sign the printed copy', () => {
    const no = (list: LetterDraft['others'], more: Partial<LetterDraft> = {}) => refused(() => send(start(), as(bianca), { ...group, others: list, ...more }));

    expect(no([])).toEqual({ text: 'Add at least one other person, or choose “One person”.', fields: ['group'] });
    expect(no([{ name: '', position: '', signature: '' }]).fields).toEqual(['others.0.name']);
    expect(no([others[0], { ...others[0], name: 'carlo  mendoza' }])).toMatchObject({ fields: ['others.1.name'] });
    expect(no([{ ...others[0], name: 'Bianca Torres' }]).text).toBe('Bianca Torres is on the letter twice.');
    expect(no([others[0], { ...others[1], signature: '' }]).text).toBe('Nina Aquino still has to sign.');
    expect(no([{ ...others[0] }], { kind: 'employee', position: 'Associate' }).fields).toEqual(['others.0.position']);
    const byHand = send(start(), as(bianca), { ...group, signing: 'hand' }).record;

    expect(byHand.people.some((p) => p.signature)).toBe(false);
  });

  it('gives no account to a name two people share', () => {
    const two = [...known, { uid: 'u-carlo-2', name: 'Carlo Mendoza' }];

    expect(sendLetter(start(), draft(start(), as(bianca), group), as(bianca), two).record.uids).toEqual(['u-bianca']);
  });

  it('counts each of them absent: none may have another letter for the day', () => {
    const s = send(start(), as(bianca), group).state;

    expect(refused(() => send(s, as(carlo))).text).toMatch(/^Carlo Mendoza already has a letter for Nov 3, 2026/);
  });

  it('is changed only by whoever filed it', () => {
    const s = send(start(), as(bianca), group).state;
    const l = letterOf(s, 'EL-2026-0001')!;

    expect(letterLock(l, as(bianca))).toBeNull();
    expect(letterLock(l, as(carlo))).toBe('Only whoever filed EL-2026-0001 can change it.');
    expect(refused(() => withdrawLetter(s, l.no, as(carlo))).text).toBe('Only whoever filed EL-2026-0001 can change it.');
    expect(refused(() => sendLetter(s, letterDraftOf(l), as(carlo), known)).text).toBe('Only whoever filed EL-2026-0001 can change it.');
  });
});

describe('HR\'s answer', () => {
  it('is given by the CEO or whoever they made an approver, and never by an approver on their own letter', () => {
    const s = send(start(), as(bianca)).state;
    const l = letterOf(s, 'EL-2026-0001')!;

    expect([hr, ceo, bianca, carlo].map((m) => approves(as(m)))).toEqual([true, true, false, false]);
    expect(answerRefusal(l, as(hr))).toBeNull();
    expect(answerRefusal(l, as(carlo))).toMatch(/^HR answers/);
    expect(answerRefusal(l, MONDAY)).toMatch(/nobody signs in/);
    expect(refused(() => answerLetter(s, l.no, 'Approved', '', as(bianca))).text).toMatch(/^HR answers/);
    const own = send(start(), as(hr)).record;

    expect(answerRefusal(own, as(hr))).toMatch(/another approver or the CEO/);
    expect(answerRefusal(own, as(ceo))).toBeNull();
    // One HR filed for somebody else is theirs to answer.
    expect(answerRefusal(send(start(), as(hr), { name: 'Lito Cruz' }).record, as(hr))).toBeNull();
  });

  it('approves, and keeps who the letter was addressed to and noted by that day', () => {
    const s = send(start(), as(bianca)).state;
    const done = answerLetter(s, 'EL-2026-0001', 'Approved', '', as(hr));

    expect(done.record).toMatchObject({ status: 'Approved', decision: { by: 'Carmela Reyes', uid: 'u-hr', at: '2026-11-02 10:00' }, office });
    expect(done.state.log[0].text).toBe('EL-2026-0001 approved by Carmela Reyes.');
    const later = saveOffice(done.state, { ...office, to: { name: 'Ines Navarro', title: 'HR Officer' } }, as(ceo)).state;

    expect(letterOf(later, 'EL-2026-0001')?.office?.to.name).toBe('Carmela Reyes');
    expect(refused(() => answerLetter(done.state, 'EL-2026-0001', 'Declined', 'No', as(hr))).text).toBe('EL-2026-0001 is already approved.');
    expect(refused(() => withdrawLetter(done.state, 'EL-2026-0001', as(bianca))).text).toMatch(/can no longer be changed/);
  });

  it('returns with what to change; sent again, the letter waits for a new answer and keeps the last one', () => {
    const s = send(start(), as(bianca)).state;

    expect(refused(() => answerLetter(s, 'EL-2026-0001', 'Returned', ' ', as(hr)))).toEqual({ text: 'Write what to change before returning it.', fields: ['note'] });
    const back = answerLetter(s, 'EL-2026-0001', 'Returned', 'Add the time.', as(hr)).state;
    const again = sendLetter(back, { ...letterDraftOf(letterOf(back, 'EL-2026-0001')!), reason: `${WHY} at 9:00 AM` }, as(bianca, '2026-11-03'), known);

    expect(again.record).toMatchObject({ no: 'EL-2026-0001', date: '2026-11-02', status: 'For Review', returned: { note: 'Add the time.' } });
    expect(again.record).not.toHaveProperty('decision');
    expect(again.message).toBe('EL-2026-0001 sent to HR again.');
    // Taken back instead, it carries no answer beside it either, which firestore.rules require.
    expect(withdrawLetter(back, 'EL-2026-0001', as(bianca)).record).not.toHaveProperty('decision');
  });

  it('approves a hand-signed letter only once the paper copy is in, and asks again after a change', () => {
    const s = send(start(), as(bianca), { signing: 'hand' }).state;

    expect(refused(() => answerLetter(s, 'EL-2026-0001', 'Approved', '', as(hr))).text).toBe('Mark the paper copy of EL-2026-0001 as received first.');
    const paper = paperReceived(s, 'EL-2026-0001', as(hr)).state;

    expect(answerLetter(paper, 'EL-2026-0001', 'Approved', '', as(hr)).record.status).toBe('Approved');
    expect(sendLetter(paper, letterDraftOf(letterOf(paper, 'EL-2026-0001')!), as(bianca), known).record).not.toHaveProperty('paperIn');
    expect(refused(() => paperReceived(s, 'EL-2026-0001', as(bianca))).text).toMatch(/^HR answers/);
  });

  it('prints from the moment it is sent, and no longer once it is declined or withdrawn', () => {
    const statuses = ['For Review', 'Returned', 'Approved', 'Declined', 'Withdrawn'] as const;

    expect(statuses.map((status) => prints({ status }))).toEqual([true, true, true, false, false]);
  });

  it('needs somebody to address letters to, and never excuses one person twice', () => {
    const none = send(emptyState(), as(bianca)).state;

    expect(refused(() => answerLetter(none, 'EL-2026-0001', 'Approved', '', as(hr))).text).toMatch(/Letter settings/);
    // Carlo's letter never showed on Bianca's computer, so hers for both was sent; HR sees both.
    const one = answerLetter(send(start(), as(carlo)).state, 'EL-2026-0001', 'Approved', '', as(hr)).state;
    const hers = send({ ...start(), ext: { [ID]: { last: 'EL-2026-0001', letters: [] } } }, as(bianca), { group: true, reason: OUR_WHY, others: [{ name: 'Carlo Mendoza', position: '', signature: INK }] }).record;
    const both: TerminalState = { ...one, ext: { [ID]: { office, letters: [...saved(one), JSON.parse(JSON.stringify(hers))] } } };

    expect(refused(() => answerLetter(both, hers.no, 'Approved', '', as(hr))).text).toBe('Carlo Mendoza is already excused on Nov 3, 2026, in EL-2026-0001.');
  });

  it('sees the people\'s earlier letters and who else is out', () => {
    let s = answerLetter(send(start(), as(bianca)).state, 'EL-2026-0001', 'Approved', '', as(hr)).state;

    s = answerLetter(send(s, as(carlo), { from: '2026-11-05' }).state, 'EL-2026-0002', 'Approved', '', as(hr)).state;
    const l = send(s, as(bianca), { from: '2026-11-05' }).record;

    expect(earlierLetters(s, l)).toBe('1 approved, the last for Nov 3, 2026');
    expect(alsoOut(s, l)).toBe('Carlo Mendoza');
    expect(alsoOut(s, { ...l, from: '2026-11-06', to: '2026-11-06' })).toBe('Nobody else');
  });
});

describe('what the interns\' apps are told', () => {
  const told = (s: TerminalState) => toDocuments(s, { [ID]: letterDocuments }).filter((d) => d.collection === 'el').map((d) => sharedOf(d, { [ID]: letterDocuments })?.tells);

  it('is nothing until HR approves, and then who and when, never why', () => {
    const waits = send(start(), as(bianca), { from: '2026-11-05', to: '2026-11-05' }).state;

    expect(told(waits)).toEqual([null]);
    expect(told(answerLetter(waits, 'EL-2026-0001', 'Declined', 'Exams are over.', as(hr)).state)).toEqual([null]);
    const approved = told(answerLetter(waits, 'EL-2026-0001', 'Approved', '', as(hr)).state);

    expect(approved).toEqual([{ no: 'EL-2026-0001', names: ['Bianca Torres'], uids: ['u-bianca'], from: '2026-11-05', to: '2026-11-05' }]);
    expect(JSON.stringify(approved)).not.toMatch(/thesis|Academic|Marketing/);
  });

  it('says which half of the day', () => {
    const half = send(start(), as(bianca), { from: '2026-11-05', to: '2026-11-05', span: 'half', half: 'afternoon' }).state;

    expect(told(answerLetter(half, 'EL-2026-0001', 'Approved', '', as(hr)).state)).toEqual([expect.objectContaining({ half: 'afternoon' })]);
  });
});

describe('what is saved', () => {
  it('leaves every other letter exactly as it was read, so nobody\'s save writes someone else\'s', () => {
    const odd: JsonObject = { reason: 'kept in another order', no: 'EL-2026-0001', from: '2026-10-01', status: 'Approved', fromANewerKeystone: { a: 1 } };
    const s: TerminalState = { ...start(), ext: { [ID]: { letters: [odd], last: 'EL-2026-0001' } } };
    const after = send(s, as(bianca)).state;

    expect(saved(after)).toEqual([odd, expect.objectContaining({ no: 'EL-2026-0002' })]);
    expect(saved(after)[0]).toBe(odd);
  });

  it('reads damaged data as what it can', () => {
    const s: TerminalState = { ...emptyState(), ext: { [ID]: { letters: [{ no: 'EL-2026-0001', people: 'x', status: 'Nonsense', span: 7 }, 'junk'], office: 4 } } };

    expect(lettersOf(s)).toEqual([expect.objectContaining({ no: 'EL-2026-0001', people: [], status: 'For Review', span: 'full' })]);
    expect(whose(lettersOf(s)[0])).toBe('');
    expect(officeOf(s).to.name).toBe('');
    expect(lettersOf({ ...emptyState(), ext: { [ID]: 'x' } })).toEqual([]);
  });

  it('deletes only for the CEO, and never gives the number again', () => {
    const s = send(start(), as(bianca)).state;

    expect(refused(() => deleteLetter(s, 'EL-2026-0001', as(hr))).text).toBe('Only the CEO deletes excuse letters.');
    const gone = deleteLetter(s, 'EL-2026-0001', as(ceo)).state;

    expect(lettersOf(gone)).toEqual([]);
    expect(nextLetterNo(gone, as(bianca))).toBe('EL-2026-0002');
    expect(officeOf(gone)).toEqual(office);
  });
});

describe('who letters go to', () => {
  it('is set by an approver or the CEO, with a name, a title and a greeting', () => {
    const s = emptyState();
    const no = (o: Partial<Office>) => refused(() => saveOffice(s, { ...office, ...o }, as(hr)));

    expect(refused(() => saveOffice(s, office, as(bianca))).text).toMatch(/^Only the CEO/);
    expect(no({ to: { name: '', title: 'HR Officer' } }).fields).toEqual(['to.name']);
    expect(no({ to: { name: 'Ana', title: '' } }).fields).toEqual(['to.title']);
    expect(no({ greeting: ' ' }).fields).toEqual(['greeting']);
    expect(no({ noted: { intern: [{ name: '', title: 'CEO' }], employee: [] } }).fields).toEqual(['noted.intern.0.name']);
    // An empty line is left out.
    expect(saveOffice(s, { ...office, noted: { intern: [{ name: '', title: '' }], employee: [] } }, as(ceo)).record.noted.intern).toEqual([]);
  });
});

describe('how a letter reads', () => {
  const base = letterPreview(start(), draft(start(), as(bianca)), as(bianca));
  
  const full = (l: typeof base) => {
    const o = openingOf(l);

    return `${o.asks}${o.when}${o.reason}`;
  };


  it('is the company\'s Notice of Absence, for an intern, an employee and a group', () => {
    expect(full(base)).toBe('I am respectfully requesting permission to take a leave of absence on Tuesday, November 03, 2026 as I am required to attend my thesis defense at the university.');
    expect(full({ ...base, kind: 'employee' })).toBe('I am writing to respectfully request permission to be absent from work tomorrow, Tuesday, November 03, 2026, as I am required to attend my thesis defense at the university.');
    expect(full({ ...base, kind: 'employee', from: '2026-11-05', span: 'half', half: 'afternoon', hours: '1:00 PM to 5:00 PM' })).toMatch(/absent from work on the afternoon of Thursday, November 05, 2026 \(1:00 PM to 5:00 PM\), as/);
    expect(full({ ...base, kind: 'employee', span: 'multi', from: '2026-11-04', to: '2026-11-06' })).toMatch(/absent from work for 3 days, from Wednesday, November 04, 2026 to Friday, November 06, 2026, as/);
    const two = { ...base, people: [...base.people, { name: 'Carlo Mendoza', position: '' }], reason: 'As we have our exams that day, all of us.' };

    expect(full(two)).toBe('We are respectfully requesting permission to take a leave of absence on Tuesday, November 03, 2026 as we have our exams that day, all of us.');
    expect(wordsOf(two).sorry).toMatch(/^We kindly .* our absence .* our pending tasks/);
    expect(wordsOf(base).sorry).toMatch(/^I kindly .* my absence/);
  });

  it('leaves blank what is not given yet, and says the days and the reason on their own', () => {
    expect(openingOf({ ...base, from: '', reason: '' })).toMatchObject({ when: '', reason: '' });
    expect(reasonText(base)).toBe('I am required to attend my thesis defense at the university.');
    expect(whenText({ ...base, span: 'half', half: 'morning' })).toBe('Nov 3, 2026, morning');
  });
});

describe('what it tells the rest of Keystone', () => {
  it('tells an approver what waits, soonest first, and a member only what came back to them', () => {
    const s = send(send(start(), as(bianca), { from: '2026-11-10' }).state, as(carlo)).state;

    expect(lettersFinding(s, as(hr))?.text).toBe('2 excuse letters wait for you, the first for an absence tomorrow.');
    expect(lettersWaiting(s, as(hr)).map((w) => w.no)).toEqual(['EL-2026-0002', 'EL-2026-0001']);
    expect(lettersFinding(s, as(bianca))).toBeNull();
    expect(lettersLine(send(start(), as(bianca)).state, as(bianca))).toBe('1 letter is with HR.');
    const back = answerLetter(s, 'EL-2026-0001', 'Returned', 'Which day?', as(hr)).state;

    expect(lettersFinding(back, as(bianca))?.text).toBe('HR returned EL-2026-0001: it needs a change before they can approve it.');
    expect(lettersWaiting(back, as(bianca))).toEqual([expect.objectContaining({ no: 'EL-2026-0001', status: 'Returned' })]);
    expect(lettersWaiting(back, as(hr)).map((w) => w.no)).toEqual(['EL-2026-0002']);
  });

  it('keeps a draft once something is written, and never names the reason in the list', () => {
    const d = newLetter(start(), as(bianca));

    expect(letterDraftBlank(d)).toBe(true);
    expect(letterDraftBlank({ ...d, reason: 'as' })).toBe(false);
    expect(letterDraftTitle({ ...d, reason: 'as I am sick' })).toBe('Letter for Nov 3, 2026');
  });
});

describe('the calendar', () => {
  const out = (s: TerminalState, month = '2026-11') => absencesIn(s, month).filter((d) => d.letters.length).map((d) => `${d.date} ${d.letters.map(whose).join(' + ')}`);

  it('names a month, and the ones beside it over a year\'s end', () => {
    expect([monthName('2026-11'), monthBefore('2027-01'), monthAfter('2026-12'), monthAfter('2027-01'), monthAfter('2027-02')]).toEqual(['November 2026', '2026-12', '2027-01', '2027-02', '2027-03']);
    expect(absencesIn(start(), '2028-02')).toHaveLength(29);
  });

  it('marks every weekday a letter takes, in each month it reaches, and leaves the weekend out', () => {
    const s = send(start(), as(bianca), { span: 'multi', from: '2026-11-27', to: '2026-12-01' }).state;

    expect(out(s)).toEqual(['2026-11-27 Bianca Torres', '2026-11-30 Bianca Torres']);
    expect(out(s, '2026-12')).toEqual(['2026-12-01 Bianca Torres']);
  });

  it('shows a letter waiting or approved, and none returned, declined or withdrawn', () => {
    const one = send(start(), as(bianca));
    const { state } = send(one.state, as(carlo));
    const { no } = one.record;

    expect(out(state)).toEqual(['2026-11-03 Bianca Torres + Carlo Mendoza']);
    expect(out(answerLetter(state, no, 'Approved', '', as(hr)).state)).toEqual(['2026-11-03 Bianca Torres + Carlo Mendoza']);
    expect(out(answerLetter(state, no, 'Returned', 'Add the time.', as(hr)).state)).toEqual(['2026-11-03 Carlo Mendoza']);
    expect(out(answerLetter(state, no, 'Declined', 'No.', as(hr)).state)).toEqual(['2026-11-03 Carlo Mendoza']);
    expect(out(withdrawLetter(state, no, as(bianca)).state)).toEqual(['2026-11-03 Carlo Mendoza']);
  });

  it('counts people, not letters, and never tells a member that nobody is absent', () => {
    let s = send(start(), as(bianca)).state;

    s = answerLetter(s, 'EL-2026-0001', 'Approved', '', as(hr)).state;
    s = send(s, as(bianca), { from: '2026-11-05', to: '2026-11-05' }).state;
    expect(absencesLine(s, '2026-11', as(hr))).toBe('1 person absent on 2 letters. 1 letter still waits for HR.');
    expect(absencesLine(s, '2026-12', as(hr))).toBe('Nobody has a letter for this month.');
    expect(absencesLine(s, '2026-11', as(bianca))).toBe('You are on 2 letters this month. 1 letter still waits for HR. Only HR and the CEO see everyone’s.');
    expect(absencesLine(s, '2026-12', as(bianca))).toBe('You are on no letter this month. Only HR and the CEO see everyone’s.');
  });
});

describe('who a letter is addressed to (docs/adr/0103)', () => {
  const both = { to: [{ name: 'Rafael Villanueva', title: 'President' }, { name: 'Carmela Reyes', title: 'HR Officer' }], greeting: 'Dear Sir Rafael and Ma’am Carmela:' };
  const set = () => saveOffice(start(), { ...office, employee: both }, as(hr)).state;
  const rosa: Member = { uid: 'u-rosa', name: 'Rosa Lim', role: 'marketing', worksAs: 'employee' };
  const gio: Member = { uid: 'u-gio', name: 'Gio Sy', role: 'intern', worksAs: 'intern' };
  const accounts = [...known, rosa, gio].map((k) => ({ ...k }));

  it('follows the account, whatever the form holds', () => {
    const s = set();
    const hers = sendLetter(s, draft(s, as(rosa), { kind: 'intern', position: 'Designer' }), as(rosa), accounts).record;
    const his = sendLetter(s, draft(s, as(gio), { kind: 'employee' }), as(gio), accounts).record;

    expect(newLetter(s, as(rosa)).kind).toBe('employee');
    expect([hers.kind, his.kind]).toEqual(['employee', 'intern']);
    expect(addressedTo(hers, officeOf(s))).toEqual(both);
    expect(addressedTo(his, officeOf(s))).toEqual({ to: [office.to], greeting: office.greeting });
    // The accounts as read now go before what the sign-in said.
    expect(sendLetter(s, draft(s, as(gio), { position: 'IT Head' }), as(gio), [{ ...gio, worksAs: 'employee' }]).record.kind).toBe('employee');
    // For someone else, their account's; one that says nothing leaves it to whoever writes the letter.
    expect(sendLetter(s, draft(s, as(hr), { name: 'Rosa Lim', position: 'Designer' }), as(hr), accounts).record.kind).toBe('employee');
    expect(sendLetter(s, draft(s, as(bianca), { kind: 'employee', position: 'Cashier' }), as(bianca), accounts).record.kind).toBe('employee');
  });

  it('refuses a group of an employee and an intern', () => {
    const s = set();
    const group = draft(s, as(rosa), { position: 'Designer', group: true, others: [{ name: 'Gio Sy', position: 'Intern', signature: INK }] });

    expect(refused(() => sendLetter(s, group, as(rosa), accounts))).toEqual({
      text: 'Gio Sy is an intern and Rosa Lim an employee, so their letters go to different people. Send one for each.', fields: ['others.0.name'],
    });
  });

  it('approves an employee\'s only once their addressees are set, and keeps them', () => {
    const before = start();
    const one = sendLetter(before, draft(before, as(rosa), { position: 'Designer' }), as(rosa), accounts);

    expect(addressedTo(one.record, officeOf(before)).to).toEqual([]);
    expect(refused(() => answerLetter(one.state, one.record.no, 'Approved', '', as(hr))).text).toBe('Set who employees’ letters go to first, under Letter settings.');
    const ready = saveOffice(one.state, { ...office, employee: both }, as(hr)).state;
    const done = answerLetter(ready, one.record.no, 'Approved', '', as(hr));
    const later = saveOffice(done.state, office, as(hr)).state;

    expect(addressedTo(letterOf(later, one.record.no)!, officeOf(later))).toEqual(both);
    // One approved before employees had their own keeps the one it was addressed to.
    expect(addressedTo({ kind: 'employee', office }, officeOf(ready)).to).toEqual([office.to]);
  });

  it('needs a title and a greeting with the names, and leaves employees\' out when none is given', () => {
    const no = (employee: Office['employee']) => refused(() => saveOffice(emptyState(), { ...office, employee }, as(hr))).fields;
    const blank = { name: '', title: '' };

    expect(no({ to: [{ name: 'Ana', title: '' }], greeting: 'Dear Ana:' })).toEqual(['employee.to.0.title']);
    expect(no({ to: [{ name: '', title: 'President' }], greeting: 'Dear Ana:' })).toEqual(['employee.to.0.name']);
    expect(no({ to: both.to, greeting: '' })).toEqual(['employee.greeting']);
    expect(no({ to: [blank], greeting: 'Dear Ana:' })).toEqual(['employee.to.0.name']);
    expect(saveOffice(emptyState(), { ...office, employee: { to: [blank], greeting: '' } }, as(hr)).record).not.toHaveProperty('employee');
  });
});

describe('who signs for a department (docs/adr/0106)', () => {
  const itHead: Member = { uid: 'u-it', name: 'Gio Sy', role: 'it-intern', grants: [APPROVER.field] };

  const departments = [
    { department: 'IT', name: 'Gio Sy', title: 'IT Head' }, { department: 'Marketing', name: 'Rosa Lim', title: 'Marketing Head' }, { department: 'HR', name: '', title: '' },
  ];

  const set = () => {
    const s = saveOffice(start(), { ...office, departments }, as(hr)).state;

    return { ...s, company: { ...companyOf(s), signatures: { 'GIO SY': INK, 'CARMELA REYES': INK } } };
  };

  const who = (l: Parameters<typeof signatoriesOf>[0], s = set()) => signatoriesOf(l, officeOf(s)).map((o) => o.name);

  it('is whoever the department names, then whoever notes every letter, and never someone on it', () => {
    const one = send(set(), as(bianca), { department: 'it' }).record;

    expect(who(one)).toEqual(['Gio Sy', 'Carmela Reyes']);
    expect(who({ ...one, department: 'Marketing' })).toEqual(['Rosa Lim', 'Carmela Reyes']);
    expect(who({ ...one, department: 'HR' })).toEqual(['Carmela Reyes']);
    expect(who({ ...one, department: 'Legal' })).toEqual(['Carmela Reyes']);
    expect(who({ ...one, people: [{ name: 'Gio Sy', position: '' }] })).toEqual(['Carmela Reyes']);
    // An employee's is signed only by those who note employees' letters, whatever the department.
    expect(who({ ...one, kind: 'employee' })).toEqual(['Rafael Villanueva', 'Carmela Reyes']);
    // One approved before departments had signatories keeps whom it had.
    expect(who({ ...one, office })).toEqual(['Carmela Reyes']);
  });

  it('leaves every signatory to sign by hand, and holds nothing up for it (docs/adr/0107)', () => {
    const s = send(set(), as(bianca), { department: 'IT' }).state;
    const l = letterOf(s, 'EL-2026-0001')!;

    expect(signingLine(s, l)).toBe('To be signed by hand on the printed letter: Gio Sy, Carmela Reyes.');
    const done = answerLetter(s, l.no, 'Approved', '', as(hr)).state;
    const approved = letterOf(done, l.no)!;

    expect(approved.byHand).toBe(true);
    expect(['Gio Sy', 'Carmela Reyes'].some((name) => printsSignature(approved, name))).toBe(false);
    // One approved before this keeps the signature it was approved with.
    expect(printsSignature({ ...approved, byHand: undefined }, 'Carmela Reyes')).toBe(true);
    expect(signingLine(saveOffice(s, { ...office, noted: { intern: [], employee: [] } }, as(hr)).state, l)).toBe('Nobody is under “Noted by”, so nobody signs it for the company.');
  });

  it('is picked from the departments set, and one given before that is not among them is asked for again', () => {
    const s = send(set(), as(bianca), { department: 'it' }).state;

    expect(newLetter(s, as(bianca)).department).toBe('IT');
    expect(newLetter(send(set(), as(bianca), { department: 'Sales' }).state, as(bianca)).department).toBe('');
  });

  it('starts a letter in the department on the account, as Letter settings name it (docs/adr/0108)', () => {
    const s = send(set(), as(bianca), { department: 'Marketing' }).state;
    const inIt = { ...bianca, departments: ['it'] };

    expect(newLetter(s, as(inIt)).department).toBe('IT');
    // The accounts as read now go before what the sign-in said.
    expect(newLetter(s, as(inIt), [{ ...inIt, departments: ['HR'] }]).department).toBe('HR');
    // In two, the one given last if it is among them, and else theirs to pick.
    expect(newLetter(s, as({ ...bianca, departments: ['HR', 'Marketing'] })).department).toBe('Marketing');
    expect(newLetter(s, as({ ...bianca, departments: ['HR', 'IT'] })).department).toBe('');
    expect(newLetter(s, as(bianca)).department).toBe('Marketing');
    expect(departmentFor(s, 'Bianca Torres', [inIt])).toBe('IT');
    expect(departmentFor(s, 'Bianca Torres', known)).toBe('');
    expect(departmentFor(s, 'Nobody Here', known)).toBeUndefined();
  });

  it('needs the department and the name a title goes with, and stays one page', () => {
    const no = (x: Office['departments']) => refused(() => saveOffice(emptyState(), { ...office, departments: x }, as(hr)));

    expect(no([{ department: '', name: 'Gio Sy', title: '' }]).fields).toEqual(['departments.0.department']);
    expect(no([{ department: 'IT', name: '', title: 'IT Head' }]).fields).toEqual(['departments.0.name']);
    expect(no(['Ana', 'Ben', 'Caloy', 'Dina'].map((name) => ({ department: 'IT', name, title: 'Head' }))).text).toBe('At most 4 people sign a letter, and IT’s would have more.');
    expect(saveOffice(emptyState(), { ...office, departments: [{ department: '', name: '', title: '' }] }, as(hr)).record).not.toHaveProperty('departments');
  });
});

describe('a letter already sent outside Keystone (docs/adr/0103)', () => {
  const original = { name: 'letter.pdf', data: 'data:application/pdf;base64,JVBERi0=' };
  const file = (s: TerminalState, more: Partial<LetterDraft> = {}, ctx = as(bianca)) => sendLetter(s, { ...sentLetter(s, ctx), department: 'IT', from: '2026-09-01', sentOn: '2026-08-31', original, ...more }, ctx, known);

  it('is put on file unsigned, for days long past, and waits for nobody', () => {
    const { state, record, message } = file(start());

    expect(record).toMatchObject({ no: 'EL-2026-0001', date: '2026-08-31', status: 'On file', uid: 'u-bianca', uids: ['u-bianca'], original });
    expect(message).toBe('EL-2026-0001 saved. Nothing was sent to HR.');
    expect(state.log[0].text).toBe('EL-2026-0001 put on file by Bianca Torres, sent outside Keystone.');
    expect(letterOf(state, record.no)).toEqual(record);
    expect(waitingLetters(state)).toEqual([]);
    expect(lettersWaiting(state, as(hr))).toEqual([]);
    expect(lettersFinding(state, as(hr))).toBeNull();
    expect(lettersLine(state, as(hr))).toBe('No letter waits for HR.');
    expect(answerRefusal(record, as(hr))).toBe('EL-2026-0001 is already on file.');
    expect(prints(record)).toBe(false);
    // The cloud's rules know only the statuses a letter had: it is kept as one of those.
    expect(saved(state)[0]).toMatchObject({ status: 'For Review', onFile: true });
  });

  it('marks the calendar and holds its days, until its filer withdraws it', () => {
    const { state } = file(start(), { from: '2026-11-04', to: '2026-11-04', sentOn: '2026-11-02' });

    expect(absencesIn(state, '2026-11').find((d) => d.date === '2026-11-04')?.letters.map((l) => l.status)).toEqual(['On file']);
    expect(refused(() => send(state, as(bianca), { from: '2026-11-04' })).text).toBe('Bianca Torres already has a letter for Nov 4, 2026: EL-2026-0001, on file.');
    expect(refused(() => withdrawLetter(state, 'EL-2026-0001', as(hr))).text).toBe('EL-2026-0001 is changed only by whoever saved it.');
    expect(send(withdrawLetter(state, 'EL-2026-0001', as(bianca)).state, as(bianca), { from: '2026-11-04' }).record.no).toBe('EL-2026-0002');
  });

  it('is changed by its filer, and stays on file', () => {
    const { state, record } = file(start());
    const again = sendLetter(state, { ...letterDraftOf(record), department: 'Marketing' }, as(bianca), known);

    expect(again.record).toMatchObject({ no: record.no, date: '2026-08-31', department: 'Marketing', status: 'On file', original });
    expect(again.message).toBe('EL-2026-0001 saved.');
  });

  it('needs the day it was sent, and the original or why', () => {
    const no = (more: Partial<LetterDraft>) => refused(() => file(start(), more)).fields;

    expect(no({ sentOn: '' })).toEqual(['sentOn']);
    expect(no({ sentOn: '2026-11-03' })).toEqual(['sentOn']);
    expect(no({ original: undefined })).toEqual(['original', 'reason']);
    expect(no({ original: { name: 'big.pdf', data: `data:application/pdf;base64,${'A'.repeat(840_000)}` } })).toEqual(['original']);
    expect(file(start(), { original: undefined, reason: 'as I was sick' }).record.reason).toBe('as I was sick');
    // Anything but a PDF or a photo is never kept as one.
    expect(letterOf(file(start(), { original: { name: 'x.html', data: 'data:text/html;base64,PGI+' }, reason: 'as I was sick' }).state, 'EL-2026-0001')).not.toHaveProperty('original');
  });

  it('is never saved as a draft, which would keep its file twice', () => {
    expect(letterDraftBlank({ ...sentLetter(start(), as(bianca)), reason: WHY, original })).toBe(true);
  });
});

describe('a letter in its own words (docs/adr/0109)', () => {
  const s = start();
  const shown = (more: Partial<LetterDraft>) => letterPreview(s, draft(s, MONDAY, { name: 'Bianca Torres', from: '2026-11-04', to: '2026-11-04', ...more }), MONDAY);

  it('starts from the company’s, says the days, and follows them', () => {
    const l = shown({});
    const words = companyWords(l);

    expect(words).toContain(`leave of absence on Wednesday, November 04, 2026 ${WHY}.`);
    expect(paragraphsOf(words)).toHaveLength(3);
    // An employee's has a comma after the days, as the company's does.
    expect(companyWords(shown({ kind: 'employee', position: 'Associate' }))).toContain(`absent from work on Wednesday, November 04, 2026, ${WHY}.`);
    const later = shown({ span: 'multi', to: '2026-11-06' });

    expect(movedDays(words, l, later)).toContain('from Wednesday, November 04, 2026 to Friday, November 06, 2026 (3 days)');
    // Through a day not picked yet, and back.
    const none = shown({ from: '', to: '' });

    expect(movedDays(words, l, none)).toContain(DAYS_BLANK);
    expect(movedDays(movedDays(words, l, none), none, l)).toBe(words);
    expect(withDays('Absent [days].', '[days]', l)).toBe('Absent on Wednesday, November 04, 2026.');
  });

  it('points out what its words may have wrong', () => {
    const says = 'absent on Wednesday, November 04, 2026.';
    const others = [{ name: 'Carlo Mendoza', position: '', signature: '' }];

    expect(bodyDoubt(shown({}))).toBeNull();
    expect(bodyDoubt(shown({ body: `I am ${says}` }))).toBeNull();
    expect(bodyDoubt(shown({ body: 'I am absent.' }))).toContain('does not say');
    expect(bodyDoubt(shown({ body: `I am ${says}`, group: true, others }))).toContain('for a group');
    expect(bodyDoubt(shown({ body: `We are ${says}` }))).toContain('for one person');
  });

  it('is sent with a short reason, trimmed, and refused when it is no letter', () => {
    const body = 'I ask to be absent on Wednesday, November 04, 2026, as I am unwell.';
    const own = (more: Partial<LetterDraft>) => sendLetter(s, draft(s, MONDAY, { name: 'Bianca Torres', from: '2026-11-04', to: '2026-11-04', reason: 'sick', body, ...more }), MONDAY);

    expect(own({ body: ` ${body}\n` }).record).toMatchObject({ body, reason: 'sick' });
    expect(lettersOf(own({}).state)[0].body).toBe(body);

    expect(() => own({ body: undefined })).toThrow('Give the reason in 30');
    expect(() => own({ reason: '' })).toThrow('Say why');

    for (const wrong of ['', 'Absent.', 'x'.repeat(1201)]) expect(() => own({ body: wrong })).toThrow('Write the letter in 40');

    expect(() => own({ body: `${body}\n\na\n\nb\n\nc\n\nd\n\ne\n\nf` })).toThrow('at most 6 paragraphs');
    expect(() => own({ body: `${body} Or ${DAYS_BLANK}.` })).toThrow('Put the days there');
  });
});

describe('the kind of reason on a letter (docs/adr/0111)', () => {
  const s = start();
  const kind = (more: Partial<LetterDraft>) => letterPreview(s, draft(s, MONDAY, { name: 'Bianca Torres', ...more }), MONDAY).category;

  it('follows the reason until one is picked, which stays', () => {
    expect(kind({ reason: 'I have a fever' })).toBe('Medical');
    expect(kind({ reason: WHY })).toBe('Academic');
    expect(kind({ reason: 'I have a fever', category: 'Personal', categoryPicked: true })).toBe('Personal');
  });

  it('is kept as picked when the letter opens again, and follows a changed reason when it was not', () => {
    const sent = (more: Partial<LetterDraft>) => letterDraftOf(sendLetter(s, draft(s, MONDAY, { name: 'Bianca Torres', ...more }), MONDAY).record);

    expect(kind({ ...sent({}), reason: 'I have a fever' })).toBe('Medical');
    expect(kind({ ...sent({ category: 'Other', categoryPicked: true }), reason: 'I have a fever' })).toBe('Other');
  });
});
