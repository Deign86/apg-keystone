import { test } from '@e2e-dev/web';
import { expect } from 'e2e';

// The APG map (packages/connectors/apg-map): a shortcut on Home that opens List-It's map of the listings in the browser,
// where it asks for a Keystone account (docs/adr/0114). The new tab is caught here instead of opened.

test('is a map pin on Home', async ({ app, screen, browser }) => {
  await app.open('/');

  await expect(screen.getByRole('button', 'Open APG Map')).toBeVisible();

  const width = await browser.evaluate(async () => {
    const img = document.querySelector('button[aria-label="Open APG Map"] img');

    return img instanceof HTMLImageElement ? img.decode().then(() => img.naturalWidth, () => 0) : 0;
  });

  expect(width).toBeGreaterThan(0);
});

test('opens the map at its own address', async ({ app, screen, browser }) => {
  await app.open('/');
  // Write what would open in a new tab onto the page, where the locator below waits for it.
  await browser.evaluate(() => {
    window.open = (url) => {
      document.body.append(Object.assign(document.createElement('output'), { textContent: `Opened ${String(url)}` }));

      return null;
    };
  });

  await screen.getByRole('button', 'Open APG Map').tap();

  await expect(screen.getByText('Opened https://listit.alphapremiergroup.com/#/map')).toBeVisible();
});
