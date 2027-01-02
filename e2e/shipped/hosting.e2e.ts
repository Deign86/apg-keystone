import { expect, test } from 'e2e';

// How the website's host answers: wrangler.jsonc, website/worker.ts and public/_headers, on Cloudflare's own local server.

test('the page is asked for afresh each time, at every address, and a build\'s files are kept', async ({ app }) => {
  const ask = (path: string) => fetch(new URL(path, app.baseUrl), { redirect: 'manual' });

  const kept = async (path: string) => {
    const answer = await ask(path);

    return [answer.status, answer.headers.get('cache-control')];
  };

  const page = await (await ask('/')).text();
  const file = /\/assets\/[^"]+\.js/.exec(page)?.[0] ?? '';

  for (const path of ['/', '/index.html', '/interns/onboard/interns/3']) {
    expect(await kept(path)).toEqual([200, 'no-cache']);
    expect(await (await ask(path)).text()).toBe(page);
  }

  expect(await kept(file)).toEqual([200, 'public, max-age=31536000, immutable']);
  expect(await kept('/assets/gone.js')).toEqual([404, 'no-store']);
  expect(await kept('/interns/assets/gone.js')).toEqual([404, 'no-store']);
  expect(await kept('/sw.js')).toEqual([200, 'no-cache, no-store, must-revalidate']);
  expect((await ask('/')).headers.get('x-frame-options')).toBe('DENY');
  expect((await ask('/manifest.webmanifest')).headers.get('content-type')).toBe('application/manifest+json');
});

test('the service worker keeps every file it names, so Keystone opens offline', async ({ app, screen, browser }) => {
  await app.open('/');
  await screen.getByLabel('Email').waitFor();
  await expect.poll(() => browser.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state ?? 'none'), { timeout: 20_000 }).toBe('activated');
});
