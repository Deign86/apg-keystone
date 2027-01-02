import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { claudeStandIn, GOOD_KEY } from './claude-stand-in';
import { asMember, documentIds, emptyCloud, emptyFiles, expectHome, idToken, makeAccount, PROJECT, recordsInCloud, saveElsewhere, signIn } from './emulators';

// Claude turning the company away, as Anthropic does when it is busy, out of credit or down (docs/adr/0101, 0102, 0105): each screen that asks
// says why in a sentence, keeps what was typed, and works again once Claude does. That each works at all is claude.e2e.ts.

const BUSY = { status: 429, type: 'rate_limit_error', message: 'Slow down.' };
const NO_CREDIT = { status: 400, type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' };
const DOWN = { status: 529, type: 'overloaded_error', message: 'Overloaded' };

/** What a person is told of each. */
const SENTENCES = [
  [BUSY, 'Claude is asked too much right now. Try again in a minute.'],
  [NO_CREDIT, 'Anthropic refused the request: Your credit balance is too low to access the Anthropic API.'],
  [DOWN, 'Claude could not be reached. Try again in a minute.'],
] as const;

const LEAD = { no: 'PL-2026-0001', date: '2026-11-02', by: 'Ana Cruz', offer: 'Lease', numbers: ['0917 555 0142'], contact: 'Liza Ramos', place: 'Shaw Boulevard', property: 'Warehouse, 500 sqm', notes: '', photos: [], calls: [] };

/** IT's key, put in past the screen, which claude.e2e.ts walks. */
async function putKeyIn() {
  const token = await idToken(await makeAccount('it-intern', 'Paolo Santos'));

  const kept = await fetch(`http://127.0.0.1:5001/${PROJECT}/asia-southeast1/saveClaudeKey`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ data: { key: GOOD_KEY } }),
  });

  expect(kept.status).toBe(200);
}

test.beforeEach(async () => {
  await emptyCloud();
  await emptyFiles();
  await recordsInCloud();
});

test('a text to an owner is not drafted while Claude is away, and is once it is back', { timeout: 120_000 }, async ({ app, screen, browser }) => {
  const claude = await claudeStandIn();

  try {
    await putKeyIn();
    await saveElsewhere('tarps', LEAD.no, LEAD);
    // List-It is not part of this: it knows of no listing.
    await browser.route('**/findOwner', (route) => route.fulfill({
      status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: '{"result":{"folderIds":[]}}',
    }));
    await app.open('/');
    await signIn(screen, await makeAccount('intern', 'Bianca Torres'));
    await expectHome(screen);
    await app.open('/#tarps');
    await screen.getByRole('region', 'To call').getByText('Shaw Boulevard').tap();
    const sheet = screen.getByRole('dialog', 'PL-2026-0001 · Shaw Boulevard');

    for (const [{ status, type, message }, sentence] of SENTENCES) {
      claude.refuses(status, type, message);
      await sheet.getByRole('button', 'Draft a text').tap();
      await expect(sheet.getByRole('alert')).toHaveText(sentence, { timeout: 30_000 });
    }

    // An answer with nothing in it is no text.
    claude.writes('');
    await sheet.getByRole('button', 'Draft a text').tap();
    await expect(sheet.getByRole('alert')).toHaveText('Claude did not finish a text for this lead. Try again.', { timeout: 20_000 });
    await expect(sheet.getByRole('textbox', 'Message')).toHaveCount(0);

    claude.writes('Good day, Liza Ramos. Is your warehouse open to brokers?');
    await sheet.getByRole('button', 'Draft a text').tap();
    await expect(sheet.getByRole('textbox', 'Message')).toHaveValue('Good day, Liza Ramos. Is your warehouse open to brokers?', { timeout: 20_000 });
    await expect(sheet.getByRole('alert')).toHaveCount(0);
  } finally {
    await claude.close();
  }
});

