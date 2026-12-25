import { test, type Browser } from '@e2e-dev/web';
import { expect, type Screen } from 'e2e';
import { openSettings } from '../support/rail';

// Appearance (packages/modules/appearance, docs/adr/0085): the theme, the sizes, contrast and motion of this device,
// changed at once and kept after a reload. Every screen at the largest sizes on a phone and tablet is
// e2e/mobile/layout.e2e.ts.

const pick = (screen: Screen, group: string, name: string) => screen.getByRole('radiogroup', group).getByRole('radio', name).tap();

/** The ground's colour once the page is drawn again, as red, green and blue added up: dark is near 0, light near 765. */
const ground = (browser: Browser) => browser.evaluate(async () => {
  await new Promise((drawn) => { requestAnimationFrame(() => requestAnimationFrame(drawn)); });

  return (getComputedStyle(document.body).backgroundColor.match(/\d+/g) ?? []).slice(0, 3).reduce((sum, c) => sum + Number(c), 0);
});

/** How wide something is drawn, in the window's own px. */
const widthOf = (browser: Browser, selector: string) => browser.evaluate((s: string) => document.querySelector(s)?.getBoundingClientRect().width ?? 0, selector);

test('turns Keystone light at once, on every screen, and still after a reload, with the paper as it was', async ({ app, screen, browser }) => {
  await app.open('/');
  expect(await ground(browser)).toBeLessThan(100);

  await openSettings(screen, 'Appearance');
  await expect(screen.getByRole('radio', 'Dark')).toBeChecked();
  await pick(screen, 'Theme', 'Light');
  expect(await ground(browser)).toBeGreaterThan(650);

  await browser.reload();
  await expect(screen.getByRole('radio', 'Light')).toBeChecked();
  expect(await ground(browser)).toBeGreaterThan(650);

  await app.open('/#vouchers');
  await screen.getByRole('tab', /^Voucher entry/).tap();
  await expect(screen.getByRole('article', /^Check voucher/)).toBeVisible();

  const paper = () => browser.evaluate(() => {
    const p = document.querySelector('[data-ui="document"]');

    return p && [getComputedStyle(p).backgroundColor, getComputedStyle(p).color, ...[...p.querySelectorAll('*')].map((e) => `${getComputedStyle(e).color} ${getComputedStyle(e).fontSize}`)].join();
  });

  const asLight = await paper();

  await browser.evaluate(() => localStorage.removeItem('keystone.look'));
  await browser.reload();
  await screen.getByRole('tab', /^Voucher entry/).tap();
  await expect(screen.getByRole('article', /^Check voucher/)).toBeVisible();
  expect(await ground(browser)).toBeLessThan(100);
  expect(await paper()).toBe(asLight);
});

test('goes light and dark with the device when asked to', async ({ app, screen, browser }) => {
  await browser.emulateMedia({ colorScheme: 'light' });
  await app.open('/#appearance');
  // Dark until chosen, whatever the device is.
  expect(await ground(browser)).toBeLessThan(100);

  await pick(screen, 'Theme', 'Same as this device');
  expect(await ground(browser)).toBeGreaterThan(650);
  await browser.emulateMedia({ colorScheme: 'dark' });
  expect(await ground(browser)).toBeLessThan(100);
});

test('makes the words larger, and no amount or number in a register is cut short', async ({ app, screen, browser }) => {
  await app.open('/#appearance');
  await pick(screen, 'Text size', 'Large');
  await app.open('/#vouchers');
  await expect(screen.getByRole('table', 'Voucher register')).toBeVisible();

  expect(await browser.evaluate(() => [...document.querySelectorAll('table[aria-label="Voucher register"] tbody td')].flatMap((td) => (td.scrollWidth > td.clientWidth ? [td.textContent] : [])))).toEqual([]);
});

test('makes everything larger, with a menu still under its button and a dialog in the window', async ({ app, screen, browser }) => {
  await app.open('/#appearance');
  const rail = await widthOf(browser, 'nav[aria-label="Keystone"]');

  await pick(screen, 'Display size', '125%');
  expect(Math.round(await widthOf(browser, 'nav[aria-label="Keystone"]'))).toBe(Math.round(rail * 1.25));

  await app.open('/#preferences');
  const box = screen.getByRole('combobox', 'Open Keystone on');

  await box.tap();
  await expect(screen.getByRole('listbox')).toBeVisible();

  const [field, list] = await browser.evaluate(() => [document.querySelector('[role="combobox"]'), document.querySelector('[role="listbox"]')?.closest('.ui-scaled')].map((e) => {
    const r = e?.getBoundingClientRect();

    return { left: Math.round(r?.left ?? 0), width: Math.round(r?.width ?? 0), top: r?.top ?? 0, bottom: r?.bottom ?? 0 };
  }));

  expect({ left: list.left, width: list.width }).toEqual({ left: field.left, width: field.width });
  expect(list.top).toBeGreaterThan(field.bottom);
  expect(list.bottom).toBeLessThanOrEqual(await browser.evaluate(() => innerHeight));
});

test('puts back how Keystone first looks', async ({ app, screen, browser }) => {
  await app.open('/#appearance');
  await expect(screen.getByRole('button', 'Reset')).toBeDisabled();
  await pick(screen, 'Theme', 'Light');
  await pick(screen, 'Contrast', 'Higher');
  await pick(screen, 'Motion', 'Reduced');

  await screen.getByRole('button', 'Reset').tap();
  await expect(screen.getByRole('radio', 'Dark')).toBeChecked();
  await expect(screen.getByRole('radiogroup', 'Contrast').getByRole('radio', 'Normal')).toBeChecked();
  await expect(screen.getByRole('radiogroup', 'Motion').getByRole('radio', 'Full')).toBeChecked();
  expect(await ground(browser)).toBeLessThan(100);
});
