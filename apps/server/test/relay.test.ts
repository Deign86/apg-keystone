import { afterEach, describe, expect, it, vi } from 'vitest';
import { addressIn, costOf, monthAt, relay, SYSTEMS, type Asked, type Outside } from '../src/relay.js';

// Claude for the connected systems, against a stand-in for Claude's server and for Google. That the real function turns away whoever
// has no token of a system's is e2e/cloud/claude.e2e.ts.

const KEY = 'sk-ant-api03-made-up';
const LIST_IT = 'list-it-functions@apg-keystone.iam.gserviceaccount.com';
const QUESTION = { model: 'claude-haiku-5-5', max_tokens: 16_000, messages: [{ role: 'user', content: 'Reword this.' }] };
const ANSWER = { id: 'msg_1', model: 'claude-haiku-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: 'Reworded.' }], usage: { input_tokens: 1_000_000, output_tokens: 0, cache_read_input_tokens: null } };
const BUSY = { type: 'error', error: { type: 'rate_limit_error', message: 'Slow down.' } };

function claudeAnswers(status: number, body: typeof ANSWER | typeof BUSY) {
  const heard = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));

  vi.stubGlobal('fetch', heard);

  return heard;
}

/** Google, which knows one token, and a month in which `spent` dollars were used. */
function outside(over: Partial<Outside> = {}) {
  const spend = vi.fn(async () => {});

  return {
    address: addressIn('apg-keystone'), verify: async (token: string) => (token === 'good' ? LIST_IT : token === 'stranger' ? 'someone@else.iam.gserviceaccount.com' : null),
    key: async () => KEY, spent: async () => 0, spend, lost: vi.fn(), now: () => Date.UTC(2027, 0, 31, 17), ...over,
  };
}

const ask = (over: Partial<Asked> = {}): Asked => ({ method: 'POST', path: '/v1/messages', authorization: 'Bearer good', version: '2023-06-01', beta: '', body: JSON.stringify(QUESTION), ...over });

const refused = (body: string) => JSON.parse(body).error;

afterEach(() => vi.unstubAllGlobals());

describe('a system asking Claude', () => {
  it('gets Claude\'s answer as it is, on the company\'s key, and its cost is counted', async () => {
    const heard = claudeAnswers(200, ANSWER);
    const around = outside();
    const told = await relay(ask({ beta: 'server-side-fallback-2026-07-01' }), around);

    expect(told).toEqual({ status: 200, body: JSON.stringify(ANSWER) });
    const [url, init] = heard.mock.calls[0];
    const headers = new Headers(init?.headers);

    expect([String(url), init?.body]).toEqual(['https://api.anthropic.com/v1/messages?beta=true', JSON.stringify(QUESTION)]);
    expect([headers.get('x-api-key'), headers.get('authorization'), headers.get('anthropic-beta')]).toEqual([KEY, null, 'server-side-fallback-2026-07-01']);
    // Already February in Manila.
    expect(around.spend).toHaveBeenCalledWith('list-it', '2027-02', 0.5);
  });

  it('is turned away with no token, a bad one, or one of an account that is no system, before Claude is asked', async () => {
    const heard = claudeAnswers(200, ANSWER);

    for (const authorization of ['', 'good', 'Bearer ', 'Bearer bad', 'Bearer stranger']) {
      const told = await relay(ask({ authorization }), outside());

      expect([told.status, refused(told.body).type]).toEqual([401, 'authentication_error']);
    }

    expect(heard).not.toHaveBeenCalled();
  });

  it('asks Google about a token for this address only', async () => {
    claudeAnswers(200, ANSWER);
    const verify = vi.fn(async () => LIST_IT);

    await relay(ask(), outside({ verify }));
    expect(verify).toHaveBeenCalledWith('good', 'https://asia-southeast1-apg-keystone.cloudfunctions.net/claudeForSystems');
  });

  it('may ask for one answer in text, and nothing else of Anthropic\'s', async () => {
    const heard = claudeAnswers(200, ANSWER);

    for (const over of [{ stream: true }, { tools: [] }, { speed: 'fast' }, { max_tokens: 16_001 }, { model: 'gpt-9' }, { messages: [] }]) {
      expect((await relay(ask({ body: JSON.stringify({ ...QUESTION, ...over }) }), outside())).status).toBe(400);
    }

    expect((await relay(ask({ body: 'not json' }), outside())).status).toBe(400);
    expect((await relay(ask({ path: '/v1/files' }), outside())).status).toBe(404);
    expect((await relay(ask({ method: 'GET' }), outside())).status).toBe(404);
    expect(heard).not.toHaveBeenCalled();
  });

  it('stops at its month\'s limit, and says so when there is no key', async () => {
    const heard = claudeAnswers(200, ANSWER);
    const full = await relay(ask(), outside({ spent: async () => 50 }));

    expect([full.status, refused(full.body).message]).toEqual([403, 'List-It has used this month\'s $50 of Claude in Keystone.']);
    const none = await relay(ask(), outside({ key: async () => null }));

    expect([none.status, refused(none.body).message]).toEqual([401, 'Claude is not set up yet. The CEO or IT puts its key in Keystone, in Settings › Claude API Key.']);
    expect(heard).not.toHaveBeenCalled();
  });

  it('is told Claude\'s own refusal, which costs nothing, and never the key', async () => {
    claudeAnswers(429, BUSY);
    const around = outside();
    const told = await relay(ask(), around);

    expect([told.status, refused(told.body).message]).toEqual([429, 'Slow down.']);
    expect(around.spend).not.toHaveBeenCalled();
    vi.stubGlobal('fetch', async () => { throw new Error(`no route ${KEY}`); });
    const lost = await relay(ask(), around);

    expect([lost.status, lost.body.includes(KEY)]).toEqual([502, false]);
  });

  it('still gets an answer whose cost could not be counted', async () => {
    claudeAnswers(200, ANSWER);
    const around = outside({ spend: async () => { throw new Error('Firestore is away'); } });

    expect((await relay(ask(), around)).status).toBe(200);
    expect(around.lost).toHaveBeenCalledWith('list-it', 0.5);
  });
});

describe('what it costs', () => {
  const usage = { input_tokens: 10_000, output_tokens: 1000, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };

  it('goes by the model that answered, one it does not know at the dearest, and Haiku\'s long prompts at five times', () => {
    expect(costOf({ model: 'claude-sonnet-5-5', usage })).toBeCloseTo(0.03);
    expect(costOf({ model: 'claude-new-9', usage })).toBeCloseTo(0.15);
    expect(costOf({ model: 'claude-haiku-5-5', usage })).toBeCloseTo(0.0015);
    expect(costOf({ model: 'claude-haiku-5-5', usage: { ...usage, input_tokens: 200_000 } })).toBeCloseTo(0.1025);
  });

  it('is counted by the month in Manila, each system on its own', () => {
    expect([monthAt(Date.UTC(2026, 11, 31, 15, 59)), monthAt(Date.UTC(2026, 11, 31, 16))]).toEqual(['2026-12', '2027-01']);
    // Post-It asks as two accounts, one in each project it runs in, on one limit.
    expect([...SYSTEMS.values()].map((s) => s.id)).toEqual(['list-it', 'post-it', 'post-it', 'website']);
    expect(new Set(SYSTEMS.values()).size).toBe(3);
    // Never this project's default account, which every function here that names none runs as.
    expect([...SYSTEMS.keys()].filter((email) => email.startsWith('805218421384-compute@'))).toEqual([]);
  });
});
