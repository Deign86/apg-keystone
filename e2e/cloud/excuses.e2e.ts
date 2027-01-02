import { test } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import { OUR_THESIS, pick, setDepartments, setEmployeesOffice, setOffice, sign, THESIS } from '../support/letters';
import { typeSignatory } from '../support/signatory';
import {
  asMember, commitAs, deleteAsMember, documentIds, emptyCloud, expectHome, field, flagField, idToken, list, makeAccount, map, record, recordsInCloud, setMemberFieldAs, setMemberFlagAs, signIn, whole, words, type FirestoreValue,
} from './emulators';

// Excuse Letters in the cloud (docs/adr/0084): a letter is read by whoever is on it, HR and the CEO, and nobody else.
// First as people work it: the CEO lets HR answer letters, an intern sends one for a group, HR approves it, and each of
// them sees it. Then firestore.rules on their own, for a member who goes past Keystone. app.clearState() is another
// computer, signed out and empty.

test.beforeEach(async () => {
  await emptyCloud();
});

/** Signs in on a computer with nothing of its own, and opens Excuse Letters. */
async function lettersAs(app: { clearState(): Promise<void>; open(path: string): Promise<void> }, screen: Screen, account: Parameters<typeof signIn>[1]) {
  await app.clearState();
  await app.open('/');
  await signIn(screen, account);
  await expectHome(screen);
  await app.open('/#excuses');
  await expect(screen.getByRole('heading', { name: 'Excuse Letters', level: 1 })).toBeVisible();
}

const row = (screen: Screen, name: RegExp) => screen.getByRole('table', 'Excuse letters').getByRole('row', name);

