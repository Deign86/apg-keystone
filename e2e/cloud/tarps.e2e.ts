import type { Browser } from '@e2e-dev/web';
import { test } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import { pick } from '../support/letters';
import { anotherComputer } from './another-computer';
import { asMember, deleteAsMember, documentIds, emptyCloud, emptyFiles, expectHome, filesInCloud, idToken, makeAccount, record, recordsInCloud, signIn } from './emulators';

// Property Leads in the cloud (docs/adr/0096): an intern adds some, List-It says its number is on a listing, and
// another caller on another computer sees it and calls. List-It's own server is never reached: a stand-in answers here.

const FOLDER = '1AbCdEfGhIjKlMnOp';
const LIST_IT = '**/findOwner';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' };

test.beforeEach(async () => {
  await emptyCloud();
  await emptyFiles();
});

async function openAs(app: { clearState(): Promise<void>; open(path: string): Promise<void> }, screen: Screen, account: Parameters<typeof signIn>[1]) {
  await app.clearState();
  await app.open('/');
  await signIn(screen, account);
  await expectHome(screen);
  await app.open('/#tarps');
  await expect(screen.getByRole('heading', { name: 'Property Leads', level: 1 })).toBeVisible();
}

/** Answers for List-It: the folders with each number, or a refusal. Returns the numbers it was asked about. */
async function listItAnswers(browser: Browser, folders: Record<string, string[]> | null): Promise<string[]> {
  const asked: string[] = [];

  await browser.route(LIST_IT, async (route) => {
    const body = route.request.postData;

    if (!body) return route.fulfill({ status: 204, headers: CORS });
    const { data } = JSON.parse(body);

    asked.push(data.words);

    return folders
      ? route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ result: { folderIds: folders[data.words] ?? [] } }) })
      : route.fulfill({ status: 403, headers: CORS, contentType: 'application/json', body: JSON.stringify({ error: { status: 'PERMISSION_DENIED', message: 'No.' } }) });
  });

  return asked;
}

test('an intern imports tarps, List-It has its number, and another caller sees both and calls', { timeout: 120_000 }, async ({ app, screen, browser }) => {
  const bianca = await makeAccount('intern', 'Bianca Torres');
  const ana = await makeAccount('marketing', 'Ana Cruz');

  await recordsInCloud();
  const asked = await listItAnswers(browser, { '09175550142': [FOLDER] });

  await openAs(app, screen, bianca);
  await screen.getByRole('button', 'Import photos…').setInputFiles('e2e/support/fixtures/tarps.csv');
  await expect(screen.getByRole('dialog', '2 leads added.')).toBeVisible();
  await expect.poll(() => documentIds('tarps'), { timeout: 10_000 }).toEqual(['PL-2026-0001', 'PL-2026-0002']);

  // The one with a number that can be read is looked for; its other number is on no listing.
  await screen.getByRole('button', 'Check 1 in List-It').tap();
  await expect(screen.getByRole('region', 'To call').getByRole('article', /^PL-2026-0001/)).toContainText('1 listing in List-It');
  expect(asked.sort()).toEqual(['0285550199', '09175550142']);
  await expect.poll(async () => JSON.stringify(await record('tarps', 'PL-2026-0001')), { timeout: 10_000 }).toContain(FOLDER);

  await openAs(app, screen, ana);
  await screen.getByRole('region', 'To call').getByText('Shaw Boulevard, Mandaluyong').tap();
  const sheet = screen.getByRole('dialog', 'PL-2026-0001 · Shaw Boulevard, Mandaluyong');

  await expect(sheet.getByText('This number is on 1 listing in List-It already. Open it to see if this property is there.')).toBeVisible();
  await expect(sheet.getByRole('link', 'Open listing 1')).toHaveAttribute('href', `https://drive.google.com/drive/folders/${FOLDER}`);
  await pick(screen, sheet, 'How it went', 'No answer');
  await sheet.getByRole('button', 'Save call').tap();
  await expect(sheet.getByRole('list', 'Calls')).toContainText('Ana Cruz');

  // It is that listing: nothing more to call about.
  await sheet.getByRole('button', 'Listing 1 is this property').tap();
  await sheet.getByRole('form', 'Mark as listed').getByRole('button', 'Mark as listed').tap();
  await expect(sheet.getByText('Already listed')).toBeVisible();
  await expect.poll(async () => JSON.stringify(await record('tarps', 'PL-2026-0001')), { timeout: 10_000 }).toContain('"had"');
  await browser.unroute(LIST_IT);
});

