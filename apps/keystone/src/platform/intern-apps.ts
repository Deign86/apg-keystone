import type { InternApps } from '@keystone/core';

// The interns' apps, pages of their own beside Keystone's at the same address (docs/adr/0087). They read Keystone's
// sign-in, and note the time they are used where Keystone does (session.ts), so nobody signs in twice or is signed out
// while they work there.

/** Their one page, asked for by name: Keystone's own page answers any address it does not have. */
const PAGE = '/interns/index.html';

export const internApps: InternApps = {
  open(at) {
    // Kept whole in memory by the browser and shown again by its Back button, Keystone would still say "Opening…".
    addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); }, { once: true });
    // Going back from there lands on Keystone's first screen, not on the entry that leaves again.
    history.replaceState(null, '', location.pathname);
    location.assign(`${PAGE}?at=${encodeURIComponent(at)}`);
  },
};