test('an intern sends a group\'s letter, HR returns it, an HR intern approves it, and only the people on it see it', { timeout: 120_000 }, async ({ app, screen, browser }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Ines Navarro');
  const bianca = await makeAccount('marketing-intern', 'Bianca Torres');
  const carlo = await makeAccount('accounting-intern', 'Carlo Mendoza');
  const ana = await makeAccount('staff', 'Ana Cruz');
  const liza = await makeAccount('hr-intern', 'Liza Bautista');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);

  // The CEO lets HR answer letters, in User Accounts.
  await app.open('/#accounts');
  await screen.getByRole('button', 'Actions for Ines Navarro').tap();
  await screen.getByRole('menuitem', 'Make excuse letters approver…').tap();
  await screen.getByRole('alertdialog', 'Make Ines Navarro an excuse letters approver?').getByRole('button', 'Make excuse letters approver').tap();
  await expect.poll(() => flagField('members', hr.uid, 'excuseApprover'), { timeout: 10_000 }).toBe(true);

  // HR says who letters go to.
  await lettersAs(app, screen, hr);
  await setOffice(screen, 'Ines Navarro');
  await expect(screen.getByRole('dialog', 'Letter settings saved.')).toBeVisible();
  await expect.poll(async () => JSON.stringify(await record('ext', 'excuses')), { timeout: 10_000 }).toContain('Ines Navarro');

  // Bianca writes one for Carlo and herself. Her name is her account's.
  await lettersAs(app, screen, bianca);
  await expect(screen.getByRole('button', 'Letter settings…')).toBeHidden();
  await screen.getByRole('button', 'New letter').tap();
  const form = screen.getByRole('form', 'New letter');

  await expect(form.getByRole('textbox', 'Name')).toHaveValue('Bianca Torres');
  await form.getByRole('textbox', 'Department').fill('Marketing');
  await form.getByRole('textbox', 'Reason').fill(OUR_THESIS);
  await sign(form);
  await pick(screen, form, 'Who it is for', 'A group');
  await form.getByRole('combobox', 'Person 2').fill('Carlo Mendoza');
  await form.getByRole('button', 'Sign: Carlo Mendoza').tap();
  const sheet = screen.getByRole('dialog', 'Signature of Carlo Mendoza');

  await sign(sheet);
  await sheet.getByRole('button', 'Save signature').tap();
  await form.getByRole('button', 'Send to HR').tap();
  await expect(screen.getByRole('dialog', 'EL-2026-0001 sent to HR.')).toBeVisible();
  await expect.poll(() => field('el', 'EL-2026-0001', 'status'), { timeout: 10_000 }).toBe('For Review');
  expect(await field('el', 'EL-2026-0001', 'uid')).toBe(bianca.uid);

  // HR reads it, and returns it with what to change.
  await lettersAs(app, screen, hr);
  const review = screen.getByRole('region', 'EL-2026-0001, Bianca Torres and 1 other');

  await expect(review).toContainText('We are required to attend our thesis defense at the university.');
  const file = await browser.waitForDownload(async () => { await review.getByRole('button', 'Export PDF').tap(); });

  expect(file.suggestedFilename).toBe('EL-2026-0001 excuse letter.pdf');
  await expect(review.getByRole('button', 'Return for changes')).toBeDisabled();
  await review.getByRole('textbox', 'Note').fill('Add the time of the defense.');
  await review.getByRole('button', 'Return for changes').tap();
  await expect(screen.getByRole('dialog', 'EL-2026-0001 returned.')).toBeVisible();
  await expect(screen.getByText('No letters wait for an answer.')).toBeVisible();
  await expect.poll(() => field('el', 'EL-2026-0001', 'status'), { timeout: 10_000 }).toBe('Returned');

  // Bianca changes it and sends it again.
  await lettersAs(app, screen, bianca);
  await expect(screen.getByText('HR returned EL-2026-0001: it needs a change before they can approve it.')).toBeVisible();
  await row(screen, /^EL-2026-0001/).getByText('Academic · Group of 2').tap();
  const editing = screen.getByRole('form', 'Editing EL-2026-0001');

  await expect(editing).toContainText('Returned by Ines Navarro on Nov 2, 2026. Add the time of the defense.');
  await editing.getByRole('textbox', 'Reason').fill(`${OUR_THESIS} at 9:00 AM`);
  await editing.getByRole('button', 'Send again').tap();
  await expect.poll(() => field('el', 'EL-2026-0001', 'status'), { timeout: 10_000 }).toBe('For Review');

  // An HR intern answers letters too, by their role. Not under "Noted by", their signature does not go on it.
  await lettersAs(app, screen, liza);
  await screen.getByRole('button', 'Approve…').tap();
  const approving = screen.getByRole('alertdialog', 'Approve EL-2026-0001?');

  await expect(approving).toContainText('You are not under “Noted by”, so your signature does not go on the letter.');
  await approving.getByRole('button', 'Approve').tap();
  await expect.poll(() => field('el', 'EL-2026-0001', 'status'), { timeout: 10_000 }).toBe('Approved');

  // The interns' apps are told who and when, never why (docs/adr/0088).
  await expect.poll(() => documentIds('excused'), { timeout: 10_000 }).toEqual(['EL-2026-0001']);
  expect(await field('excused', 'EL-2026-0001', 'reason')).toBeNull();

  // Carlo, on it, sees it on his account, to print and not to change.
  await lettersAs(app, screen, carlo);
  await row(screen, /^EL-2026-0001 .* Approved/).getByText('Academic · Group of 2').tap();
  const his = screen.getByRole('form', 'Viewing EL-2026-0001');

  await expect(his).toContainText('Approved by Liza Bautista on Nov 2, 2026.');
  await expect(his.getByRole('button', 'Export PDF')).toBeVisible();
  await expect(his.getByRole('textbox', 'Reason')).toBeDisabled();

  // Ana, not on it, sees no letter, and writes her own under the next number.
  await lettersAs(app, screen, ana);
  await expect(screen.getByText('No letters yet. Write one here and HR answers it.')).toBeVisible();
  await screen.getByRole('button', 'New letter').tap();
  const hers = screen.getByRole('form', 'New letter');

  await hers.getByRole('textbox', 'Department').fill('Accounting');
  await hers.getByRole('textbox', 'Reason').fill(THESIS);
  await pick(screen, hers, 'Signed', 'By hand, on the printed copy');
  await hers.getByRole('button', 'Send to HR').tap();
  await expect(screen.getByRole('dialog', 'EL-2026-0002 sent to HR.')).toBeVisible();
  await expect.poll(() => field('el', 'EL-2026-0002', 'uid'), { timeout: 10_000 }).toBe(ana.uid);
  // Bianca's is as HR left it: Ana's save wrote only her own.
  expect(await field('el', 'EL-2026-0001', 'status')).toBe('Approved');
});

