import { test, type Browser } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import { emptyCloud, emptyFiles, expectHome, makeAccount, recordsInCloud, signIn } from '../cloud/emulators';

// Moving between the interns' three systems (docs/adr/0088): they share one page, so each opens once and a tab only
// changes what is shown. Their real pages, in Keystone as it ships.

const SYSTEMS = ['Onboard', 'Daily Progress', 'Certify'] as const;
const OPENS = { timeout: 30_000 };

const tabs = (screen: Screen) => screen.getByRole('navigation', 'Interns\' systems');
const tab = (screen: Screen, name: string) => tabs(screen).getByRole('link', { name, exact: true });

/** What only that system's page has. */
const page = (screen: Screen, name: string) => screen.getByRole('heading', { name: { Onboard: 'Interns', 'Daily Progress': 'Daily Report', Certify: 'Certificates' }[name] ?? name, exact: true, level: 1 });

async function press(screen: Screen, name: string) {
  await tab(screen, name).tap();
  await expect(tab(screen, name)).toHaveAttribute('aria-current', 'page');
  await expect(page(screen, name)).toBeVisible(OPENS);
}

/** Leaves a mark that only opening the page afresh takes away. */
const mark = (browser: Browser) => browser.evaluate(() => { document.body.dataset.sameNow = 'yes';

 return true; });

const samePage = (browser: Browser) => browser.evaluate(() => document.body.dataset.sameNow === 'yes');
const address = (browser: Browser) => browser.evaluate(() => location.pathname + location.search);

test.beforeEach(async ({ app, screen, browser }) => {
  await emptyCloud();
  await emptyFiles();
  const hr = await makeAccount('hr-intern', 'Liza Bautista');

  await recordsInCloud();
  await app.open('/');
  await signIn(screen, hr);
  await expectHome(screen);
  await screen.getByRole('navigation', 'Keystone').getByRole('button', 'Onboard').tap();
  await expect(page(screen, 'Onboard')).toBeVisible(OPENS);
  await mark(browser);
});

/** Daily Progress with nothing saved yet asks how to start, once for the whole company. */
async function startProgress(screen: Screen) {
  await tab(screen, 'Daily Progress').tap();
  await screen.getByRole('button', 'Start with no records').tap(OPENS);
  await expect(page(screen, 'Daily Progress')).toBeVisible(OPENS);
}

const placeOfTabs = (browser: Browser) => browser.evaluate(() => {
  const nav = document.querySelector('nav[aria-label="Interns\' systems"]');

  return JSON.stringify([nav, ...(nav?.querySelectorAll('a') ?? [])].map((it) => { const r = it?.getBoundingClientRect();

 return r ? [r.x, r.y, r.width] : []; }));
});

test('a tab changes the system without opening the page again, and never moves', { timeout: 120_000 }, async ({ screen, browser }) => {
  await startProgress(screen);

  // A desktop, a tablet and a phone.
  for (const [width, height] of [[1440, 900], [1040, 800], [390, 800]] as const) {
    await browser.setViewport({ width, height });
    const places = new Set<string>();

    for (const name of [...SYSTEMS, ...SYSTEMS]) {
      await press(screen, name);
      places.add(await placeOfTabs(browser));
      expect(await address(browser)).toMatch(new RegExp(`^/interns/${{ Onboard: 'onboard', 'Daily Progress': 'progress', Certify: 'certify' }[name]}`));
      // One system at a time: the others' headings are not on screen with it.
      await expect(screen.getByRole('heading', { level: 1 })).toHaveCount(1);
    }

    expect([...places]).toHaveLength(1);
  }

  expect(await samePage(browser)).toBe(true);
});

/** Presses a tab once the pill is still, and says how its slide there went: `ended`, or cut short, as when the tabs are hidden. */
const slideTo = (browser: Browser, name: string) => browser.evaluate(async (to) => {
  const nav = document.querySelector('nav[aria-label="Interns\' systems"]');

  if (!nav) return 'no tabs';
  const slides = () => nav.getAnimations({ subtree: true }).filter((it) => it instanceof CSSTransition && it.transitionProperty === 'transform');

  await Promise.allSettled(slides().map((it) => it.finished));
  nav.querySelector<HTMLElement>(`a[data-name="${to}"]`)?.click();
  // The press is shown at once; the next system comes after.
  await Promise.resolve();
  const [slide] = slides();

  return slide ? slide.finished.then(() => 'ended', () => 'cut short') : 'never slid';
}, name);

test('the pill slides all the way to the tab that is pressed, out of every system', { timeout: 120_000 }, async ({ screen, browser }) => {
  await startProgress(screen);
  await press(screen, 'Certify');
  await press(screen, 'Onboard');

  // Every way from one of the three to another.
  for (const name of ['Daily Progress', 'Certify', 'Onboard', 'Certify', 'Daily Progress', 'Onboard']) {
    expect(await slideTo(browser, name), `to ${name}`).toBe('ended');
    await expect(page(screen, name)).toBeVisible(OPENS);
  }
});

