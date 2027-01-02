import type { Browser } from '@e2e-dev/web';
import { test } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import { sign } from '../support/letters';
import { openSettings, settingsList } from '../support/rail';
import { BAD_KEY, claudeStandIn, GOOD_KEY } from './claude-stand-in';
import { asMember, documentIds, emptyCloud, emptyFiles, expectHome, idToken, makeAccount, PROJECT, record, recordsInCloud, saveElsewhere, signIn, type Account } from './emulators';

// Claude drafting the text to a property's owner (docs/adr/0101) and reading the photo of a sign (docs/adr/0102) and drafting an excuse letter (docs/adr/0109), through Keystone's own functions in the emulator and a stand-in for
// Claude: IT puts the key in, an intern drafts, changes and copies a text, and nobody reads the key back.

const TEXT = 'Good day, Liza Ramos. This is an admin of Alpha Premier Realty. Is your warehouse on Shaw Boulevard open to brokers?';
const LEAD = { no: 'PL-2026-0001', date: '2026-11-02', by: 'Ana Cruz', offer: 'Lease', numbers: ['0917 555 0142', '(02) 8555 0199'], contact: 'Liza Ramos', place: 'Shaw Boulevard', property: 'Warehouse, 500 sqm', notes: '', photos: [], calls: [] };

test.beforeEach(async () => {
  await emptyCloud();
  await emptyFiles();
});

interface App { clearState(): Promise<void>; open(path: string): Promise<void> }

async function openAs(app: App, screen: Screen, account: Account) {
  await app.clearState();
  await app.open('/');
  await signIn(screen, account);
  await expectHome(screen);
}

/** List-It is not part of this: it knows of no listing. */
const noListings = (browser: Browser) => browser.route('**/findOwner', (route) => route.fulfill({
  status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: '{"result":{"folderIds":[]}}',
}));

/** What a function of Keystone's answers someone who goes past Keystone: its HTTP status. */
const callFunction = async (name: string, token: string | null, data: Record<string, string | string[]> | null = null) => (await fetch(`http://127.0.0.1:5001/${PROJECT}/asia-southeast1/${name}`, {
  method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify({ data }),
})).status;

/** Opens the lead, as a caller does from the board. */
async function openLead(app: App, screen: Screen) {
  await app.open('/#tarps');
  await screen.getByRole('region', 'To call').getByText('Shaw Boulevard').tap();

  return screen.getByRole('dialog', 'PL-2026-0001 · Shaw Boulevard');
}