test('HR signs the letter they approve, waits for the paper copy of one signed by hand, declines one with a reason, and never answers their own', { timeout: 120_000 }, async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Ines Navarro');
  const bianca = await makeAccount('marketing-intern', 'Bianca Torres');

  await recordsInCloud();
  expect(await setMemberFlagAs(await idToken(owner), hr.uid, 'excuseApprover', true)).toBe(200);
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);

  // The CEO keeps both their signatures in Company Details.
  await app.open('/#company');
  const signatures = screen.getByRole('region', 'Signatures');

  for (const name of ['Ines Navarro', 'Bianca Torres']) {
    await typeSignatory(screen, signatures, 'Whose signature', name);
    await signatures.getByRole('button', 'Draw signature…').tap();
    const pad = screen.getByRole('dialog', `Signature of ${name}`);

    await sign(pad);
    await pad.getByRole('button', 'Save signature').tap();
    await expect(screen.getByRole('dialog', `Signature for ${name} added.`)).toBeVisible();
  }

  await expect.poll(async () => JSON.stringify(await record('company', 'details')), { timeout: 10_000 }).toContain('BIANCA TORRES');

  // Bianca sends three: one with her kept signature, one to sign on paper, one that will not do.
  await lettersAs(app, screen, bianca);

  for (const [no, date, signing, reason] of [
    ['EL-2026-0001', '2026-11-03', 'With my kept signature', THESIS],
    ['EL-2026-0002', '2026-11-04', 'By hand, on the printed copy', 'as I am required to process my graduation papers at the registrar'],
    ['EL-2026-0003', '2026-11-05', 'With my kept signature', 'as I would like to rest at home after a very long week'],
  ]) {
    await screen.getByRole('button', 'New letter').tap();
    const form = screen.getByRole('form', 'New letter');

    await form.getByRole('textbox', 'Department').fill('Marketing');
    await form.getByLabel('Date').fill(date);
    await form.getByRole('textbox', 'Reason').fill(reason);
    await pick(screen, form, 'Signed', signing);
    await form.getByRole('button', 'Send to HR').tap();
    await expect(screen.getByRole('dialog', `${no} sent to HR.`)).toBeVisible();
    await expect.poll(() => field('el', no, 'status'), { timeout: 10_000 }).toBe('For Review');
  }

  await lettersAs(app, screen, hr);
  await setOffice(screen, 'Ines Navarro');
  const review = (no: string) => screen.getByRole('region', `${no}, Bianca Torres`);

  // Signed in Keystone: her signature is on it, and HR's goes on as they approve it.
  const signed = screen.getByRole('article', 'Excuse letter EL-2026-0001');

  await expect(signed.getByRole('img', 'Signature of Bianca Torres')).toBeVisible();
  await expect(signed.getByRole('img', 'Signature of Ines Navarro')).toBeHidden();
  await review('EL-2026-0001').getByRole('button', 'Approve…').tap();
  const first = screen.getByRole('alertdialog', 'Approve EL-2026-0001?');

  await expect(first).toContainText('Your signature goes on the letter.');
  await first.getByRole('button', 'Approve').tap();
  await expect(screen.getByRole('dialog', 'EL-2026-0001 approved.')).toBeVisible();

  // Signed by hand: approved only once the paper is in.
  await expect(review('EL-2026-0002')).toContainText('By hand; paper copy not received yet');
  await expect(review('EL-2026-0002').getByRole('button', 'Approve…')).toBeHidden();
  await review('EL-2026-0002').getByRole('button', 'Paper copy received').tap();
  await expect(screen.getByRole('dialog', 'Paper copy of EL-2026-0002 received. You can approve it now.')).toBeVisible();
  await expect(review('EL-2026-0002')).toContainText('By hand; paper copy received');
  await review('EL-2026-0002').getByRole('button', 'Approve…').tap();
  const second = screen.getByRole('alertdialog', 'Approve EL-2026-0002?');

  await expect(second).toContainText('Sign the paper copy by hand.');
  await second.getByRole('button', 'Approve').tap();

  // Declining takes a reason, typed at once: an update still on its way from the saves before never brings an answered
  // letter back, which would empty the note.
  await expect(review('EL-2026-0003').getByRole('button', 'Decline…')).toBeDisabled();
  await review('EL-2026-0003').getByRole('textbox', 'Note').fill('Use a leave day for this.');
  await review('EL-2026-0003').getByRole('button', 'Decline…').tap();
  const third = screen.getByRole('alertdialog', 'Decline EL-2026-0003?');

  await expect(third).toContainText('Bianca Torres will see your answer and your note. A declined letter cannot be reopened.');
  await third.getByRole('checkbox', 'I understand this can’t be undone').tap();
  await third.getByRole('button', 'Decline').tap();
  await expect(screen.getByText('No letters wait for an answer.')).toBeVisible();

  for (const [no, status] of [['EL-2026-0001', 'Approved'], ['EL-2026-0002', 'Approved'], ['EL-2026-0003', 'Declined']]) {
    await expect.poll(() => field('el', no, 'status'), { timeout: 10_000 }).toBe(status);
  }

  // HR's own letter is for someone else to answer.
  await screen.getByRole('button', 'New letter').tap();
  const own = screen.getByRole('form', 'New letter');

  // An approver also writes for people without an account, so her name is filled in and can be changed.
  await expect(own.getByRole('combobox', 'Name')).toHaveValue('Ines Navarro');
  await own.getByRole('textbox', 'Department').fill('Human Resources');
  await own.getByRole('textbox', 'Reason').fill(THESIS);
  await pick(screen, own, 'Signed', 'By hand, on the printed copy');
  await own.getByRole('button', 'Send to HR').tap();
  await expect(screen.getByRole('dialog', 'EL-2026-0004 sent to HR.')).toBeVisible();
  await screen.getByRole('tab', /^To review/).tap();
  const hers = screen.getByRole('region', 'EL-2026-0004, Ines Navarro');

  await expect(hers).toContainText('You are on EL-2026-0004, so another approver or the CEO answers it.');
  await expect(hers.getByRole('button', 'Paper copy received')).toBeHidden();

  // Bianca reads each answer: both signatures on the approved one, and the reason on the declined one, which no longer prints.
  await lettersAs(app, screen, bianca);
  await row(screen, /^EL-2026-0001 /).getByText('Academic').tap();
  await expect(signed.getByRole('img', 'Signature of Bianca Torres')).toBeVisible();
  await expect(signed.getByRole('img', 'Signature of Ines Navarro')).toBeVisible();
  await screen.getByRole('tab', /^My letters/).tap();
  await row(screen, /^EL-2026-0003 .* Declined/).getByText('Academic').tap();
  const declined = screen.getByRole('form', 'Viewing EL-2026-0003');

  await expect(declined).toContainText('Declined by Ines Navarro on Nov 2, 2026. Use a leave day for this.');
  await expect(declined.getByRole('button', 'Export PDF')).toBeHidden();
});

