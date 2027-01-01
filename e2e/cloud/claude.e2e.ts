import type { Browser } from '@e2e-dev/web';
import { test } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import { openSettings, settingsList } from '../support/rail';
import { BAD_KEY, claudeStandIn, GOOD_KEY } from './claude-stand-in';
import { asMember, documentIds, emptyCloud, expectHome, idToken, makeAccount, PROJECT, record, recordsInCloud, saveElsewhere, signIn, type Account } from './emulators';

// Claude drafting the text to a property's owner (docs/adr/0101), through Keystone's own functions in the emulator and a stand-in for
// Claude: IT puts the key in, an intern drafts, changes and copies a text, and nobody reads the key back.

const TEXT = 'Good day, Liza Ramos. This is Bianca Torres of Alpha Premier Group. Is your warehouse on Shaw Boulevard open to brokers?';
const LEAD = { no: 'PL-2026-0001', date: '2026-11-02', by: 'Ana Cruz', offer: 'Lease', numbers: ['0917 555 0142', '(02) 8555 0199'], contact: 'Liza Ramos', place: 'Shaw Boulevard', property: 'Warehouse, 500 sqm', notes: '', photos: [], calls: [] };

test.beforeEach(async () => {
  await emptyCloud();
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
const ask = async (name: string, token: string | null, data: Record<string, string> | null = null) => (await fetch(`http://127.0.0.1:5001/${PROJECT}/asia-southeast1/${name}`, {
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
    expect(told?.text).toContain('Texting: Bianca Torres');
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

test('a lead deleted while its text is written stays deleted', { timeout: 120_000 }, async ({ app, screen, browser }) => {
  const claude = await claudeStandIn();

  try {
    const it = await makeAccount('it-intern', 'Paolo Santos');
    const token = await idToken(it);

    await recordsInCloud();
    await saveElsewhere('tarps', LEAD.no, LEAD);
    await noListings(browser);
    expect(await ask('saveClaudeKey', token, { key: GOOD_KEY })).toBe(200);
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

test('the key is read by nobody, and changed only by the CEO and IT', { timeout: 90_000 }, async ({ app, screen }) => {
  const claude = await claudeStandIn();

  try {
    await recordsInCloud();
    const owner = await idToken(await makeAccount('owner', 'Mark Reyes'));
    const hr = await makeAccount('hr', 'Ana Cruz');
    const others = [await idToken(hr), await idToken(await makeAccount('intern', 'Bianca Torres')), await idToken(await makeAccount('staff', 'Jo Lim'))];
    const outsider = await idToken(await makeAccount());

    expect(await ask('saveClaudeKey', owner, { key: GOOD_KEY })).toBe(200);
    expect(await documentIds('secrets')).toEqual(['claude']);

    for (const token of [owner, ...others, outsider]) {
      expect(await asMember(token, '/secrets/claude')).toBe(403);
      expect(await asMember(token, '/secrets')).toBe(403);
      expect(await asMember(token, '/secrets/claude', { key: BAD_KEY })).toBe(403);
    }

    for (const token of [...others, outsider, null]) {
      for (const name of ['claudeKeyStatus', 'saveClaudeKey', 'removeClaudeKey']) expect(await ask(name, token, { key: GOOD_KEY })).toBe(403);
    }

    // Any member drafts; someone with a sign-in and no place in Keystone does not, nor does anyone past the size of a lead.
    claude.writes(TEXT);

    for (const token of others) expect(await ask('draftOwnerText', token, { place: 'Shaw Boulevard' })).toBe(200);

    for (const token of [outsider, null]) expect(await ask('draftOwnerText', token, { place: 'Shaw Boulevard' })).toBe(403);
    expect(await ask('draftOwnerText', others[0], { notes: 'x'.repeat(2000) })).toBe(400);

    // And the page is the CEO's and IT's.
    await openAs(app, screen, hr);
    await screen.getByRole('navigation', 'Keystone').getByRole('button', /^Settings/).tap();
    await expect(settingsList(screen)).not.toContainText(['Claude API Key']);

    expect(await ask('removeClaudeKey', owner)).toBe(200);
    expect(await documentIds('secrets')).toEqual([]);
    expect(await ask('draftOwnerText', others[0], { place: 'Shaw Boulevard' })).toBe(400);
  } finally {
    await claude.close();
  }
});
