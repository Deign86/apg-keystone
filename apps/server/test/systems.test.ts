import { createSign, generateKeyPairSync } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import Anthropic from '@anthropic-ai/sdk';
import { OAuth2Client } from 'google-auth-library';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { googleSays, relay } from '../src/relay.js';

// Each connected system asking Claude the way it really does, over HTTP: signed in with a token that Google's own library checks, and with
// the question in the shape its server sends. Google's keys and Claude are made up here. What differs from the real thing is who made them.

const ADDRESS = 'https://asia-southeast1-apg-keystone.cloudfunctions.net/claudeForSystems';
const KEY = 'sk-ant-api03-made-up';
const LIST_IT = 'list-it-functions@apg-keystone.iam.gserviceaccount.com';
const POST_IT = '277080072295-compute@developer.gserviceaccount.com';
const POST_IT_HERE = 'post-it-functions@apg-keystone.iam.gserviceaccount.com';
const WEBSITE = 'apg-drive-sync@gen-lang-client-0871968660.iam.gserviceaccount.com';
const REWORDED = { type: 'json_schema' as const, schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'], additionalProperties: false } };

const google = generateKeyPairSync('rsa', { modulusLength: 2048 });
const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 });
const part = (value: Record<string, string | number | boolean>) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** A token as Google makes one for a server: whose it is, for which address, good for an hour. */
function tokenOf(email: string, over: Record<string, string | number | boolean> = {}, by = google) {
  const now = Math.floor(Date.now() / 1000);
  const said = `${part({ alg: 'RS256', kid: 'made-up', typ: 'JWT' })}.${part({ iss: 'https://accounts.google.com', aud: ADDRESS, sub: '1', email, email_verified: true, iat: now, exp: now + 3600, ...over })}`;

  return `${said}.${createSign('RSA-SHA256').update(said).sign(by.privateKey, 'base64url')}`;
}

const bodyOf = async (req: IncomingMessage) => {
  const chunks: Buffer[] = [];

  for await (const chunk of req) chunks.push(Buffer.from(chunk));

  return Buffer.concat(chunks).toString();
};

const listening = async (server: Server) => {
  await new Promise<void>((up) => { server.listen(0, '127.0.0.1', up); });
  // SAFETY: a server listening on a port, not a pipe, has an address with one.
  const { port } = server.address() as AddressInfo;

  return `http://127.0.0.1:${port}`;
};

let claude: Server;
let keystone: Server;
let home = '';
let heard: { key: string; url: string; body: string }[] = [];
let used = new Map<string, number>();
let key: string | null = KEY;

beforeAll(async () => {
  claude = createServer(async (req, res) => {
    const body = await bodyOf(req);

    heard.push({ key: String(req.headers['x-api-key']), url: String(req.url), body });
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: JSON.parse(body).model, stop_reason: 'end_turn', content: [{ type: 'text', text: '{"text":"Hello"}' }], usage: { input_tokens: 1000, output_tokens: 1000 } }));
  });
  vi.stubEnv('ANTHROPIC_BASE_URL', await listening(claude));

  // As index.ts wires it, with the month's count in memory.
  keystone = createServer(async (req, res) => {
    const told = await relay({
      method: String(req.method), path: new URL(String(req.url), 'http://keystone').pathname, authorization: req.headers.authorization ?? '', version: String(req.headers['anthropic-version'] ?? ''), beta: String(req.headers['anthropic-beta'] ?? ''), body: await bodyOf(req),
    }, {
      address: ADDRESS, verify: googleSays, key: async () => key, lost: () => {}, now: () => Date.now(),
      spent: async (system) => used.get(system) ?? 0, spend: async (system, _month, usd) => { used.set(system, (used.get(system) ?? 0) + usd); },
    });

    res.statusCode = told.status;
    res.setHeader('content-type', 'application/json');
    res.end(told.body);
  });
  home = await listening(keystone);
});

beforeEach(() => {
  heard = [];
  used = new Map();
  key = KEY;
  const certs = { 'made-up': google.publicKey.export({ type: 'spki', format: 'pem' }).toString() };

  // SAFETY: the library reads only `certs` of this; the name of their format is an enum it does not export.
  vi.spyOn(OAuth2Client.prototype, 'getFederatedSignonCertsAsync').mockResolvedValue({ certs, format: 'PEM' } as Awaited<ReturnType<OAuth2Client['getFederatedSignonCertsAsync']>>);
});

afterEach(() => vi.restoreAllMocks());

afterAll(() => {
  vi.unstubAllEnvs();
  claude.close();
  keystone.close();
});

