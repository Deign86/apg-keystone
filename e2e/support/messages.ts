import type { Browser } from '@e2e-dev/web';

// Keystone's messages (toasts, in @keystone/ui) float over the screen, at the bottom of the window or, while that would
// cover what a person is working on, at the top. A tap where one lies lands on it instead of on what is under it.

/**
 * The words of the button a tap in the middle of the button `name` lands on: none where a message lies over it. Measured
 * in the page in one go, as a form can still be growing under a refusal, once what was done last is drawn.
 */
export function tappedOn(browser: Browser, name: string) {
  return browser.evaluate(async (words: string) => {
    await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
    const box = [...document.querySelectorAll('button')].find((b) => b.textContent === words)?.getBoundingClientRect();
    const hit = box && document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);

    return hit?.closest('button')?.textContent ?? '';
  }, name);
}