test('IT puts the key in, and an intern drafts a text, changes it and copies it', { timeout: 150_000 }, async ({ app, screen, browser }) => {
  const claude = await claudeStandIn();

  try {
    const it = await makeAccount('it-intern', 'Paolo Santos');
    const bianca = await makeAccount('intern', 'Bianca Torres');

    await recordsInCloud();
    await saveElsewhere('tarps', LEAD.no, LEAD);
    await noListings(browser);

    // With no key yet, whoever asks is told who puts one in.
    await openAs(app, screen, bianca);
    const early = await openLead(app, screen);

    await early.getByRole('button', 'Draft a text').tap();
    await expect(early.getByRole('alert')).toHaveText('Claude is not set up yet. The CEO or IT puts its key in Settings › Claude API Key.', { timeout: 20_000 });
    expect(claude.asked).toEqual([]);

    await openAs(app, screen, it);
    await openSettings(screen, 'Claude API Key');
    await expect(screen.getByText('None yet, so nothing can be drafted.')).toBeVisible({ timeout: 15_000 });
    const form = screen.getByRole('form', 'Claude API key');

    await form.getByRole('button', 'Save key').tap();
    await expect(form.getByText('Paste the key first.')).toBeVisible();
    await form.getByLabel('Key').fill('my key');
    await form.getByRole('button', 'Save key').tap();
    await expect(form.getByRole('alert')).toContainText('That is not a whole Claude API key.');
    // One Anthropic does not know is not kept.
    await form.getByLabel('Key').fill(BAD_KEY);
    await form.getByRole('button', 'Save key').tap();
    await expect(form.getByRole('alert')).toContainText('Anthropic does not accept the Claude API key.');
    // Said once, not under the box too.
    await expect(form.getByText(/^Anthropic does not accept/)).toHaveCount(1);
    expect(await documentIds('secrets')).toEqual([]);

    await form.getByLabel('Key').fill(` ${GOOD_KEY} `);
    await form.getByRole('button', 'Save key').tap();
    await expect(screen.getByText(/^In place, ending in ab12\. Put in by Paolo Santos on /)).toBeVisible({ timeout: 15_000 });
    // And it is gone from the box.
    await form.getByRole('button', 'Save key').tap();
    await expect(form.getByText('Paste the key first.')).toBeVisible();

    await openAs(app, screen, bianca);
    const sheet = await openLead(app, screen);

    claude.writes(TEXT);
    await sheet.getByRole('button', 'Draft a text').tap();
    const message = sheet.getByRole('textbox', 'Message');

    await expect(message).toHaveValue(TEXT, { timeout: 20_000 });
    // Claude was told of the property, and no number.
    const told = claude.asked.at(-1);

    expect(told?.key).toBe(GOOD_KEY);
    expect(told?.text).toContain('Place: Shaw Boulevard');
    expect(told?.text).not.toContain('Bianca Torres');
    expect(told?.text).not.toContain('555');
    // Only the mobile number takes a text.
    await expect(sheet.getByRole('link', 'Text 0917 555 0142')).toHaveAttribute('href', `sms:09175550142?&body=${encodeURIComponent(TEXT)}`);
    await expect(sheet.getByRole('link', /^Text /)).toHaveCount(1);

    // Changed by hand, it is the changed one that is copied, and kept for whoever opens the lead next.
    await message.fill('Good day po, open to brokers?');
    await expect(sheet.getByRole('link', 'Text 0917 555 0142')).toHaveAttribute('href', /body=Good%20day%20po/);
    await sheet.getByRole('button', 'Copy text').tap();
    await expect(screen.getByRole('dialog', 'Text copied. Paste it in a message to the owner.')).toBeVisible();
    await expect.poll(async () => JSON.stringify(await record('tarps', LEAD.no)), { timeout: 10_000 }).toContain('Good day po, open to brokers?');

    // The place was wrong: the text that named it goes with it.
    await sheet.getByRole('button', 'Edit lead').tap();
    await screen.getByRole('form', 'Editing PL-2026-0001').getByRole('textbox', 'Place').fill('Ortigas Avenue');
    await screen.getByRole('button', 'Save lead').tap();
    await expect(screen.getByRole('dialog', 'PL-2026-0001 · Ortigas Avenue').getByRole('button', 'Draft a text')).toBeVisible();
  } finally {
    await claude.close();
  }
});

