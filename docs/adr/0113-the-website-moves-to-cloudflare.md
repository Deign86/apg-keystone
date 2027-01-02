# 0113. The website moves from Vercel to Cloudflare

Status: Accepted, the address not switched yet · Date: 2027-01-02 · Changes where [0047](0047-keystone-is-also-a-web-app-for-phones-and-tablets.md) is served from

## Context

- **The ask** (2027-01-02): every APG system on its own company address, and none on Vercel. The owner chose Cloudflare.
- The company's domain already has its DNS at Cloudflare. Files are served there at no cost. The website's own host,
  Hostinger, blocks the office's internet.

## Decision

- **A Cloudflare Worker serves the built files** (`wrangler.jsonc`), with the same headers as before (`public/_headers`).
- **Files answer at their exact names.** Cloudflare's own handling sends `/index.html` on to `/`, and the service worker keeps
  `/index.html`: a browser refuses a kept answer that was sent on.
- **An address with no file opens the page, from a few lines of our own** (`website/worker.ts`). Cloudflare's single-page
  setting would also answer a script that is gone with the page, and a browser would keep that for a year.
- **GitHub Actions publishes `main` after the checks,** with a token that can only update this one Worker.
- **The switch is the DNS record's proxy.** The record keeps pointing at Vercel, so turning the proxy off goes back.

## Consequences

- The website is published after the checks, about twenty minutes after a merge, not within two.
- A pull request no longer gets a preview address once Vercel is retired.
- Until then the headers are in two files, `vercel.json` and `_headers`.
- `npm run test:e2e:shipped` runs on Cloudflare's own local server, so it tests these files and not a stand-in.