test('a lead is saved by hand when Claude cannot read its photo', { timeout: 120_000 }, async ({ app, screen }) => {
  const claude = await claudeStandIn();

  try {
    await putKeyIn();
    await app.open('/');
    await signIn(screen, await makeAccount('intern', 'Bianca Torres'));
    await expectHome(screen);
    await app.open('/#tarps');
    await screen.getByRole('button', 'Add a lead').first().tap();
    const form = screen.getByRole('form', 'New lead');

    claude.refuses(DOWN.status, DOWN.type, DOWN.message);
    await form.getByRole('button', 'Add photos…').setInputFiles('shared/logo.png');
    await expect(form.getByRole('status')).toHaveText('Claude did not read the photo, so fill this in yourself. Claude could not be reached. Try again in a minute.', { timeout: 30_000 });

    // Words that are not the answer asked for fill nothing in.
    claude.writes('I see a sign.');
    await form.getByRole('button', 'Read the photo').tap();
    await expect(form.getByRole('status')).toHaveText('Claude did not read the photo, so fill this in yourself. Claude did not finish reading.', { timeout: 20_000 });
    await expect(form.getByRole('textbox', 'Phone numbers')).toHaveValue('');

    await form.getByRole('textbox', 'Phone numbers').fill('0917 555 0143');
    await form.getByRole('textbox', 'Place').fill('Pasig');
    await screen.getByRole('button', 'Save lead').tap();
    await expect(screen.getByRole('dialog', 'PL-2026-0001 · Pasig').getByRole('link', 'Call 0917 555 0143')).toBeVisible();
    await expect.poll(() => documentIds('tarps'), { timeout: 10_000 }).toEqual(['PL-2026-0001']);
  } finally {
    await claude.close();
  }
});

test('the reason in a letter stays as it was typed while Claude is away, and the letter is drafted once it is back', { timeout: 120_000 }, async ({ app, screen }) => {
  const claude = await claudeStandIn();

  try {
    await putKeyIn();
    await app.open('/');
    await signIn(screen, await makeAccount('intern', 'Bianca Torres'));
    await expectHome(screen);
    await app.open('/#excuses');
    await screen.getByRole('button', 'New letter').tap();
    const form = screen.getByRole('form', 'New letter');
    const reason = form.getByRole('textbox', 'Reason');
    const letter = form.getByRole('textbox', 'Letter');

    await reason.fill('masama pakiramdam ko');

    for (const [{ status, type, message }, sentence] of SENTENCES) {
      claude.refuses(status, type, message);
      await form.getByRole('button', 'Draft the letter with Claude').tap();
      await expect(form.getByRole('alert')).toHaveText(sentence, { timeout: 30_000 });
      await expect(reason).toHaveValue('masama pakiramdam ko');
      await expect(letter).toHaveCount(0);
    }

    claude.writes('I respectfully ask for permission to be absent [days] because I am unwell.\n\nThank you for your kind consideration.');
    await form.getByRole('button', 'Draft the letter with Claude').tap();
    await expect(letter).toHaveValue('I respectfully ask for permission to be absent on Tuesday, November 03, 2026 because I am unwell.\n\nThank you for your kind consideration.', { timeout: 20_000 });
    await expect(form.getByRole('alert')).toHaveCount(0);
    await expect(reason).toHaveValue('masama pakiramdam ko');
  } finally {
    await claude.close();
  }
});

test('what each system has used of Claude is read and changed by nobody', { timeout: 60_000 }, async () => {
  const members = await Promise.all([makeAccount('owner', 'Mark Reyes'), makeAccount('it-intern', 'Paolo Santos'), makeAccount('intern', 'Bianca Torres')]);

  for (const member of members) {
    const token = await idToken(member);

    for (const path of ['/claude-use', '/claude-use/list-it-2026-11']) expect(await asMember(token, path)).toBe(403);
    // Or a member could put a system past its limit, or back under it.
    expect(await asMember(token, '/claude-use/list-it-2026-11', { usd: '0' })).toBe(403);
  }
});