test('a photo one member imports, another sees', async ({ app, screen }) => {
  await recordsInCloud();
  await openAs(app, screen, await makeAccount('intern', 'Bianca Torres'));
  await screen.getByRole('button', 'Import photos…').setInputFiles(['e2e/support/fixtures/tarps.csv', 'shared/logo.png']);
  await expect.poll(() => filesInCloud('keystone/apg/files/tarps/'), { timeout: 10_000 }).toHaveLength(1);
  // The leads are saved once their photos are: leaving before that would leave them behind.
  await expect.poll(() => documentIds('tarps'), { timeout: 10_000 }).toEqual(['PL-2026-0001', 'PL-2026-0002']);

  await openAs(app, screen, await makeAccount('marketing', 'Ana Cruz'));
  await screen.getByRole('region', 'To call').getByText('Shaw Boulevard, Mandaluyong').tap();
  await expect(screen.getByRole('dialog', /^PL-2026-0001/).getByRole('img', 'Photo 1 of PL-2026-0001')).toBeVisible();
});

test('two callers at once: each keeps their own call, and sees the other\'s as it is saved', { timeout: 120_000 }, async ({ app, screen, browser }) => {
  const bianca = await makeAccount('intern', 'Bianca Torres');
  const ana = await makeAccount('marketing', 'Ana Cruz');

  await recordsInCloud();
  await listItAnswers(browser, {});
  await openAs(app, screen, bianca);
  await screen.getByRole('button', 'Add a lead').first().tap();
  const form = screen.getByRole('form', 'New lead');

  await form.getByRole('textbox', 'Phone numbers').fill('0917 555 0142');
  await form.getByRole('textbox', 'Place').fill('Shaw Boulevard');
  await form.getByRole('button', 'Save lead').tap();
  const hers = screen.getByRole('dialog', 'PL-2026-0001 · Shaw Boulevard');

  await expect(hers.getByText('No listing in List-It had this number today.')).toBeVisible();
  await expect.poll(() => documentIds('tarps'), { timeout: 10_000 }).toEqual(['PL-2026-0001']);
  const anas = await anotherComputer(browser, ana);

  try {
    await anas.page.route(LIST_IT, (route) => route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: '{"result":{"folderIds":[]}}' }));
    await anas.page.goto(`${new URL(anas.page.url()).origin}/#tarps`);
    await anas.page.getByRole('region', { name: 'To call', exact: true }).getByText('Shaw Boulevard').click();
    const other = anas.page.getByRole('dialog', { name: 'PL-2026-0001 · Shaw Boulevard' });

    await other.getByRole('combobox', { name: 'How it went' }).click();
    await anas.page.getByRole('option', { name: 'No answer' }).click();
    await other.getByRole('button', { name: 'Save call' }).click();

    // Bianca has the same lead open: she sees Ana has just called before she does.
    await expect(hers.getByRole('list', 'Calls')).toContainText('Ana Cruz', { timeout: 15_000 });
    await expect(hers.getByText('Call back')).toBeVisible();
    await pick(screen, hers, 'How it went', 'Answered, will list with us');
    await hers.getByRole('button', 'Save call').tap();
    await other.getByText('In talks').waitFor({ timeout: 15_000 });
    await expect(hers.getByRole('list', 'Calls').getByRole('listitem')).toHaveCount(2);
    const saved = JSON.stringify(await record('tarps', 'PL-2026-0001'));

    expect(saved).toContain('Ana Cruz');
    expect(saved).toContain('Bianca Torres');
  } finally {
    await anas.close();
  }
});

