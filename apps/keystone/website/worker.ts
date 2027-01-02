// What the website answers on Cloudflare when no file has the address asked for (docs/adr/0113): Keystone's page, which
// reads the address itself. A build's own file that is gone is missing, never the page: a browser would keep the page
// for a year as that script.

/** The part of Cloudflare's environment used here; the page's TypeScript setup does not know it. */
interface Site {
  ASSETS: { fetch(address: URL): Promise<Response> };
}

export default {
  async fetch(request: Request, { ASSETS }: Site): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (/^\/(interns\/)?assets\//.test(pathname)) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

    return ASSETS.fetch(new URL('/index.html', request.url));
  },
};
