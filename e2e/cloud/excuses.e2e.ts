import { test } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import { OUR_THESIS, pick, setOffice, sign, THESIS } from '../support/letters';
import {
  asMember, commitAs, deleteAsMember, documentIds, emptyCloud, expectHome, field, flagField, idToken, list, makeAccount, map, record, recordsInCloud, setMemberFlagAs, signIn, whole, words, type FirestoreValue,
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
  const carlo = await makeAccount('it-intern', 'Carlo Mendoza');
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

test('firestore.rules let a letter be read by the people on it, an approver and the CEO, filed as oneself, and answered by an approver not on it', async () => {
  const owner = await makeAccount('owner', 'Mark Reyes');
  const hr = await makeAccount('staff', 'Ines Navarro');
  const bianca = await makeAccount('marketing-intern', 'Bianca Torres');
  const carlo = await makeAccount('it-intern', 'Carlo Mendoza');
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
  expect(await put(asLiza, 'EL-2026-0005', letter(liza, [liza]))).toBe(200);
  expect(await put(asLiza, 'EL-2026-0005', letter(liza, [liza], 'Approved', answer(liza)))).toBe(403);
});