test('a lead is deleted for everyone with its photo, but not a photo another lead shows', { timeout: 120_000 }, async ({ app, screen, browser }) => {
  const ana = await makeAccount('marketing', 'Ana Cruz');

  await recordsInCloud();
  await listItAnswers(browser, {});
  await openAs(app, screen, await makeAccount('intern', 'Bianca Torres'));

  // The same photo by hand on two leads, as when one tarp names two properties. It is kept once.
  for (const place of ['Shaw Boulevard', 'Kapitolyo']) {
    await screen.getByRole('button', 'Add a lead').first().tap();
    const form = screen.getByRole('form', 'New lead');

    await form.getByRole('button', 'Add photos…').setInputFiles('shared/logo.png');
    await expect(form.getByRole('list', 'Photos')).toContainText('logo.png');
    await form.getByRole('textbox', 'Place').fill(place);
    await form.getByRole('textbox', 'Phone numbers').fill('0917 555 0142');
    await form.getByRole('button', 'Save lead').tap();
    await screen.getByRole('dialog', new RegExp(`· ${place}$`)).getByRole('button', 'Close').tap();
  }

  await expect.poll(() => documentIds('tarps'), { timeout: 10_000 }).toEqual(['PL-2026-0001', 'PL-2026-0002']);
  expect(await filesInCloud('keystone/apg/files/tarps/')).toHaveLength(1);

  const remove = async (no: string, place: string) => {
    await screen.getByRole('button', `Actions for ${no}, ${place}`).tap();
    await screen.getByRole('menuitem', 'Delete…').tap();
    const sure = screen.getByRole('alertdialog', `Delete ${no}?`);

    await sure.getByRole('checkbox').tap();
    await sure.getByRole('button', 'Delete').tap();
  };

  const anas = await anotherComputer(browser, ana);

  try {
    await anas.page.route(LIST_IT, (route) => route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: '{"result":{"folderIds":[]}}' }));
    await anas.page.goto(`${new URL(anas.page.url()).origin}/#tarps`);
    await anas.page.getByText('Shaw Boulevard').click();
    const hers = anas.page.getByRole('dialog', { name: 'PL-2026-0001 · Shaw Boulevard' });

    await hers.waitFor();
    // Given up, nothing goes.
    await screen.getByRole('button', 'Actions for PL-2026-0001, Shaw Boulevard').tap();
    await screen.getByRole('menuitem', 'Delete…').tap();
    await screen.getByRole('alertdialog', 'Delete PL-2026-0001?').getByRole('button', 'Cancel').tap();
    await remove('PL-2026-0001', 'Shaw Boulevard');
    await expect.poll(() => documentIds('tarps'), { timeout: 10_000 }).toEqual(['PL-2026-0002']);

    // Ana had it open: it closes, and the other lead and its photo are as they were.
    await hers.waitFor({ state: 'hidden', timeout: 15_000 });
    await anas.page.getByText('Kapitolyo').click();
    await anas.page.getByRole('img', { name: 'Photo 1 of PL-2026-0002' }).waitFor({ timeout: 15_000 });
    expect(await filesInCloud('keystone/apg/files/tarps/')).toHaveLength(1);
  } finally {
    await anas.close();
  }

  // The last lead that shows the photo takes it along, and a reload brings nothing back.
  await remove('PL-2026-0002', 'Kapitolyo');
  await expect.poll(() => filesInCloud('keystone/apg/files/tarps/'), { timeout: 10_000 }).toEqual([]);
  await expect.poll(() => documentIds('tarps'), { timeout: 10_000 }).toEqual([]);
  await app.open('/#tarps');
  await expect(screen.getByText('No leads yet. Import the photos from an ocular, or add one by hand.')).toBeVisible({ timeout: 15_000 });
  await browser.unroute(LIST_IT);
});

test('List-It refusing is said, and never shown as no listing found', async ({ app, screen, browser }) => {
  await recordsInCloud();
  await listItAnswers(browser, null);
  await openAs(app, screen, await makeAccount('intern', 'Bianca Torres'));
  await screen.getByRole('button', 'Import photos…').setInputFiles('e2e/support/fixtures/tarps.csv');
  await screen.getByRole('button', 'Check 1 in List-It').tap();
  await expect(screen.getByRole('alert')).toContainText('List-It does not open for this account yet, so its listings could not be checked.');
  await expect(screen.getByRole('region', 'To call').getByRole('article', /^PL-2026-0001/)).not.toContainText('List-It');
  await browser.unroute(LIST_IT);
});

test('firestore.rules open tarps to every member and to nobody else', async () => {
  await recordsInCloud();
  const outsider = await idToken(await makeAccount());

  for (const role of ['owner', 'marketing', 'intern'] as const) {
    const token = await idToken(await makeAccount(role, 'Bianca Torres'));

    expect(await asMember(token, '/tarps/PL-2026-0001', { body: '{}' })).toBe(200);
    expect(await asMember(token, '/tarps')).toBe(200);
    // Only a record as Keystone writes one.
    expect(await asMember(token, '/tarps/PL-2026-0002', { body: '{}', uid: 'someone' })).toBe(403);
    expect(await deleteAsMember(token, '/tarps/PL-2026-0001')).toBe(200);
  }

  expect(await asMember(outsider, '/tarps')).toBe(403);
  expect(await asMember(outsider, '/tarps/PL-2026-0001', { body: '{}' })).toBe(403);
});