test('tabs pressed one right after another end on the last', { timeout: 120_000 }, async ({ screen, browser }) => {
  await startProgress(screen);
  await browser.evaluate(() => {
    const names = ['Certify', 'Onboard', 'Certify', 'Daily Progress', 'Onboard', 'Certify'];

    for (const name of names) document.querySelector<HTMLElement>(`nav[aria-label="Interns' systems"] a[data-name="${name}"]`)?.click();

    return true;
  });
  await expect(page(screen, 'Certify')).toBeVisible(OPENS);
  await expect(tab(screen, 'Certify')).toHaveAttribute('aria-current', 'page');
  expect(await address(browser)).toBe('/interns/certify');

  // Every one of them still opens whole.
  for (const name of SYSTEMS) await press(screen, name);
  expect(await samePage(browser)).toBe(true);
});

test('each system is as it was left, and its own tab goes to its first page', { timeout: 120_000 }, async ({ screen, browser }) => {
  const search = screen.getByRole('searchbox', /^Search/).or(screen.getByRole('textbox', /^Search/));

  await search.first().fill('Bautista');
  await press(screen, 'Certify');
  await press(screen, 'Onboard');
  await expect(search.first()).toHaveValue('Bautista');

  await screen.getByRole('link', 'Settings').tap();
  await expect(screen.getByRole('heading', { name: 'Settings', exact: true, level: 1 })).toBeVisible(OPENS);
  await tab(screen, 'Certify').tap();
  await expect(page(screen, 'Certify')).toBeVisible(OPENS);
  await tab(screen, 'Onboard').tap();
  await expect(screen.getByRole('heading', { name: 'Settings', exact: true, level: 1 })).toBeVisible(OPENS);
  await tab(screen, 'Onboard').tap();
  await expect(page(screen, 'Onboard')).toBeVisible(OPENS);
  expect(await samePage(browser)).toBe(true);
});

test('Back and Forward go between systems too', { timeout: 120_000 }, async ({ screen, browser }) => {
  await press(screen, 'Certify');
  await browser.evaluate(() => { history.back();

 return true; });
  await expect(page(screen, 'Onboard')).toBeVisible(OPENS);
  await expect(tab(screen, 'Onboard')).toHaveAttribute('aria-current', 'page');
  await browser.evaluate(() => { history.forward();

 return true; });
  await expect(page(screen, 'Certify')).toBeVisible(OPENS);
  expect(await address(browser)).toBe('/interns/certify');
  expect(await samePage(browser)).toBe(true);
});

test('Daily Progress goes on saving behind another system', { timeout: 120_000 }, async ({ screen, browser }) => {
  await startProgress(screen);
  // Straight after it opened, while it is still saving: no question from the browser, and nothing is lost.
  await press(screen, 'Onboard');
  await press(screen, 'Daily Progress');
  await expect(screen.getByText(/Saved at|Up to date/)).toBeVisible(OPENS);
  await expect(screen.getByRole('button', 'Start with no records')).toHaveCount(0);
  expect(await samePage(browser)).toBe(true);
});

test('unsaved settings are asked about before another system opens', { timeout: 120_000 }, async ({ screen, browser }) => {
  await press(screen, 'Certify');
  await screen.getByRole('link', 'Settings').tap();
  await expect(screen.getByRole('heading', { name: 'Settings', exact: true, level: 1 })).toBeVisible(OPENS);
  await screen.getByRole('textbox').first().fill('Changed, not saved');

  await tab(screen, 'Onboard').tap();
  const asks = screen.getByRole('dialog', 'Leave without saving?');

  await asks.getByRole('button', 'Keep editing').tap();
  await expect(screen.getByRole('textbox').first()).toHaveValue('Changed, not saved');
  await expect(tab(screen, 'Certify')).toHaveAttribute('aria-current', 'page');

  await tab(screen, 'Onboard').tap();
  await asks.getByRole('button', 'Leave without saving').tap();
  await expect(page(screen, 'Onboard')).toBeVisible(OPENS);
  expect(await samePage(browser)).toBe(true);
});

test('the last words typed on a certificate are saved when another system opens at once', { timeout: 120_000 }, async ({ screen, browser }) => {
  await press(screen, 'Certify');
  await screen.getByRole('button', /^Individual award/).tap(OPENS);
  const making = screen.getByRole('dialog');

  await making.getByRole('textbox', 'Award or event').fill('Best Team');
  await making.getByRole('radio', 'Someone else').tap();
  await making.getByRole('textbox', 'Name to print').fill('Andrea Reyes');
  await making.getByRole('button', 'Open in editor').tap();
  const name = screen.getByRole('complementary', 'Certificate details and text').getByRole('textbox').first();

  await expect(name).toBeVisible(OPENS);
  await expect(screen.getByText('Draft saved')).toBeVisible(OPENS);
  await name.fill('Andrea Reyes Santos');
  await tab(screen, 'Onboard').tap();
  await expect(page(screen, 'Onboard')).toBeVisible(OPENS);
  await tab(screen, 'Certify').tap();
  await expect(name).toHaveValue('Andrea Reyes Santos', OPENS);
  expect(await address(browser)).toMatch(/^\/interns\/certify\/certificates\//);
  expect(await samePage(browser)).toBe(true);
});
