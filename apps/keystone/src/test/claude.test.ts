import { FirebaseError, initializeApp } from 'firebase/app';
import { afterEach, describe, expect, it, vi } from 'vitest';
import csp from '../../src-tauri/tauri.conf.json';
import { claudeKey, explainClaude, letterReasons, ownerTexts, signReader } from '../platform/claude';

// Keystone's own functions (docs/adr/0101) against a stand-in for their server, as the Firebase SDK reaches them.

const app = initializeApp({ projectId: 'apg-keystone', apiKey: 'demo', appId: 'demo' }, 'claude-test');
const ask = { offer: 'For lease', property: '', place: 'Shaw Boulevard', contact: '', notes: '', calls: [] };
const kept = { ends: 'ab12', by: 'Ana Cruz', at: 1 };

type Answer = { result?: { text?: string; reason?: string; kept?: typeof kept | null; read?: { numbers: string[]; offer: string; property: string } }; error?: { status: string; message: string; details?: { sentence: string } } };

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

  it('has the reason in an excuse letter worded', async () => {
    const said = { said: 'may sakit ako', category: 'Medical', group: false, kind: 'intern' as const };
    const asked = answers(200, { result: { reason: 'as I am unwell and need to rest' } });

    expect(await letterReasons(app).word(said)).toBe('as I am unwell and need to rest');
    expect(String(asked.mock.calls[0][0])).toContain('/draftLetterReason');
    expect(JSON.parse(String(asked.mock.calls[0][1]?.body))).toEqual({ data: said });
    answers(200, { result: {} });
    await expect(letterReasons(app).word(said)).rejects.toThrow('Keystone\'s server did not answer');
  });

  it('has a photo read, sent whole', async () => {
    const read = { numbers: ['0917 555 0142'], offer: 'Lease', property: '' };
    const asked = answers(200, { result: { read } });
    const photo = Uint8Array.from({ length: 100_000 }, (_, i) => i % 256);

    expect(await signReader(app).read([photo])).toEqual(read);
    const { data } = JSON.parse(String(asked.mock.calls[0][1]?.body));

    expect(String(asked.mock.calls[0][0])).toContain('/readTarpPhoto');
    expect(Uint8Array.from(atob(data.photos[0]), (c) => c.charCodeAt(0))).toEqual(photo);
    answers(200, { result: {} });
    await expect(signReader(app).read([photo])).rejects.toThrow('Keystone\'s server did not answer');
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