test('IT signs a letter from its department, HR approves it, and it carries both signatures (docs/adr/0106)', { timeout: 120_000 }, async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('hr', 'Ines Navarro');
  const it = await makeAccount('it-intern', 'Gio Sy');
  const bianca = await makeAccount('intern', 'Bianca Torres');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, owner);
  await expectHome(screen);
  await app.open('/#company');
  const signatures = screen.getByRole('region', 'Signatures');

  for (const name of ['Ines Navarro', 'Gio Sy']) {
    await typeSignatory(screen, signatures, 'Whose signature', name);
    await signatures.getByRole('button', 'Draw signature…').tap();
    const pad = screen.getByRole('dialog', `Signature of ${name}`);

    await sign(pad);
    await pad.getByRole('button', 'Save signature').tap();
    await expect(screen.getByRole('dialog', `Signature for ${name} added.`)).toBeVisible();
  }

  await expect.poll(async () => JSON.stringify(await record('company', 'details')), { timeout: 10_000 }).toContain('GIO SY');

  await lettersAs(app, screen, hr);
  await setOffice(screen, 'Ines Navarro');
  await setDepartments(screen, [['IT', 'Gio Sy', 'IT Head'], ['HR', '', '']]);
  await expect.poll(async () => JSON.stringify(await record('ext', 'excuses')), { timeout: 10_000 }).toContain('IT Head');

  await lettersAs(app, screen, bianca);
  await screen.getByRole('button', 'New letter').tap();
  const form = screen.getByRole('form', 'New letter');

  await pick(screen, form, 'Department', 'IT');
  await form.getByRole('textbox', 'Reason').fill(THESIS);
  await sign(form);
  await form.getByRole('button', 'Send to HR').tap();
  await expect.poll(() => field('el', 'EL-2026-0001', 'status'), { timeout: 10_000 }).toBe('For Review');

  // IT signs, and the letter still waits.
  const letter = screen.getByRole('region', 'EL-2026-0001, Bianca Torres');
  const paper = screen.getByRole('article', 'Excuse letter EL-2026-0001');

  await lettersAs(app, screen, it);
  await expect(letter).toContainText('Gio Sy (not yet), Ines Navarro (not yet)');
  await letter.getByRole('button', 'Sign', { exact: true }).tap();
  await expect(screen.getByRole('dialog', 'EL-2026-0001 signed. It still waits to be approved.')).toBeVisible();
  await expect(paper.getByRole('img', 'Signature of Gio Sy')).toBeVisible();
  await expect(letter.getByRole('button', 'Sign', { exact: true })).toBeHidden();
  await expect.poll(async () => JSON.stringify(await record('el', 'EL-2026-0001')), { timeout: 10_000 }).toContain('signed');
  expect(await field('el', 'EL-2026-0001', 'status')).toBe('For Review');

  // HR is the last to sign, which is their approval.
  await lettersAs(app, screen, hr);
  await expect(letter).toContainText('Gio Sy (signed), Ines Navarro (not yet)');
  await expect(letter.getByRole('button', 'Sign', { exact: true })).toBeHidden();
  await letter.getByRole('button', 'Approve…').tap();
  const ask = screen.getByRole('alertdialog', 'Approve EL-2026-0001?');

  await expect(ask).not.toContainText('has not signed');
  await ask.getByRole('button', 'Approve').tap();
  await expect.poll(() => field('el', 'EL-2026-0001', 'status'), { timeout: 10_000 }).toBe('Approved');

  await lettersAs(app, screen, bianca);
  await row(screen, /^EL-2026-0001 /).getByText('Academic').tap();
  await expect(paper.getByRole('img', 'Signature of Gio Sy')).toBeVisible();
  await expect(paper.getByRole('img', 'Signature of Ines Navarro')).toBeVisible();
});

