import { FirebaseError, initializeApp } from 'firebase/app';
import { afterEach, describe, expect, it, vi } from 'vitest';
import csp from '../../src-tauri/tauri.conf.json';
import { claudeKey, explainClaude, ownerTexts } from '../platform/claude';

// Keystone's own functions (docs/adr/0101) against a stand-in for their server, as the Firebase SDK reaches them.

const app = initializeApp({ projectId: 'apg-keystone', apiKey: 'demo', appId: 'demo' }, 'claude-test');
const ask = { from: 'Ana Cruz', company: 'APG', offer: 'For lease', property: '', place: 'Shaw Boulevard', contact: '', notes: '', calls: [] };
const kept = { ends: 'ab12', by: 'Ana Cruz', at: 1 };

type Answer = { result?: { text?: string; kept?: typeof kept | null }; error?: { status: string; message: string; details?: { sentence: string } } };

const answers = (status: number, body: Answer) => {
  const asked = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

  vi.stubGlobal('fetch', asked);

  return asked;
};

afterEach(() => vi.unstubAllGlobals());

describe('asking Claude through Keystone\'s functions', () => {
  it('drafts at an address the desktop app may reach', async () => {
    const asked = answers(200, { result: { text: 'Good day.' } });

    expect(await ownerTexts(app).draft(ask)).toBe('Good day.');
    const [url, init] = asked.mock.calls[0];

    expect(String(url)).toBe('https://asia-southeast1-apg-keystone.cloudfunctions.net/draftOwnerText');
    expect(JSON.parse(String(init?.body))).toEqual({ data: ask });
    expect(csp.app.security.csp).toContain(new URL(String(url)).origin);
  });

  it('puts a key in, reads that there is one, and removes it', async () => {
    const asked = answers(200, { result: { kept } });

    expect([await claudeKey(app).save('sk-ant-x'), await claudeKey(app).kept()]).toEqual([kept, kept]);
    answers(200, { result: { kept: null } });
    await claudeKey(app).remove();
    expect(await claudeKey(app).kept()).toBeNull();
    expect(asked.mock.calls.map(([u]) => String(u).split('/').pop())).toEqual(['saveClaudeKey', 'claudeKeyStatus']);
  });

  it('says what the function said, and of any other failure that the server did not answer', async () => {
    answers(400, { error: { status: 'FAILED_PRECONDITION', message: 'x', details: { sentence: 'Claude is not set up yet.' } } });
    await expect(ownerTexts(app).draft(ask)).rejects.toThrow('Claude is not set up yet.');
    answers(404, { error: { status: 'NOT_FOUND', message: 'NOT_FOUND' } });
    await expect(ownerTexts(app).draft(ask)).rejects.toThrow('Keystone\'s server did not answer');
    answers(200, { result: {} });
    await expect(ownerTexts(app).draft(ask)).rejects.toThrow('Keystone\'s server did not answer');
    expect(explainClaude(new FirebaseError('functions/internal', 'internal'))).toContain('Keystone\'s server did not answer');
  });
});