/** Anthropic's library as List-It's and Post-It's servers set it up: the token in place of a key. */
const libraryOf = (token: string) => new Anthropic({ apiKey: async () => token, baseURL: home, maxRetries: 0 });
const question = { model: 'claude-haiku-5-5', max_tokens: 16, messages: [{ role: 'user' as const, content: 'Hello' }] };

/** With no library, as the website asks. */
const post = async (token: string) => {
  const told = await fetch(`${home}/v1/messages`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'anthropic-version': '2023-06-01', authorization: `Bearer ${token}` },
    body: JSON.stringify({ ...question, system: 'Be kind.', output_config: { effort: 'low', format: REWORDED } }),
  });

  return { status: told.status, text: await told.text() };
};

describe('a connected system, signed in as its own server', () => {
  it('List-It asks with a photo, a shape for the answer and a model to fall back on', async () => {
    const answer = await libraryOf(tokenOf(LIST_IT)).beta.messages.create({
      model: 'claude-sonnet-5-5', max_tokens: 16_000, system: [{ type: 'text', text: 'Look at the photos.', cache_control: { type: 'ephemeral' } }],
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', output_config: { effort: 'medium', format: REWORDED },
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: '/9j/4AAQSkZJRg==' } }, { type: 'text', text: 'Photo 1' }] }],
    });

    expect(answer.content).toEqual([{ type: 'text', text: '{"text":"Hello"}' }]);
    expect(heard.map((h) => [h.key, h.url])).toEqual([[KEY, '/v1/messages?beta=true']]);
    expect(JSON.parse(heard[0].body)).toMatchObject({ model: 'claude-sonnet-5-5', fallbacks: 'default', messages: [{ content: [{ type: 'image' }, { text: 'Photo 1' }] }] });
    expect([...used.keys()]).toEqual(['list-it']);
  });

  it('Post-It asks from both the projects it runs in, on one count', async () => {
    for (const account of [POST_IT, POST_IT_HERE]) {
      const answer = await libraryOf(tokenOf(account)).messages.create({ ...question, max_tokens: 2000, system: 'Reword the post.', output_config: { effort: 'low' } });

      expect(answer.stop_reason).toBe('end_turn');
    }

    expect([...used]).toEqual([['post-it', expect.closeTo(0.0012)]]);
  });

  it('the website asks with no library', async () => {
    const told = await post(tokenOf(WEBSITE));

    expect(told.status).toBe(200);
    expect(JSON.parse(told.text)).toMatchObject({ content: [{ type: 'text', text: '{"text":"Hello"}' }] });
    expect([...used.keys()]).toEqual(['website']);
  });

  it('is told why it is refused in a way its library reads', async () => {
    used.set('list-it', 50);
    await expect(libraryOf(tokenOf(LIST_IT)).messages.create(question)).rejects.toThrow(Anthropic.PermissionDeniedError);
    // One at its limit does not stop the others.
    expect((await libraryOf(tokenOf(POST_IT)).messages.create(question)).stop_reason).toBe('end_turn');
    key = null;
    await expect(libraryOf(tokenOf(POST_IT)).messages.create(question)).rejects.toThrow(Anthropic.AuthenticationError);
  });

  it('asks on a new key from the next question, with nothing to deploy', async () => {
    await post(tokenOf(WEBSITE));
    key = 'sk-ant-api03-the-next-one';
    await post(tokenOf(WEBSITE));
    expect(heard.map((h) => h.key)).toEqual([KEY, 'sk-ant-api03-the-next-one']);
  });
});

/** One account's token with another's name put in after it was signed. */
function forged() {
  const [head, , signature] = tokenOf('someone@else.test').split('.');

  return [head, tokenOf(LIST_IT).split('.')[1], signature].join('.');
}

describe('a token that is not a system\'s', () => {
  const hour = Math.floor(Date.now() / 1000);

  it.each([
    ['another account\'s', () => tokenOf('someone@else.iam.gserviceaccount.com')],
    ['the default account\'s, which Keystone\'s own functions run as', () => tokenOf('805218421384-compute@developer.gserviceaccount.com')],
    ['made for another address', () => tokenOf(LIST_IT, { aud: 'https://example.com' })],
    ['run out', () => tokenOf(LIST_IT, { iat: hour - 7200, exp: hour - 3600 })],
    ['from another than Google', () => tokenOf(LIST_IT, { iss: 'https://securetoken.google.com/apg-keystone' })],
    ['signed by another than Google', () => tokenOf(LIST_IT, {}, stranger)],
    ['for an email nobody has checked', () => tokenOf(LIST_IT, { email_verified: false })],
    ['changed after it was signed', forged],
  ])('is refused before Claude is asked: %s', async (_, token) => {
    expect((await post(token())).status).toBe(401);
    expect(heard).toEqual([]);
    expect([...used]).toEqual([]);
  });
});