test('HR\'s calendar has everyone absent, opens a waiting letter to answer it, and an intern\'s has only their own', { timeout: 120_000 }, async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Ines Navarro');
  const bianca = await makeAccount('marketing-intern', 'Bianca Torres');
  const carlo = await makeAccount('it-intern', 'Carlo Mendoza');
  const calendar = screen.getByRole('region', 'Absence calendar');
  const third = calendar.getByRole('listitem', 'November 3, 2026', { exact: true });

  await recordsInCloud();
  expect(await setMemberFlagAs(await idToken(owner), hr.uid, 'excuseApprover', true)).toBe(200);
  await app.open('/');

  // Both ask for the same day, Nov 3.
  for (const [who, no] of [[bianca, 'EL-2026-0001'], [carlo, 'EL-2026-0002']] as const) {
    await lettersAs(app, screen, who);
    await screen.getByRole('button', 'New letter').tap();
    const form = screen.getByRole('form', 'New letter');

    await form.getByRole('textbox', 'Department').fill('Marketing');
    await form.getByRole('textbox', 'Reason').fill(THESIS);
    await sign(form);
    await form.getByRole('button', 'Send to HR').tap();
    await expect.poll(() => field('el', no, 'status'), { timeout: 10_000 }).toBe('For Review');
  }

  await lettersAs(app, screen, hr);
  await setOffice(screen, 'Ines Navarro');
  await screen.getByRole('tab', 'Calendar').tap();
  await expect(calendar.getByText('2 people absent on 2 letters. 2 letters still wait for HR.')).toBeVisible();
  await expect(third.getByRole('button', 'Bianca Torres For Review')).toBeVisible();

  // Carlo's is second in line, and opens where HR answers it.
  await third.getByRole('button', 'Carlo Mendoza For Review').tap();
  await screen.getByRole('region', 'EL-2026-0002, Carlo Mendoza').getByRole('button', 'Approve…').tap();
  await screen.getByRole('alertdialog', 'Approve EL-2026-0002?').getByRole('button', 'Approve').tap();
  await expect.poll(() => field('el', 'EL-2026-0002', 'status'), { timeout: 10_000 }).toBe('Approved');
  await screen.getByRole('tab', 'Calendar').tap();
  await expect(calendar.getByText('2 people absent on 2 letters. 1 letter still waits for HR.')).toBeVisible();

  // Answered, it opens to read, with its paper.
  await third.getByRole('button', 'Carlo Mendoza Approved').tap();
  await expect(screen.getByRole('form', 'Viewing EL-2026-0002')).toContainText('Approved by Ines Navarro on Nov 2, 2026.');
  await expect(screen.getByRole('article', 'Excuse letter EL-2026-0002')).toBeVisible();

  // Bianca's has her own day, and nothing of Carlo's.
  await lettersAs(app, screen, bianca);
  await screen.getByRole('tab', 'Calendar').tap();
  await expect(third.getByRole('button', 'Bianca Torres For Review')).toBeVisible();
  await expect(calendar).toContainText('You are on 1 letter this month. 1 letter still waits for HR. Only HR and the CEO see everyone’s.');
  await expect(calendar).not.toContainText('Carlo');
});