test('a caller adds a photo, and Claude fills in what the sign says for them to check', { timeout: 120_000 }, async ({ app, screen, browser }) => {
  const claude = await claudeStandIn();

  try {
    const bianca = await makeAccount('intern', 'Bianca Torres');

    await recordsInCloud();
    await noListings(browser);
    await openAs(app, screen, bianca);
    await app.open('/#tarps');
    await screen.getByRole('button', 'Add a lead').first().tap();
    const form = screen.getByRole('form', 'New lead');

    // With no key, the form says so and works as it did.
    await form.getByRole('button', 'Add photos…').setInputFiles('shared/logo.png');
    await expect(form.getByRole('status')).toHaveText('Claude did not read the photo, so fill this in yourself. Claude is not set up yet. The CEO or IT puts its key in Settings › Claude API Key.', { timeout: 20_000 });
    await expect(form.getByRole('img', 'logo.png')).toBeVisible();
    await expect(form.getByRole('button', 'Save lead')).toBeEnabled();
    expect(claude.asked).toEqual([]);

    expect(await callFunction('saveClaudeKey', await idToken(await makeAccount('it-intern', 'Paolo Santos')), { key: GOOD_KEY })).toBe(200);
    // What the caller typed stays; the empty boxes are filled.
    await form.getByRole('textbox', 'Property').fill('Bodega');
    let answer = () => {};

    claude.writes(JSON.stringify({ numbers: ['0917 555 0142', '(02) 8555 01?9'], offer: 'Lease', property: 'Warehouse, 500 sqm' }), new Promise((go) => { answer = go; }));
    await form.getByRole('button', 'Read the photo').tap();
    await expect(form.getByRole('button', 'Reading the photo…')).toBeDisabled();
    await expect.poll(() => claude.asked.length, { timeout: 15_000 }).toBe(2);
    answer();
    await expect(form.getByRole('status')).toContainText('Claude read: 0917 555 0142 · (02) 8555 01?9 · For lease · Warehouse, 500 sqm. Check every digit', { timeout: 20_000 });
    expect(claude.asked.at(-1)?.photos).toBe(1);
    await expect(form.getByRole('textbox', 'Phone numbers')).toHaveValue('0917 555 0142\n(02) 8555 01?9');
    await expect(form.getByRole('textbox', 'Property')).toHaveValue('Bodega');
    // Nothing is saved until the caller, who put a digit right, saves it.
    expect(await documentIds('tarps')).toEqual([]);
    await form.getByRole('textbox', 'Phone numbers').fill('0917 555 0143');
    await form.getByRole('button', 'Save lead').tap();
    await expect(screen.getByRole('dialog', /^PL-2026-0001/).getByRole('link', 'Call 0917 555 0143')).toBeVisible();
    await expect.poll(async () => JSON.stringify(await record('tarps', 'PL-2026-0001')), { timeout: 10_000 }).toContain('Bodega');

    // A new lead's photo is read as it is added, with nothing to press.
    await screen.getByRole('dialog', /^PL-2026-0001/).getByRole('button', 'Close').tap();
    claude.writes(JSON.stringify({ numbers: [], offer: 'Sale', property: '' }));
    await screen.getByRole('button', 'Add a lead').first().tap();
    await form.getByRole('button', 'Add photos…').setInputFiles('packages/ui/src/assets/keystone-mark.png');
    await expect(form.getByRole('status')).toHaveText('Claude read: For sale. It found no phone number. Check the photo before you save.', { timeout: 20_000 });
  } finally {
    await claude.close();
  }
});

test('a lead deleted while its text is written stays deleted', { timeout: 120_000 }, async ({ app, screen, browser }) => {
  const claude = await claudeStandIn();

  try {
    const it = await makeAccount('it-intern', 'Paolo Santos');
    const token = await idToken(it);

    await recordsInCloud();
    await saveElsewhere('tarps', LEAD.no, LEAD);
    await noListings(browser);
    expect(await callFunction('saveClaudeKey', token, { key: GOOD_KEY })).toBe(200);
    await openAs(app, screen, it);
    const sheet = await openLead(app, screen);
    let write = () => {};

    claude.writes(TEXT, new Promise((go) => { write = go; }));
    await sheet.getByRole('button', 'Draft a text').tap();
    await expect(sheet.getByRole('button', 'Writing…')).toBeDisabled();
    await expect.poll(() => claude.asked.length, { timeout: 15_000 }).toBe(2);
    await sheet.getByRole('button', 'Close').tap();
    await screen.getByRole('button', 'Actions for PL-2026-0001, Shaw Boulevard').tap();
    await screen.getByRole('menuitem', 'Delete…').tap();
    const sure = screen.getByRole('alertdialog', 'Delete PL-2026-0001?');

    await sure.getByRole('checkbox').tap();
    await sure.getByRole('button', 'Delete').tap();
    await expect.poll(() => documentIds('tarps'), { timeout: 10_000 }).toEqual([]);
    const answered = browser.waitForResponse('**/draftOwnerText');

    write();
    await answered;
    await expect(screen.getByText('No leads yet. Import the photos from an ocular, or add one by hand.')).toBeVisible();

    // A lead saved after it is the only one there, with nothing of the text on it.
    await screen.getByRole('button', 'Add a lead').first().tap();
    await screen.getByRole('form', 'New lead').getByRole('textbox', 'Place').fill('Pasig');
    await screen.getByRole('button', 'Save lead').tap();
    await expect.poll(() => documentIds('tarps'), { timeout: 10_000 }).toHaveLength(1);
    const [only] = await documentIds('tarps');

    expect(JSON.stringify(await record('tarps', only))).toContain('Pasig');
    expect(JSON.stringify(await record('tarps', only))).not.toContain('Alpha Premier');
  } finally {
    await claude.close();
  }
});

