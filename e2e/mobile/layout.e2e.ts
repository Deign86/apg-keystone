import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { layoutProblems, SCREENS } from '../support/mobile';
import { SIZES } from '../support/touch';

// Every screen the rail lists, and every tab on it, at every phone and tablet size, upright and on its side: nothing
// scrolls sideways or is cut off, and every control takes a finger (44 × 44 px). Walked once, on the phone target; the
// sizes are set here, so the tablet target would only walk them again.

test('every screen fits and takes a finger at every phone and tablet size, upright and on its side', { timeout: 600_000 }, async ({ app, screen, browser }) => {
  await app.open('/');
  test.skip(!(await browser.evaluate(() => /iPhone/.test(navigator.userAgent))), 'the phone target walks every size');
  const problems: string[] = [];

  for (const [width, height] of SIZES) {
    await browser.setViewport({ width, height });

    for (const id of SCREENS) {
      await browser.evaluate((route: string) => { location.hash = route; }, `#${id}`);
      await expect(screen.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
      await expect(screen.getByText('This screen hit a problem')).toBeHidden();
      problems.push(...(await layoutProblems(browser)).map((p) => `${width}×${height} ${p}`));
    }
  }

  expect(problems).toEqual([]);
});

// Larger than the phone draws it, where there is least room (docs/adr/0085); and smaller, where a finger still needs 44px.
for (const [look, name] of [['{"size":"125","text":"large","theme":"light"}', 'at the largest sizes'], ['{"size":"90","text":"small"}', 'at the smallest sizes']] as const) {
  test(`the open screen fits and takes a finger, ${name}, on this device`, { timeout: 120_000 }, async ({ app, browser }) => {
    await app.open('/');
    await browser.evaluate((kept: string) => localStorage.setItem('keystone.look', kept), look);

    for (const id of SCREENS) {
      await app.open(`/?${id}#${id}`);

      expect(await layoutProblems(browser)).toEqual([]);
    }
  });
}

test('the open screen fits and takes a finger, on this device', async ({ app, browser }) => {
  for (const id of SCREENS) {
    await app.open(`/#${id}`);

    expect(await layoutProblems(browser)).toEqual([]);
  }
});