test('a letter is addressed by its writer\'s account, and one already sent is kept without reaching HR (docs/adr/0103)', { timeout: 120_000 }, async ({ app, screen }) => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('hr', 'Ines Navarro');
  const carlo = await makeAccount('it-intern', 'Carlo Mendoza');
  const bianca = await makeAccount('intern', 'Bianca Torres');
  const ana = await makeAccount('marketing', 'Ana Cruz');

  await recordsInCloud();
  expect(await setMemberFieldAs(await idToken(owner), ana.uid, 'worksAs', 'employee')).toBe(200);
  await app.open('/');
  await lettersAs(app, screen, hr);
  await setOffice(screen, 'Ma’am Ines Navarro');
  await setEmployeesOffice(screen, [['Sir Mark Reyes', 'President'], ['Ma’am Ines Navarro', 'HR Officer']], 'Dear Sir Mark and Ma’am Ines:');
  await expect.poll(async () => JSON.stringify(await record('ext', 'excuses')), { timeout: 10_000 }).toContain('Dear Sir Mark');

  // An intern's goes to HR alone, and the form leaves them no choice.
  const form = screen.getByRole('form', 'New letter');
  const kind = form.getByRole('textbox', 'Intern or employee');
  const paper = screen.getByRole('article', /^Excuse letter EL-2026-/);

  await lettersAs(app, screen, bianca);
  await screen.getByRole('button', 'New letter').tap();
  await expect(kind).toHaveValue('Intern');
  await expect(form.getByText('From your account. Addressed to Ma’am Ines Navarro.')).toBeVisible();
  await expect(paper).toContainText('Dear Ma’am Ines Navarro:');
  await expect(paper).not.toContainText('Sir Mark');

  // An employee's goes to both.
  await lettersAs(app, screen, ana);
  await screen.getByRole('button', 'New letter').tap();
  await expect(kind).toHaveValue('Employee');
  await expect(form.getByText('From your account. Addressed to Sir Mark Reyes and Ma’am Ines Navarro.')).toBeVisible();
  await expect(paper).toContainText('Sir Mark Reyes, President Ma’am Ines Navarro, HR Officer');

  // She keeps the one she sent by email: it is hers and HR's to read, and nobody's to answer.
  await screen.getByRole('button', 'Save a sent letter').tap();
  const sent = screen.getByRole('form', 'Letter already sent');

  await sent.getByRole('textbox', 'Department').fill('Marketing');
  await sent.getByRole('button', 'Pick the letter…').setInputFiles('e2e/support/fixtures/medical-certificate.pdf');
  await sent.getByRole('button', 'Save letter').tap();
  await expect(screen.getByRole('dialog', 'EL-2026-0001 saved. Nothing was sent to HR.')).toBeVisible();
  await expect.poll(() => field('el', 'EL-2026-0001', 'uid'), { timeout: 10_000 }).toBe(ana.uid);

  await lettersAs(app, screen, hr);
  await expect(screen.getByText('No letters wait for an answer.')).toBeVisible();
  await screen.getByRole('tab', /^All letters/).tap();
  await row(screen, /^EL-2026-0001 .* On file/).getByText('Ana Cruz').tap();
  await expect(screen.getByRole('region', 'Original of EL-2026-0001')).toContainText('medical-certificate.pdf');
  await expect(screen.getByRole('form', 'Viewing EL-2026-0001')).toContainText('EL-2026-0001 is changed only by whoever saved it.');

  await lettersAs(app, screen, bianca);
  await expect(screen.getByText('No letters yet. Write one here and HR answers it.')).toBeVisible();

  // Carlo in IT is an intern by the role, until IT says he is an employee.
  expect(await setMemberFieldAs(await idToken(carlo), carlo.uid, 'worksAs', 'employee')).toBe(200);
  await lettersAs(app, screen, carlo);
  await screen.getByRole('button', 'New letter').tap();
  await expect(kind).toHaveValue('Employee');
});