test('someone says only why they will be absent, and Claude drafts the letter for them to change (docs/adr/0109)', { timeout: 120_000 }, async ({ app, screen }) => {
  const claude = await claudeStandIn();
  const first = 'I respectfully ask for permission to be absent [days] because I am not feeling well.\n\nThank you for your kind consideration.';
  const again = 'I am unwell, and I ask for permission to be absent [days] so that I may rest.\n\nThank you for your understanding.';

  try {
    const bianca = await makeAccount('intern', 'Bianca Torres');

    await recordsInCloud();
    await openAs(app, screen, bianca);
    await app.open('/#excuses');
    await screen.getByRole('button', 'New letter').tap();
    const form = screen.getByRole('form', 'New letter');
    const paper = screen.getByRole('article', /^Excuse letter/);
    const letter = form.getByRole('textbox', 'Letter');
    const ask = form.getByRole('button', 'Draft the letter with Claude');

    await expect(ask).toBeDisabled();
    await form.getByRole('textbox', 'Reason').fill('masama pakiramdam ko');
    // With no key yet, nothing changes but what is said of it.
    await ask.tap();
    await expect(form.getByRole('alert')).toHaveText('Claude is not set up yet. The CEO or IT puts its key in Settings › Claude API Key.', { timeout: 20_000 });
    await expect(letter).toHaveCount(0);

    expect(await callFunction('saveClaudeKey', await idToken(await makeAccount('it-intern', 'Paolo Santos')), { key: GOOD_KEY })).toBe(200);
    claude.writes(first);
    await ask.tap();
    // The days are this letter's, put there by Keystone.
    await expect(letter).toHaveValue(first.replace('[days]', 'on Tuesday, November 03, 2026'), { timeout: 20_000 });
    await expect(paper).toContainText('absent on Tuesday, November 03, 2026 because I am not feeling well.');
    await expect(form.getByText('Claude drafted this. Read it, change what you like, and check that it is true before you send it.')).toBeVisible();
    // Claude was told why, and neither who nor when.
    const told = claude.asked.at(-1)?.text;

    expect(told).toContain('masama pakiramdam ko');
    // The kind was guessed from the same words (docs/adr/0110).
    expect(told).toContain('Kind of reason: Medical');
    expect(told).not.toContain('Bianca');
    expect(told).not.toContain('2026');

    // The writer's changes are never replaced without asking.
    const mine = 'I am not feeling well, so I ask to be absent on Tuesday, November 03, 2026. Thank you.';

    await letter.fill(mine);
    claude.writes(again);
    await form.getByRole('button', 'Draft it again with Claude').tap();
    const sure = screen.getByRole('alertdialog', 'Replace your letter with a new draft?');

    await sure.getByRole('button', 'Cancel').tap();
    await expect(letter).toHaveValue(mine);
    await form.getByRole('button', 'Draft it again with Claude').tap();
    await sure.getByRole('button', 'Draft it again').tap();
    await expect(letter).toHaveValue(again.replace('[days]', 'on Tuesday, November 03, 2026'), { timeout: 20_000 });

    // Nor is what is typed while Claude writes.
    let write = () => {};
    const before = claude.asked.length;

    claude.writes(first, new Promise((go) => { write = go; }));
    await form.getByRole('button', 'Draft it again with Claude').tap();
    await expect(form.getByRole('button', 'Writing…')).toBeDisabled();
    await expect.poll(() => claude.asked.length, { timeout: 15_000 }).toBe(before + 1);
    await letter.fill(mine);
    write();
    await expect(form.getByRole('alert')).toHaveText('The letter changed while Claude wrote, so yours is kept. Try again.', { timeout: 20_000 });
    await expect(letter).toHaveValue(mine);
    // Nothing was sent by any of it.
    expect(await documentIds('el')).toEqual([]);

    await sign(form);
    await form.getByRole('textbox', 'Department').fill('Marketing');
    await form.getByRole('button', 'Send to HR').tap();
    await expect.poll(async () => JSON.stringify(await record('el', 'EL-2026-0001').catch(() => null)), { timeout: 15_000 }).toContain('so I ask to be absent on Tuesday');
  } finally {
    await claude.close();
  }
});