test('firestore.rules let a letter be read by the people on it, an approver and the CEO, filed as oneself, and answered by an approver not on it', async () => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Ines Navarro');
  const bianca = await makeAccount('marketing-intern', 'Bianca Torres');
  const carlo = await makeAccount('accounting-intern', 'Carlo Mendoza');
  const ana = await makeAccount('staff', 'Ana Cruz');
  const liza = await makeAccount('hr-intern', 'Liza Bautista');
  const outsider = await makeAccount();

  await recordsInCloud();
  const [asOwner, asHr, asBianca, asCarlo, asAna, asLiza, asOutsider] = await Promise.all([owner, hr, bianca, carlo, ana, liza, outsider].map(idToken));

  const letter = (by: { uid: string }, on: { uid: string }[], status = 'For Review', more: Record<string, FirestoreValue> = {}) =>
    ({ pos: whole(0), body: words('{}'), status: words(status), uid: words(by.uid), uids: list(on.map((x) => words(x.uid))), ...more });

  const answer = (by: { uid: string }) => ({ decision: map({ by: words('HR'), uid: words(by.uid), at: words('2026-11-02 10:00') }) });
  const put = (token: string, no: string, fields: Record<string, FirestoreValue>) => commitAs(token, [[`/el/${no}`, fields]]);
  const A = 'EL-2026-0001';

  // Only the CEO makes an approver, never a member of themselves.
  expect(await setMemberFlagAs(asHr, hr.uid, 'excuseApprover', true)).toBe(403);
  expect(await setMemberFlagAs(asOwner, hr.uid, 'excuseApprover', true)).toBe(200);

  // Filed as oneself, on the letter, waiting and unanswered.
  expect(await put(asBianca, A, letter(carlo, [bianca, carlo]))).toBe(403);
  expect(await put(asBianca, A, letter(bianca, [carlo]))).toBe(403);
  expect(await put(asBianca, A, letter(bianca, [bianca], 'Approved'))).toBe(403);
  expect(await put(asBianca, A, letter(bianca, [bianca], 'For Review', answer(bianca)))).toBe(403);
  expect(await put(asBianca, A, letter(bianca, [bianca], 'For Review', { reason: words('sick') }))).toBe(403);
  expect(await put(asOutsider, A, letter(outsider, [outsider]))).toBe(403);
  expect(await put(asBianca, A, letter(bianca, [bianca, carlo]))).toBe(200);

  // Read by whoever is on it, an approver and the CEO.
  expect(await Promise.all([asBianca, asCarlo, asHr, asOwner].map((t) => asMember(t, `/el/${A}`)))).toEqual([200, 200, 200, 200]);
  expect(await Promise.all([asAna, asOutsider].map((t) => asMember(t, `/el/${A}`)))).toEqual([403, 403]);
  // The whole list is an approver's and the CEO's alone.
  expect(await Promise.all([asHr, asOwner, asBianca, asAna].map((t) => asMember(t, '/el')))).toEqual([200, 200, 403, 403]);

  // Someone on it cannot change it, take it over or answer it; nor can anyone else.
  expect(await put(asCarlo, A, letter(bianca, [bianca, carlo], 'Withdrawn'))).toBe(403);
  expect(await put(asCarlo, A, letter(carlo, [carlo]))).toBe(403);
  expect(await put(asAna, A, letter(bianca, [bianca, carlo], 'Approved', answer(ana)))).toBe(403);
  expect(await put(asBianca, A, letter(bianca, [bianca, carlo], 'Approved', answer(bianca)))).toBe(403);

  // An approver answers as themselves, and changes neither who filed it nor who reads it.
  expect(await put(asHr, A, letter(bianca, [bianca, carlo], 'Approved', answer(owner)))).toBe(403);
  expect(await put(asHr, A, letter(bianca, [bianca], 'Approved', answer(hr)))).toBe(403);
  expect(await put(asHr, A, letter(hr, [bianca, carlo], 'Approved', answer(hr)))).toBe(403);
  expect(await put(asHr, A, letter(bianca, [bianca, carlo], 'Withdrawn'))).toBe(403);
  expect(await put(asHr, A, letter(bianca, [bianca, carlo], 'Returned', answer(hr)))).toBe(200);
  // Its filer sends it again, which takes the answer off; once approved, nobody but the CEO touches it.
  expect(await put(asBianca, A, letter(bianca, [bianca, carlo]))).toBe(200);
  expect(await put(asHr, A, letter(bianca, [bianca, carlo], 'Approved', answer(hr)))).toBe(200);
  expect(await put(asBianca, A, letter(bianca, [bianca, carlo]))).toBe(403);
  expect(await put(asHr, A, letter(bianca, [bianca, carlo], 'Declined', answer(hr)))).toBe(403);

  // One at a time: the emulator answers two deletes of one document at once with a conflict.
  for (const token of [asBianca, asCarlo, asHr]) expect(await deleteAsMember(token, `/el/${A}`)).toBe(403);
  expect(await deleteAsMember(asOwner, `/el/${A}`)).toBe(200);

  // An approver's own letter is not theirs to answer; one they file for someone without an account is.
  expect(await put(asHr, 'EL-2026-0002', letter(hr, [hr]))).toBe(200);
  expect(await put(asHr, 'EL-2026-0002', letter(hr, [hr], 'Approved', answer(hr)))).toBe(403);
  expect(await put(asOwner, 'EL-2026-0002', letter(hr, [hr], 'Approved', answer(owner)))).toBe(200);
  expect(await put(asHr, 'EL-2026-0003', letter(hr, []))).toBe(200);
  expect(await put(asHr, 'EL-2026-0003', letter(hr, [], 'Approved', answer(hr)))).toBe(200);

  // HR's interns answer by their role, never their own, and delete none. Another department's intern answers none.
  expect(await asMember(asLiza, '/el')).toBe(200);
  expect(await put(asBianca, 'EL-2026-0004', letter(bianca, [bianca]))).toBe(200);
  expect(await put(asCarlo, 'EL-2026-0004', letter(bianca, [bianca], 'Approved', answer(carlo)))).toBe(403);
  expect(await put(asLiza, 'EL-2026-0004', letter(bianca, [bianca], 'Declined', answer(hr)))).toBe(403);
  expect(await put(asLiza, 'EL-2026-0004', letter(bianca, [bianca], 'Declined', answer(liza)))).toBe(200);
  expect(await deleteAsMember(asLiza, '/el/EL-2026-0004')).toBe(403);

  // HR and IT read and answer them by their role too (docs/adr/0092).
  for (const role of ['hr', 'it-intern'] as const) {
    const by = await makeAccount(role, 'Rafael Dizon');
    const token = await idToken(by);

    expect(await asMember(token, '/el')).toBe(200);
    expect(await put(asBianca, `EL-2026-1${role.length}`, letter(bianca, [bianca]))).toBe(200);
    expect(await put(token, `EL-2026-1${role.length}`, letter(bianca, [bianca], 'Approved', answer(by)))).toBe(200);
  }

  // Marketing and interns read only the letters they are on.
  for (const role of ['marketing', 'intern'] as const) {
    const token = await idToken(await makeAccount(role, 'Bea Santos'));

    expect(await asMember(token, '/el')).toBe(403);
    expect(await asMember(token, '/el/EL-2026-0004')).toBe(403);
  }

  expect(await put(asLiza, 'EL-2026-0005', letter(liza, [liza]))).toBe(200);
  expect(await put(asLiza, 'EL-2026-0005', letter(liza, [liza], 'Approved', answer(liza)))).toBe(403);
});