test('the key is read by nobody, and changed only by the CEO and IT', { timeout: 90_000 }, async ({ app, screen }) => {
  const claude = await claudeStandIn();

  try {
    await recordsInCloud();
    const owner = await idToken(await makeAccount('owner', 'Mark Reyes'));
    const hr = await makeAccount('hr', 'Ana Cruz');
    const others = [await idToken(hr), await idToken(await makeAccount('intern', 'Bianca Torres')), await idToken(await makeAccount('staff', 'Jo Lim'))];
    const outsider = await idToken(await makeAccount());

    expect(await callFunction('saveClaudeKey', owner, { key: GOOD_KEY })).toBe(200);
    expect(await documentIds('secrets')).toEqual(['claude']);

    for (const token of [owner, ...others, outsider]) {
      expect(await asMember(token, '/secrets/claude')).toBe(403);
      expect(await asMember(token, '/secrets')).toBe(403);
      expect(await asMember(token, '/secrets/claude', { key: BAD_KEY })).toBe(403);
    }

    for (const token of [...others, outsider, null]) {
      for (const name of ['claudeKeyStatus', 'saveClaudeKey', 'removeClaudeKey']) expect(await callFunction(name, token, { key: GOOD_KEY })).toBe(403);
    }

    // Any member drafts; someone with a sign-in and no place in Keystone does not, nor does anyone past the size of a lead.
    claude.writes(TEXT);

    for (const token of others) expect(await callFunction('draftOwnerText', token, { place: 'Shaw Boulevard' })).toBe(200);

    for (const token of [outsider, null]) expect(await callFunction('draftOwnerText', token, { place: 'Shaw Boulevard' })).toBe(403);
    expect(await callFunction('draftOwnerText', others[0], { notes: 'x'.repeat(2000) })).toBe(400);

    // The same for the reason in a letter.
    claude.writes('as I am unwell and need to rest at home');
    expect(await callFunction('draftLetterReason', others[0], { said: 'sick' })).toBe(200);
    claude.writes(`I ask to be absent [days]. ${'I am sick. '.repeat(8)}`);
    expect(await callFunction('draftLetter', others[0], { said: 'sick' })).toBe(200);

    for (const name of ['draftLetterReason', 'draftLetter']) {
      for (const token of [outsider, null]) expect(await callFunction(name, token, { said: 'sick' })).toBe(403);
      expect(await callFunction(name, others[0], { said: '' })).toBe(400);
    }

    // The same for a photo, which has to be one.
    const photos = ['/9j/4AAQSkZJRg=='];

    claude.writes('{"numbers":[],"offer":"","property":""}');
    expect(await callFunction('readTarpPhoto', others[0], { photos })).toBe(200);

    for (const token of [outsider, null]) expect(await callFunction('readTarpPhoto', token, { photos })).toBe(403);
    expect(await callFunction('readTarpPhoto', others[0], { photos: ['not a photo'] })).toBe(400);

    // And the page is the CEO's and IT's.
    await openAs(app, screen, hr);
    await screen.getByRole('navigation', 'Keystone').getByRole('button', /^Settings/).tap();
    await expect(settingsList(screen)).not.toContainText(['Claude API Key']);

    expect(await callFunction('removeClaudeKey', owner)).toBe(200);
    expect(await documentIds('secrets')).toEqual([]);
    expect(await callFunction('draftOwnerText', others[0], { place: 'Shaw Boulevard' })).toBe(400);
  } finally {
    await claude.close();
  }
});

test('the connected systems\' way to Claude answers nobody else', { timeout: 60_000 }, async () => {
  const claude = await claudeStandIn();

  try {
    const token = await idToken(await makeAccount('it-intern', 'Paolo Santos'));

    expect(await callFunction('saveClaudeKey', token, { key: GOOD_KEY })).toBe(200);
    const before = claude.asked.length;

    // Not with no sign-in, nor with a member's: only a system's own server has the Google token it takes.
    for (const authorization of ['', `Bearer ${token}`]) {
      const told = await fetch(`http://127.0.0.1:5001/${PROJECT}/asia-southeast1/claudeForSystems/v1/messages`, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization }, body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 16, messages: [{ role: 'user', content: 'Hello' }] }),
      });

      expect([told.status, await told.json()]).toEqual([401, { type: 'error', error: { type: 'authentication_error', message: 'Only the APG systems named in Keystone may ask Claude here.' } }]);
    }

    expect(claude.asked.length).toBe(before);
  } finally {
    await claude.close();
  }
});
